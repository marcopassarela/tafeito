import { writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import nodemailer from "nodemailer";

export type Mailer = (
  to: string,
  subject: string,
  link: string,
  purpose: "verify" | "reset" | "ceo"
) => Promise<void>;

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => {
    const entities: Record<string, string> = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };
    return entities[char] ?? char;
  });
}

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
    throw new Error("Configuracao SMTP incompleta ou invalida.");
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

  return async (to, subject, link, purpose) => {
    const isCEO = purpose === "ceo";
    const isReset = purpose === "reset";
    const validity = isCEO || isReset ? "10 minutos" : "24 horas";

    const heading = isCEO
      ? "Acesso seguro ao Painel CEO"
      : isReset
        ? "Vamos recuperar seu acesso?"
        : "Confirme seu e-mail";

    const introduction = isCEO
      ? "Foi solicitada uma autorizacao de acesso ao painel administrativo exclusivo do Tafeito."
      : isReset
        ? "Recebemos uma solicitacao para redefinir a senha da sua conta Tafeito."
        : "Estamos quase la! Confirme seu endereco de e-mail para concluir seu cadastro no Tafeito.";

    const action = isCEO
      ? "Acessar Painel CEO"
      : isReset
        ? "Redefinir minha senha"
        : "Confirmar meu e-mail";

    const instruction = isCEO
      ? "Use o botao abaixo para validar seu acesso. O link e individual, expira em 10 minutos e so pode ser utilizado uma vez."
      : isReset
        ? "Clique no botao abaixo para criar uma nova senha com seguranca."
        : "Clique no botao abaixo para confirmar seu endereco de e-mail.";

    const warning = isCEO
      ? "Se voce nao solicitou este acesso, ignore esta mensagem. Nao compartilhe o link."
      : isReset
        ? "Se voce nao solicitou a redefinicao, ignore este e-mail. Sua senha atual continuara a mesma."
        : "Se voce nao solicitou este cadastro, ignore este e-mail.";

    if (process.env.TAFEITO_LOCAL_MAIL_CAPTURE === "1") {
      await writeFile(
        join(tmpdir(), "tafeito-ultimo-link.json"),
        JSON.stringify({ to, link, purpose })
      );
      console.log("[e-mail de teste] Mensagem capturada localmente.");
      return;
    }

    if (!transporter || !from) {
      if (isCEO && process.env.TAFEITO_LOCAL_MAIL_CAPTURE !== "1") {
        throw new Error("SMTP obrigatorio para envio de acesso CEO.");
      }

      console.log(`\n[e-mail de teste] ${to}: ${subject}\n${link}\n`);

      await writeFile(
        join(tmpdir(), "tafeito-ultimo-link.json"),
        JSON.stringify({ to, link, purpose })
      );

      return;
    }

    const safeLink = escapeHtml(link);
    const safeSubject = escapeHtml(subject);
    const logoUrl = "https://usetafeito.vercel.app/brand/logo-tafeito.png";

    const html = `<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${safeSubject}</title>
</head>
<body style="margin:0;padding:0;background:#f4f6f8;font-family:Arial,Helvetica,sans-serif;color:#202938;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;">
    ${escapeHtml(introduction)}
  </div>
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f4f6f8;padding:32px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background:#ffffff;border-radius:16px;overflow:hidden;">
          <tr>
            <td align="center" style="padding:32px 24px 20px;">
              <img src="${escapeHtml(logoUrl)}" alt="Tafeito" width="150" style="display:block;width:150px;max-width:100%;height:auto;border:0;">
            </td>
          </tr>
          <tr>
            <td style="padding:12px 32px 36px;">
              <h1 style="margin:0 0 18px;font-size:25px;line-height:1.3;color:#172033;text-align:center;">
                ${heading}
              </h1>
              <p style="margin:0 0 16px;font-size:16px;line-height:1.7;color:#465267;">
                ${introduction}
              </p>
              <p style="margin:0 0 26px;font-size:16px;line-height:1.7;color:#465267;">
                ${instruction}
              </p>
              <table role="presentation" cellspacing="0" cellpadding="0" align="center" style="margin:0 auto 26px;">
                <tr>
                  <td align="center" bgcolor="#2563eb" style="border-radius:9px;">
                    <a href="${safeLink}" style="display:inline-block;padding:16px 28px;color:#ffffff;text-decoration:none;font-size:16px;font-weight:bold;">
                      ${action}
                    </a>
                  </td>
                </tr>
              </table>
              <div style="padding:16px;background:#fff7ed;border-radius:10px;margin-bottom:22px;">
                <p style="margin:0;font-size:14px;line-height:1.6;color:#9a3412;">
                  <strong>Atencao:</strong> este link e valido por ${validity} e so pode ser utilizado uma vez.
                </p>
              </div>
              <p style="margin:0 0 12px;font-size:13px;line-height:1.6;color:#64748b;">
                Se o botao nao funcionar, copie e cole este endereco no navegador:
              </p>
              <p style="margin:0 0 24px;font-size:12px;line-height:1.6;word-break:break-all;color:#2563eb;">
                <a href="${safeLink}" style="color:#2563eb;">${safeLink}</a>
              </p>
              <p style="margin:0;font-size:14px;line-height:1.7;color:#64748b;">
                ${warning}
              </p>
            </td>
          </tr>
          <tr>
            <td align="center" style="padding:22px 24px;background:#f8fafc;border-top:1px solid #e8edf3;">
              <p style="margin:0;font-size:12px;line-height:1.6;color:#94a3b8;">
                Mensagem automatica do Tafeito. Por seguranca, nao compartilhe este link com ninguem.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

    const text = [
      "Ola!",
      "",
      introduction,
      "",
      `${action}: ${link}`,
      "",
      `Este link e valido por ${validity} e so pode ser utilizado uma vez.`,
      "",
      warning,
      "",
      "Equipe Tafeito",
    ].join("\n");

    await transporter.sendMail({
      from,
      to,
      subject,
      text,
      html,
    });
  };
}