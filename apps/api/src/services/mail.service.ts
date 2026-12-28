import { writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

export type Mailer = (to: string, subject: string, link: string) => Promise<void>;

export function createMailer(): Mailer {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.MAIL_FROM;
  if (process.env.NODE_ENV === "production" && (!key || !from))
    throw new Error("Defina RESEND_API_KEY e MAIL_FROM em produção");

  return async (to, subject, link) => {
    if (!key || !from) {
      console.log(`\n[e-mail de teste] ${to}: ${subject}\n${link}\n`);
      // só em desenvolvimento: permite que o teste.mjs leia o link sozinho
      await writeFile(join(tmpdir(), "tafeito-ultimo-link.json"), JSON.stringify({ to, link }));
      return;
    }
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from, to, subject, text: `Acesse o link:\n${link}` }),
    });
    if (!res.ok) throw new Error(`Resend respondeu ${res.status}`);
  };
}
