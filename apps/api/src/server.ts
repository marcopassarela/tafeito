import { PrismaClient } from "@prisma/client";
import { PrismaLibSQL } from "@prisma/adapter-libsql";
import { createApp } from "./app.js";
import { createMailer } from "./services/mail.service.js";

const env = (k: string) => {
  const v = process.env[k];
  if (!v) throw new Error(`Variável ausente: ${k}`);
  return v;
};
const adapter = new PrismaLibSQL({ url: env("LIBSQL_URL"), authToken: process.env.LIBSQL_AUTH_TOKEN });
createApp(new PrismaClient({ adapter }), env("WEB_ORIGIN"), env("GOOGLE_CLIENT_ID"), createMailer())
  .listen(Number(process.env.PORT ?? 4000));
