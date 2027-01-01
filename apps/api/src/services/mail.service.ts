import { writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import nodemailer from "nodemailer";

export type Mailer = (to: string, subject: string, link: string) => Promise<void>;

export function createMailer(): Mailer {
  const host = process.env.SMTP_HOST;
  const port = Number(process.env.SMTP_PORT || 587);
  const user = process.env.SMTP_USER;
  const password = process.env.SMTP_PASSWORD;
  const from = process.env.SMTP_FROM;

  const smtpValues = [host, process.env.SMTP_PORT, user, password, from];
  const hasAnySmtpConfig = smtpValues.some(Boolean);

  const smtpConfigured = Boolean(
    host &&
    Number.isInteger(port) &&
    port > 0 &&
    port <= 65535 &&
    user &&
    password &&
    from
  );

  if (hasAnySmtpConfig && !smtpConfigured) {
    throw new Error("Configuração SMTP incompleta ou inválida.");
  }

  if (process.env.NODE_ENV === "production" && !smtpConfigured) {
    throw new Error("Configure SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASSWORD e SMTP_FROM.");
  }

  const transporter = smtpConfigured
    ? nodemailer.createTransport({
        host,
        port,
        secure: port === 465,
        auth: {
          user,
          pass: password,
        },
      })
    : null;

  return async (to, subject, link) => {
    if (!transporter || !from) {
      console.log(`\n[e-mail de teste] ${to}: ${subject}\n${link}\n`);

      await writeFile(
        join(tmpdir(), "tafeito-ultimo-link.json"),
        JSON.stringify({ to, link })
      );

      return;
    }

    await transporter.sendMail({
      from,
      to,
      subject,
      text: `Acesse o link:\n${link}`,
    });
  };
}