import "server-only";
import { randomUUID, createHash, createHmac, timingSafeEqual } from "node:crypto";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { del, get, put } from "@vercel/blob";
import { getVercelOidcToken } from "@vercel/oidc";

type StorageDriver = "local" | "blob";

function storageDriver(): StorageDriver {
  const configured = process.env.STORAGE_DRIVER;
  const driver = configured || (process.env.NODE_ENV === "production" ? "blob" : "local");
  if (driver !== "local" && driver !== "blob") throw new Error("STORAGE_DRIVER must be 'local' or 'blob'.");
  if (process.env.NODE_ENV === "production" && driver === "local") {
    throw new Error("Production must use private Vercel Blob storage.");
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

  let oidcToken: string;
  try {
    // Reads VERCEL_OIDC_TOKEN or the token available in the Vercel request context.
    oidcToken = await getVercelOidcToken();
  } catch {
    throw new Error("Vercel OIDC is unavailable. Configure Vercel OIDC for this project and Blob store.");
  }
  return { storeId, oidcToken };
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
    const auth = await blobOptions();
    await put(objectKey, Buffer.from(bytes), {
      ...auth,
      access: "private",
      contentType,
      addRandomSuffix: false,
      allowOverwrite: false,
    });
  }

  return { objectKey, contentType, sizeBytes: bytes.length, sha256, originalName: file.name.slice(0, 180) || "receipt" };
}

export async function deletePrivateObject(objectKey: string) {
  assertPaymentProofObjectKey(objectKey);
  if (storageDriver() === "local") {
    await unlink(localPath(objectKey)).catch(() => undefined);
    return;
  }
  await del(objectKey, await blobOptions());
}

export async function getPrivateDownloadUrl(objectKey: string, filename: string) {
  assertPaymentProofObjectKey(objectKey);
  const driver = storageDriver();
  if (driver === "blob" && !process.env.BLOB_STORE_ID) {
    throw new Error("BLOB_STORE_ID is required for private Vercel Blob storage.");
  }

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

  const result = await get(objectKey, { ...await blobOptions(), access: "private", useCache: false });
  if (!result || result.statusCode !== 200) throw new Error("Private payment proof was not found.");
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
