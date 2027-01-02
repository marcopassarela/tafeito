import { PrismaClient } from "@prisma/client";
import { PrismaLibSQL } from "@prisma/adapter-libsql";
import { createApp } from "./app.js";
import { createMailer } from "./services/mail.service.js";
import { processPendingBlobDeletions } from "./services/photo-storage.service.js";

const env = (k: string) => {
  const v = process.env[k];
  if (!v) throw new Error(`Variável ausente: ${k}`);
  return v;
};

const adapter = new PrismaLibSQL({
  url: env("LIBSQL_URL"),
  authToken: process.env.LIBSQL_AUTH_TOKEN,
});

const prisma = new PrismaClient({ adapter });

async function cleanupExpiredMessages() {
  try {
    await prisma.serviceMessage.deleteMany({
      where: { expiresAt: { lte: new Date() } },
    });
  } catch (error) {
    console.error("Falha ao limpar mensagens expiradas:", error);
  }
}

async function cleanupPendingBlobDeletions() {
  if (process.env.TAFEITO_DISABLE_BLOB === "1") return;

  try {
    await processPendingBlobDeletions(prisma);
  } catch (error) {
    console.error("Falha ao processar exclusões pendentes do Blob:", error);
  }
}

let maintenanceRunning = false;

async function runMaintenance() {
  if (maintenanceRunning) return;

  maintenanceRunning = true;

  try {
    await cleanupExpiredMessages();
    await cleanupPendingBlobDeletions();
  } finally {
    maintenanceRunning = false;
  }
}

void runMaintenance();

const maintenanceTimer = setInterval(() => {
  void runMaintenance();
}, 60_000);

maintenanceTimer.unref();

const app = createApp(
  prisma,
  env("WEB_ORIGIN"),
  env("GOOGLE_CLIENT_ID"),
  createMailer()
);

app.listen(Number(process.env.PORT ?? 4000));