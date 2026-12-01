import "server-only";
import { randomUUID, createHash, createHmac, timingSafeEqual } from "node:crypto";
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

type StorageDriver = "local" | "blob" | "r2";
type R2Proof = { objectKey: string; contentType: string; sizeBytes: number; sha256: string };
let r2Client: { client: S3Client; bucket: string } | undefined;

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
  assertPaymentProofObjectKey(objectKey);
  const root = localRoot();
  const file = path.resolve(root, ...objectKey.split("/"));
  if (!file.startsWith(`${root}${path.sep}`)) throw new Error("Invalid private object key.");
  return file;
}

function assertPaymentProofObjectKey(objectKey: string) {
  if (!/^payment-proofs\/\d{4}-\d{2}-\d{2}\/[0-9a-f-]{36}$/i.test(objectKey)) {
    throw new Error("Invalid private payment proof object key.");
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

function privateFileSignature(objectKey: string, expires: string) {
  const secret = process.env.PRIVATE_FILE_SECRET;
  if (!secret || secret.length < 32) throw new Error("PRIVATE_FILE_SECRET must contain at least 32 characters");
  return createHmac("sha256", secret).update(`${objectKey}:${expires}`).digest("base64url");
}

export function verifyPrivateFileSignature(objectKey: string, expires: string, signature: string) {
  if (!/^payment-proofs\/\d{4}-\d{2}-\d{2}\/[0-9a-f-]{36}$/i.test(objectKey)) return false;
  if (!/^\d{10,13}$/.test(expires) || Number(expires) < Date.now() / 1000 || Number(expires) > Date.now() / 1000 + 130) return false;
  const actual = Buffer.from(signature);
  const expected = Buffer.from(privateFileSignature(objectKey, expires));
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

const allowed = {
  "image/jpeg": (bytes: Uint8Array) => bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff,
  "image/png": (bytes: Uint8Array) => bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 && bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a,
  "application/pdf": (bytes: Uint8Array) => new TextDecoder().decode(bytes.slice(0, 5)) === "%PDF-",
} as const;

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

export async function deletePrivateObject(objectKey: string) {
  assertPaymentProofObjectKey(objectKey);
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

export async function getPrivateDownloadUrl(objectKey: string, filename: string) {
  assertPaymentProofObjectKey(objectKey);
  const driver = storageDriver();
  if (driver === "blob") await blobOptions();
  if (driver === "r2") getR2Client();

  const expires = String(Math.floor(Date.now() / 1000) + 120);
  const params = new URLSearchParams({
    key: objectKey,
    expires,
    signature: privateFileSignature(objectKey, expires),
    filename: filename.replace(/[\r\n"\\]/g, "_"),
  });
  return `/api/private-files?${params.toString()}`;
}

export async function readPrivateObject(objectKey: string) {
  assertPaymentProofObjectKey(objectKey);
  const driver = storageDriver();
  if (driver === "local") return readFile(localPath(objectKey));

  if (driver === "blob") return readBlobObject(objectKey);
  const { client, bucket } = getR2Client();
  const result = await client.send(new GetObjectCommand({ Bucket: bucket, Key: objectKey }));
  if (!result.Body) throw new Error("Private payment proof was not found in R2.");
  return Buffer.from(await result.Body.transformToByteArray());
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
