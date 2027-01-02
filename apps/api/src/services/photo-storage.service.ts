import { createCipheriv, createDecipheriv, randomBytes, randomUUID } from "node:crypto";
import { del, get, put } from "@vercel/blob";
import { Prisma, type PrismaClient } from "@prisma/client";
import sharp from "sharp";

const MAX_INPUT_BYTES = 12 * 1024 * 1024;
const MAX_PIXELS = 30_000_000;
const ENVELOPE_VERSION = 1;
const ENVELOPE_HEADER_SIZE = 29;

function masterKey(): Buffer {
  const value = process.env.PHOTO_MASTER_KEY;
  if (!value) throw new Error("Armazenamento de fotos não configurado.");

  const key = Buffer.from(value, "base64");
  if (key.length !== 32) {
    throw new Error("A chave principal de fotos possui configuração inválida.");
  }

  return key;
}

function requireBlobToken(): void {
  if (!process.env.BLOB_READ_WRITE_TOKEN) {
    throw new Error("Armazenamento de fotos não configurado.");
  }
}

function encrypt(data: Buffer, key: Buffer): Buffer {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const ciphertext = Buffer.concat([cipher.update(data), cipher.final()]);
  const tag = cipher.getAuthTag();

  return Buffer.concat([
    Buffer.from([ENVELOPE_VERSION]),
    iv,
    tag,
    ciphertext,
  ]);
}

function decrypt(envelope: Buffer, key: Buffer): Buffer {
  if (
    envelope.length <= ENVELOPE_HEADER_SIZE ||
    envelope[0] !== ENVELOPE_VERSION
  ) {
    throw new Error("Arquivo de imagem inválido.");
  }

  const iv = envelope.subarray(1, 13);
  const tag = envelope.subarray(13, 29);
  const ciphertext = envelope.subarray(29);

  const decipher = createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(tag);

  return Buffer.concat([
    decipher.update(ciphertext),
    decipher.final(),
  ]);
}

async function getOrCreateUserKey(
  db: PrismaClient,
  userId: string,
): Promise<Buffer> {
  const existing = await db.userPhotoKey.findUnique({
    where: { userId },
  });

  if (existing) {
    const decipher = createDecipheriv(
      "aes-256-gcm",
      masterKey(),
      Buffer.from(existing.wrapIv, "base64"),
    );

    decipher.setAuthTag(Buffer.from(existing.wrapAuthTag, "base64"));

    return Buffer.concat([
      decipher.update(Buffer.from(existing.wrappedKey, "base64")),
      decipher.final(),
    ]);
  }

  const key = randomBytes(32);
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", masterKey(), iv);
  const wrapped = Buffer.concat([cipher.update(key), cipher.final()]);
  const tag = cipher.getAuthTag();

  try {
    await db.userPhotoKey.create({
      data: {
        userId,
        wrappedKey: wrapped.toString("base64"),
        wrapIv: iv.toString("base64"),
        wrapAuthTag: tag.toString("base64"),
      },
    });

    return key;
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return getOrCreateUserKey(db, userId);
    }

    throw error;
  }
}

export async function normalizeProfessionalImage(
  input: Buffer,
  variant: "avatar" | "gallery",
): Promise<{ data: Buffer; width: number; height: number }> {
  if (!input.length || input.length > MAX_INPUT_BYTES) {
    throw new Error("A imagem original deve ter no máximo 12 MB.");
  }

  const image = sharp(input, {
    failOn: "error",
    limitInputPixels: MAX_PIXELS,
  });

  const metadata = await image.metadata();

  if (
    !metadata.format ||
    !["jpeg", "png", "webp"].includes(metadata.format) ||
    !metadata.width ||
    !metadata.height ||
    metadata.width * metadata.height > MAX_PIXELS
  ) {
    throw new Error("Imagem inválida ou formato não permitido.");
  }

  const maxDimension = variant === "avatar" ? 900 : 1400;

  const result = await image
    .rotate()
    .resize({
      width: maxDimension,
      height: maxDimension,
      fit: "inside",
      withoutEnlargement: true,
    })
    .webp({
      quality: 84,
      effort: 4,
    })
    .toBuffer({ resolveWithObject: true });

  return {
    data: result.data,
    width: result.info.width,
    height: result.info.height,
  };
}

export async function storeProfessionalImage(
  db: PrismaClient,
  userId: string,
  input: Buffer,
  variant: "avatar" | "gallery",
) {
  requireBlobToken();

  const normalized = await normalizeProfessionalImage(input, variant);
  const userKey = await getOrCreateUserKey(db, userId);
  const encrypted = encrypt(normalized.data, userKey);

  const pathname = `tafeito/${variant}/${randomUUID()}.bin`;

  const blob = await put(pathname, encrypted, {
    access: "private",
    addRandomSuffix: false,
    allowOverwrite: false,
    contentType: "application/octet-stream",
  });

  return {
    pathname: blob.pathname,
    width: normalized.width,
    height: normalized.height,
    bytes: normalized.data.length,
  };
}

export async function readProfessionalImage(
  db: PrismaClient,
  userId: string,
  pathname: string,
): Promise<Buffer> {
  requireBlobToken();

  if (!pathname.startsWith("tafeito/") || !pathname.endsWith(".bin")) {
    throw new Error("Arquivo de imagem inválido.");
  }

  const userKeyRecord = await db.userPhotoKey.findUnique({
    where: { userId },
  });

  if (!userKeyRecord) {
    throw new Error("Chave de imagem indisponível.");
  }

  const decipher = createDecipheriv(
    "aes-256-gcm",
    masterKey(),
    Buffer.from(userKeyRecord.wrapIv, "base64"),
  );

  decipher.setAuthTag(Buffer.from(userKeyRecord.wrapAuthTag, "base64"));

  const userKey = Buffer.concat([
    decipher.update(Buffer.from(userKeyRecord.wrappedKey, "base64")),
    decipher.final(),
  ]);

  const blob = await get(pathname, {
    access: "private",
    useCache: false,
  });

  if (!blob || blob.statusCode !== 200 || !blob.stream) {
    throw new Error("Imagem não encontrada.");
  }

  const encrypted = Buffer.from(
    await new Response(blob.stream).arrayBuffer(),
  );

  return decrypt(encrypted, userKey);
}

export async function deletePrivateBlob(pathname: string): Promise<void> {
  requireBlobToken();

  if (!pathname.startsWith("tafeito/") || !pathname.endsWith(".bin")) {
    throw new Error("Caminho de imagem inválido.");
  }

  await del(pathname);
}

export async function processPendingBlobDeletions(
  db: PrismaClient,
): Promise<void> {
  const pending = await db.pendingBlobDeletion.findMany({
    orderBy: { createdAt: "asc" },
    take: 50,
  });

  for (const item of pending) {
    try {
      await deletePrivateBlob(item.pathname);

      await db.pendingBlobDeletion.deleteMany({
        where: { id: item.id },
      });
    } catch (error) {
      console.error("Falha ao excluir imagem privada:", item.id, error);

      await db.pendingBlobDeletion.updateMany({
        where: { id: item.id },
        data: {
          attempts: { increment: 1 },
          lastAttemptAt: new Date(),
        },
      });
    }
  }
}