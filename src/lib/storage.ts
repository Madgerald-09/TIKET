import "server-only";
import { randomUUID, createHash } from "node:crypto";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { del, get, put } from "@vercel/blob";
import { getVercelOidcToken } from "@vercel/oidc";
import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  type HeadObjectCommandOutput,
  PutObjectCommand,
  S3Client,
  S3ServiceException,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

type StorageDriver = "local" | "blob" | "r2";
type R2Proof = { objectKey: string; contentType: string; sizeBytes: number; sha256: string };
export type EventAssetKind = "poster" | "terms";
export type StoredEventAsset = { objectKey: string; contentType: string; sizeBytes: number; originalName: string };
let r2Client: { client: S3Client; bucket: string } | undefined;

const paymentProofObjectKeyPattern = /^payment-proofs\/\d{4}-\d{2}-\d{2}\/[0-9a-f-]{36}$/i;
const eventAssetObjectKeyPattern = /^event-assets\/[a-z0-9_-]{1,64}\/[0-9a-f-]{36}$/i;
const profilePhotoObjectKeyPattern = /^profile-photos\/[a-z0-9_-]{1,64}\/[0-9a-f-]{36}$/i;

function storageDriver(): StorageDriver {
  const configured = process.env.STORAGE_DRIVER;
  const driver = configured || (process.env.NODE_ENV === "production" ? "blob" : "local");
  if (driver !== "local" && driver !== "blob" && driver !== "r2") {
    throw new Error("STORAGE_DRIVER must be 'local', 'blob', or 'r2'.");
  }
  if (process.env.NODE_ENV === "production" && driver === "local") {
    throw new Error("Production must use private cloud object storage.");
  }
  return driver;
}

function localRoot() {
  return path.resolve(process.cwd(), process.env.PRIVATE_STORAGE_DIR || ".local-data/private");
}

function localPath(objectKey: string) {
  assertPrivateObjectKey(objectKey);
  const root = localRoot();
  const file = path.resolve(root, ...objectKey.split("/"));
  if (!file.startsWith(`${root}${path.sep}`)) throw new Error("Invalid private object key.");
  return file;
}

function assertPaymentProofObjectKey(objectKey: string) {
  if (!paymentProofObjectKeyPattern.test(objectKey)) {
    throw new Error("Invalid private payment proof object key.");
  }
}

function assertPrivateObjectKey(objectKey: string) {
  if (!paymentProofObjectKeyPattern.test(objectKey) && !eventAssetObjectKeyPattern.test(objectKey) && !profilePhotoObjectKeyPattern.test(objectKey)) {
    throw new Error("Invalid private object key.");
  }
}

export function isProfilePhotoObjectKey(objectKey: string) {
  return profilePhotoObjectKeyPattern.test(objectKey);
}

function assertEventAssetObjectKey(objectKey: string, organizationId: string) {
  assertPrivateObjectKey(objectKey);
  if (!eventAssetObjectKeyPattern.test(objectKey) || objectKey.split("/")[1] !== organizationId) {
    throw new EventAssetError("That event file is invalid. Upload it again.");
  }
}

export function assertEventAssetKeyForOrganization(objectKey: string, organizationId: string) {
  assertEventAssetObjectKey(objectKey, organizationId);
}

export class EventAssetError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "EventAssetError";
  }
}

async function blobOptions() {
  const storeId = process.env.BLOB_STORE_ID;
  if (!storeId) throw new Error("BLOB_STORE_ID is required for private Vercel Blob storage.");
  const token = process.env.BLOB_READ_WRITE_TOKEN;
  if (token) return { storeId, token };

  let oidcToken: string;
  try {
    // Reads VERCEL_OIDC_TOKEN or the token available in the Vercel request context.
    oidcToken = await getVercelOidcToken();
  } catch {
    throw new Error("Vercel OIDC is unavailable. Configure Vercel OIDC for this project and Blob store.");
  }
  return { storeId, oidcToken };
}

function getR2Client() {
  if (r2Client) return r2Client;
  const accountId = process.env.R2_ACCOUNT_ID;
  const accessKeyId = process.env.R2_ACCESS_KEY_ID;
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY;
  const bucket = process.env.R2_BUCKET_NAME;
  if (!accountId || !accessKeyId || !secretAccessKey || !bucket) {
    throw new Error("R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, and R2_BUCKET_NAME are required for R2 storage.");
  }
  r2Client = {
    client: new S3Client({
      region: "auto",
      endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
      forcePathStyle: true,
      credentials: { accessKeyId, secretAccessKey },
    }),
    bucket,
  };
  return r2Client;
}

async function putR2Object(objectKey: string, bytes: Uint8Array, contentType: string, sha256: string) {
  const { client, bucket } = getR2Client();
  await client.send(new PutObjectCommand({
    Bucket: bucket,
    Key: objectKey,
    Body: Buffer.from(bytes),
    ContentLength: bytes.byteLength,
    ContentType: contentType,
    Metadata: { sha256 },
  }));
}

const allowed = {
  "image/jpeg": (bytes: Uint8Array) => bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff,
  "image/png": (bytes: Uint8Array) => bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 && bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a,
  "application/pdf": (bytes: Uint8Array) => new TextDecoder().decode(bytes.slice(0, 5)) === "%PDF-",
} as const;

const eventAssetAllowed = {
  poster: {
    "image/jpeg": (bytes: Uint8Array) => bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff,
    "image/png": (bytes: Uint8Array) => bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 && bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a,
    "image/webp": (bytes: Uint8Array) => new TextDecoder().decode(bytes.slice(0, 4)) === "RIFF" && new TextDecoder().decode(bytes.slice(8, 12)) === "WEBP",
  },
  terms: {
    "application/pdf": (bytes: Uint8Array) => new TextDecoder().decode(bytes.slice(0, 5)) === "%PDF-",
  },
} as const;

const eventAssetSizeLimit: Record<EventAssetKind, number> = {
  poster: 5 * 1024 * 1024,
  terms: 10 * 1024 * 1024,
};

function isAllowedEventAssetType(kind: EventAssetKind, contentType: string) {
  return kind === "poster"
    ? contentType in eventAssetAllowed.poster
    : contentType in eventAssetAllowed.terms;
}

function safeOriginalName(name: string) {
  return name.replace(/[\r\n"\\/]/g, "_").slice(0, 180) || "event-terms.pdf";
}

function validateEventAssetFile(file: File, kind: EventAssetKind) {
  if (!file.size || file.size > eventAssetSizeLimit[kind]) {
    const limitMb = eventAssetSizeLimit[kind] / (1024 * 1024);
    throw new EventAssetError(`${kind === "poster" ? "Event image" : "Terms PDF"} must be ${limitMb} MB or smaller.`);
  }
  if (!isAllowedEventAssetType(kind, file.type)) {
    throw new EventAssetError(kind === "poster" ? "Upload a JPG, PNG, or WebP event image." : "Upload a PDF terms document.");
  }
}

function isEventAssetSignatureValid(kind: EventAssetKind, contentType: string, bytes: Uint8Array) {
  if (kind === "poster") {
    if (contentType === "image/jpeg") return eventAssetAllowed.poster["image/jpeg"](bytes);
    if (contentType === "image/png") return eventAssetAllowed.poster["image/png"](bytes);
    if (contentType === "image/webp") return eventAssetAllowed.poster["image/webp"](bytes);
    return false;
  }
  return contentType === "application/pdf" && eventAssetAllowed.terms["application/pdf"](bytes);
}

export async function createEventAssetUploadUrl(
  organizationId: string,
  kind: EventAssetKind,
  contentType: string,
  sizeBytes: number,
) {
  if (storageDriver() !== "r2") throw new Error("Direct event uploads require R2 storage.");
  if (!Number.isInteger(sizeBytes) || sizeBytes < 1 || sizeBytes > eventAssetSizeLimit[kind]) {
    const limitMb = eventAssetSizeLimit[kind] / (1024 * 1024);
    throw new EventAssetError(`${kind === "poster" ? "Event image" : "Terms PDF"} must be ${limitMb} MB or smaller.`);
  }
  if (!isAllowedEventAssetType(kind, contentType)) {
    throw new EventAssetError(kind === "poster" ? "Upload a JPG, PNG, or WebP event image." : "Upload a PDF terms document.");
  }
  const { client, bucket } = getR2Client();
  const objectKey = `event-assets/${organizationId}/${randomUUID()}`;
  const uploadUrl = await getSignedUrl(
    client,
    new PutObjectCommand({ Bucket: bucket, Key: objectKey, ContentType: contentType }),
    { expiresIn: 300 },
  );
  return { objectKey, uploadUrl, contentType };
}

export async function storeEventAsset(file: File, organizationId: string, kind: EventAssetKind): Promise<StoredEventAsset> {
  validateEventAssetFile(file, kind);
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!isEventAssetSignatureValid(kind, file.type, bytes)) {
    throw new EventAssetError(kind === "poster" ? "The image file is invalid. Upload a JPG, PNG, or WebP image." : "The terms file is not a valid PDF.");
  }
  const objectKey = `event-assets/${organizationId}/${randomUUID()}`;
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  const driver = storageDriver();

  if (driver === "local") {
    const filePath = localPath(objectKey);
    await mkdir(path.dirname(filePath), { recursive: true, mode: 0o700 });
    await writeFile(filePath, bytes, { flag: "wx", mode: 0o600 });
  } else if (driver === "blob") {
    const auth = await blobOptions();
    await put(objectKey, Buffer.from(bytes), {
      ...auth,
      access: "private",
      contentType: file.type,
      addRandomSuffix: false,
      allowOverwrite: false,
    });
  } else {
    await putR2Object(objectKey, bytes, file.type, sha256);
  }

  return { objectKey, contentType: file.type, sizeBytes: bytes.length, originalName: safeOriginalName(file.name) };
}

export async function verifyEventAssetUpload(objectKey: string, organizationId: string, kind: EventAssetKind) {
  assertEventAssetObjectKey(objectKey, organizationId);
  if (storageDriver() !== "r2") throw new Error("Direct event uploads require R2 storage.");
  const { client, bucket } = getR2Client();
  const metadata = await client.send(new HeadObjectCommand({ Bucket: bucket, Key: objectKey }));
  const contentType = metadata.ContentType || "";
  const sizeBytes = metadata.ContentLength || 0;
  if (!sizeBytes || sizeBytes > eventAssetSizeLimit[kind] || !isAllowedEventAssetType(kind, contentType)) {
    throw new EventAssetError("The uploaded event file is invalid or too large. Upload it again.");
  }
  const result = await client.send(new GetObjectCommand({ Bucket: bucket, Key: objectKey, Range: "bytes=0-11" }));
  if (!result.Body) throw new EventAssetError("The uploaded event file could not be verified. Upload it again.");
  const signature = await result.Body.transformToByteArray();
  if (!isEventAssetSignatureValid(kind, contentType, signature)) {
    await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: objectKey }));
    throw new EventAssetError(kind === "poster" ? "The uploaded file is not a valid image." : "The uploaded file is not a valid PDF.");
  }
  return { objectKey, contentType, sizeBytes };
}

export async function storePaymentProof(file: File) {
  const driver = storageDriver();
  if (!file.size || file.size > 10 * 1024 * 1024) throw new Error("Receipt file must be 10 MB or smaller.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const contentType = (Object.keys(allowed) as Array<keyof typeof allowed>).find(type => allowed[type](bytes));
  if (!contentType) throw new Error("Upload a valid JPG, PNG, or PDF receipt.");
  const objectKey = `payment-proofs/${new Date().toISOString().slice(0, 10)}/${randomUUID()}`;
  const sha256 = createHash("sha256").update(bytes).digest("hex");

  if (driver === "local") {
    const filePath = localPath(objectKey);
    await mkdir(path.dirname(filePath), { recursive: true, mode: 0o700 });
    await writeFile(filePath, bytes, { flag: "wx", mode: 0o600 });
  } else {
    if (driver === "blob") {
      const auth = await blobOptions();
      await put(objectKey, Buffer.from(bytes), {
        ...auth,
        access: "private",
        contentType,
        addRandomSuffix: false,
        allowOverwrite: false,
      });
    } else {
      await putR2Object(objectKey, bytes, contentType, sha256);
    }
  }

  return { objectKey, contentType, sizeBytes: bytes.length, sha256, originalName: file.name.slice(0, 180) || "receipt" };
}

export async function storeProfilePhoto(file: File, userId: string) {
  const driver = storageDriver();
  if (!file.size || file.size > 5 * 1024 * 1024) throw new Error("Choose a profile photo smaller than 5 MB.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const signatures: Record<string, (data: Uint8Array) => boolean> = {
    "image/jpeg": data => data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff,
    "image/png": data => data[0] === 0x89 && data[1] === 0x50 && data[2] === 0x4e && data[3] === 0x47 && data[4] === 0x0d && data[5] === 0x0a && data[6] === 0x1a && data[7] === 0x0a,
    "image/webp": data => new TextDecoder().decode(data.slice(0, 4)) === "RIFF" && new TextDecoder().decode(data.slice(8, 12)) === "WEBP",
  };
  const contentType = signatures[file.type]?.(bytes) ? file.type : null;
  if (!contentType) throw new Error("Upload a valid JPG, PNG, or WebP image.");
  const objectKey = `profile-photos/${userId}/${randomUUID()}`;
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  if (driver === "local") {
    const filePath = localPath(objectKey);
    await mkdir(path.dirname(filePath), { recursive: true, mode: 0o700 });
    await writeFile(filePath, bytes, { flag: "wx", mode: 0o600 });
  } else if (driver === "blob") {
    await put(objectKey, Buffer.from(bytes), { ...await blobOptions(), access: "private", contentType, addRandomSuffix: false, allowOverwrite: false });
  } else {
    await putR2Object(objectKey, bytes, contentType, sha256);
  }
  return { objectKey, contentType };
}

export async function deletePrivateObject(objectKey: string) {
  assertPrivateObjectKey(objectKey);
  if (storageDriver() === "local") {
    await unlink(localPath(objectKey)).catch(() => undefined);
    return;
  }
  if (storageDriver() === "blob") {
    await del(objectKey, await blobOptions());
    return;
  }
  const { client, bucket } = getR2Client();
  await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: objectKey }));
}

export async function getPrivateDownloadUrl(objectKey: string) {
  assertPaymentProofObjectKey(objectKey);
  // This URL does not expire. The API rechecks administrator access and the
  // database record on every request, so old review pages remain usable.
  const params = new URLSearchParams({ key: objectKey });
  return `/api/private-files?${params.toString()}`;
}

export async function readPrivateObject(objectKey: string) {
  assertPrivateObjectKey(objectKey);
  const driver = storageDriver();
  if (driver === "local") return readFile(localPath(objectKey));

  if (driver === "blob") return readBlobObject(objectKey);
  const { client, bucket } = getR2Client();
  const result = await client.send(new GetObjectCommand({ Bucket: bucket, Key: objectKey }));
  if (!result.Body) throw new Error("Private payment proof was not found in R2.");
  return Buffer.from(await result.Body.transformToByteArray());
}

export async function readEventAsset(objectKey: string, organizationId: string) {
  assertEventAssetObjectKey(objectKey, organizationId);
  return readPrivateObject(objectKey);
}

async function readBlobObject(objectKey: string) {
  const result = await get(objectKey, { ...await blobOptions(), access: "private", useCache: false });
  if (!result || result.statusCode !== 200) throw new Error("Private payment proof was not found in Vercel Blob.");
  const reader = result.stream.getReader();
  const chunks: Buffer[] = [];
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(Buffer.from(value));
    }
  } finally {
    reader.releaseLock();
  }
  return Buffer.concat(chunks);
}

export async function migrateBlobProofToR2(proof: R2Proof) {
  assertPaymentProofObjectKey(proof.objectKey);
  const { client, bucket } = getR2Client();
  let existing: HeadObjectCommandOutput | undefined;
  try {
    existing = await client.send(new HeadObjectCommand({ Bucket: bucket, Key: proof.objectKey }));
  } catch (error) {
    if (!(error instanceof S3ServiceException) || error.$metadata.httpStatusCode !== 404) throw error;
  }

  if (existing) {
    if (existing.ContentLength !== proof.sizeBytes || existing.Metadata?.sha256 !== proof.sha256) {
      throw new Error(`R2 already contains a different object at ${proof.objectKey}.`);
    }
    return "already-present" as const;
  }

  const bytes = await readBlobObject(proof.objectKey);
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  if (bytes.byteLength !== proof.sizeBytes || sha256 !== proof.sha256) {
    throw new Error(`Source payment proof integrity check failed for ${proof.objectKey}.`);
  }
  await putR2Object(proof.objectKey, bytes, proof.contentType, sha256);
  return "copied" as const;
}
