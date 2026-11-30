import "server-only";
import { randomUUID, createHash, createHmac, timingSafeEqual } from "node:crypto";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { CreateBucketCommand, DeleteObjectCommand, GetObjectCommand, HeadBucketCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

const bucket = process.env.S3_BUCKET;
const driver = process.env.STORAGE_DRIVER || (bucket ? "s3" : "local");
const client = new S3Client({
  region: process.env.S3_REGION || "us-east-1",
  endpoint: process.env.S3_ENDPOINT || undefined,
  forcePathStyle: Boolean(process.env.S3_ENDPOINT),
  credentials: process.env.S3_ACCESS_KEY_ID && process.env.S3_SECRET_ACCESS_KEY ? {
    accessKeyId: process.env.S3_ACCESS_KEY_ID,
    secretAccessKey: process.env.S3_SECRET_ACCESS_KEY,
  } : undefined,
});
let bucketReady: Promise<void> | undefined;

function localRoot() {
  return path.resolve(process.cwd(), process.env.PRIVATE_STORAGE_DIR || ".local-data/private");
}

function localPath(objectKey: string) {
  const root = localRoot();
  const file = path.resolve(root, ...objectKey.split("/"));
  if (!file.startsWith(`${root}${path.sep}`)) throw new Error("Invalid private object key.");
  return file;
}

function privateFileSignature(objectKey: string, expires: string) {
  const secret = process.env.PRIVATE_FILE_SECRET;
  if (!secret || secret.length < 32) throw new Error("PRIVATE_FILE_SECRET must contain at least 32 characters");
  return createHmac("sha256", secret).update(`${objectKey}:${expires}`).digest("base64url");
}

export function verifyPrivateFileSignature(objectKey: string, expires: string, signature: string) {
  if (!/^\d{10,13}$/.test(expires) || Number(expires) < Date.now() / 1000 || Number(expires) > Date.now() / 1000 + 130) return false;
  const actual = Buffer.from(signature);
  const expected = Buffer.from(privateFileSignature(objectKey, expires));
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

async function ensurePrivateBucket() {
  if (!bucket) throw new Error("Private file storage is not configured.");
  bucketReady ??= (async () => {
    try { await client.send(new HeadBucketCommand({ Bucket: bucket })); }
    catch {
      try { await client.send(new CreateBucketCommand({ Bucket: bucket })); }
      catch {
        await client.send(new HeadBucketCommand({ Bucket: bucket }));
      }
    }
  })();
  return bucketReady;
}

const allowed = {
  "image/jpeg": (bytes: Uint8Array) => bytes[0]===0xff&&bytes[1]===0xd8&&bytes[2]===0xff,
  "image/png": (bytes: Uint8Array) => bytes[0]===0x89&&bytes[1]===0x50&&bytes[2]===0x4e&&bytes[3]===0x47&&bytes[4]===0x0d&&bytes[5]===0x0a&&bytes[6]===0x1a&&bytes[7]===0x0a,
  "application/pdf": (bytes: Uint8Array) => new TextDecoder().decode(bytes.slice(0,5))==="%PDF-",
} as const;

export async function storePaymentProof(file: File) {
  if (!file.size || file.size > 10 * 1024 * 1024) throw new Error("Receipt file must be 10 MB or smaller.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const contentType = (Object.keys(allowed) as Array<keyof typeof allowed>).find(type => allowed[type](bytes));
  if (!contentType) throw new Error("Upload a valid JPG, PNG, or PDF receipt.");
  const objectKey = `payment-proofs/${new Date().toISOString().slice(0,10)}/${randomUUID()}`;
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  if (driver === "local") {
    if (process.env.NODE_ENV === "production") throw new Error("Production must use private S3 object storage.");
    const filePath = localPath(objectKey);
    await mkdir(path.dirname(filePath), { recursive: true, mode: 0o700 });
    await writeFile(filePath, bytes, { flag: "wx", mode: 0o600 });
  } else {
    await ensurePrivateBucket();
    await client.send(new PutObjectCommand({ Bucket: bucket, Key: objectKey, Body: bytes, ContentType: contentType, ServerSideEncryption: "AES256", Metadata: { sha256 } }));
  }
  return { objectKey, contentType, sizeBytes: bytes.length, sha256, originalName: file.name.slice(0,180) || "receipt" };
}

export async function deletePrivateObject(objectKey: string) {
  if (driver === "local") {
    await unlink(localPath(objectKey)).catch(() => undefined);
    return;
  }
  if (bucket) await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: objectKey }));
}

export async function getPrivateDownloadUrl(objectKey: string, filename: string) {
  if (driver === "local") {
    if (process.env.NODE_ENV === "production") throw new Error("Production must use private S3 object storage.");
    const expires = String(Math.floor(Date.now() / 1000) + 120);
    const params = new URLSearchParams({ key: objectKey, expires, signature: privateFileSignature(objectKey, expires), filename: filename.replace(/[\r\n"\\]/g, "_") });
    return `/api/private-files?${params.toString()}`;
  }
  await ensurePrivateBucket();
  return getSignedUrl(client, new GetObjectCommand({ Bucket: bucket, Key: objectKey, ResponseContentDisposition: `attachment; filename="${filename.replace(/[\r\n"\\]/g, "_")}"` }), { expiresIn: 120 });
}

export async function readPrivateObject(objectKey: string) {
  if (driver !== "local" || process.env.NODE_ENV === "production") throw new Error("Local private storage is unavailable.");
  return readFile(localPath(objectKey));
}
