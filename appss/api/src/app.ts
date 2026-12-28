import { createHash, randomBytes } from "node:crypto";
import argon2 from "argon2";
import cookie from "cookie-parser";
import express, { type Response, type ErrorRequestHandler } from "express";
import { rateLimit } from "express-rate-limit";
import helmet from "helmet";
import { OAuth2Client } from "google-auth-library";
import { Prisma, type PrismaClient } from "@prisma/client";
import { ZodError } from "zod";
import { emailSchema, googleSchema, loginSchema, registerSchema, resetSchema, tokenSchema } from "./validation.js";
import type { Mailer } from "./mail.js";

const hash = (t: string) => createHash("sha256").update(t).digest("hex");
const WEEK = 7 * 24 * 3600 * 1000;

export function createApp(db: PrismaClient, webOrigin: string, googleClientId: string, sendMail: Mailer) {
  const app = express();
  const google = new OAuth2Client();
  const cookieOpts = { httpOnly: true, secure: true, sameSite: "lax", path: "/" } as const;

  app.set("trust proxy", 1);
  app.use(helmet(), express.json({ limit: "20kb" }), cookie());
  // CSRF: métodos que alteram estado só aceitam a origem do frontend
  app.use((req, res, next) => {
    if (req.method !== "GET" && req.get("origin") !== webOrigin)
      return void res.status(403).json({ error: "Origem não permitida" });
    next();
  });
  app.use("/auth", rateLimit({ windowMs: 15 * 60_000, limit: 30, skip: (req) => req.path === "/me" }));

  async function startSession(res: Response, userId: string) {
    const token = randomBytes(32).toString("base64url");
    await db.session.create({
      data: { tokenHash: hash(token), userId, expiresAt: new Date(Date.now() + WEEK) },
    });
    res.cookie("sid", token, { ...cookieOpts, maxAge: WEEK });
  }

  type Purpose = "verify" | "reset";
  async function sendLink(user: { id: string; email: string }, purpose: Purpose) {
    const token = randomBytes(32).toString("base64url");
    const minutes = purpose === "verify" ? 24 * 60 : 30;
    await db.emailToken.deleteMany({ where: { userId: user.id, purpose } });
    await db.emailToken.create({
      data: { tokenHash: hash(token), userId: user.id, purpose, expiresAt: new Date(Date.now() + minutes * 60_000) },
    });
    const [path, subject] = purpose === "verify"
      ? ["verificar-email", "Confirme seu e-mail no Tafeito"]
      : ["redefinir-senha", "Redefina sua senha no Tafeito"];
    // o token vai no fragmento (#) para não aparecer em logs de servidor
    await sendMail(user.email, subject, `${webOrigin}/${path}#token=${token}`);
  }
  const sendLater = (user: { id: string; email: string }, purpose: Purpose) =>
    void sendLink(user, purpose).catch((e) => console.error("Falha ao enviar e-mail", e));

  // consome o token: só a primeira chamada tem sucesso
  async function useToken(token: string, purpose: Purpose) {
    const where = { tokenHash: hash(token), purpose, expiresAt: { gt: new Date() } };
    const found = await db.emailToken.findFirst({ where });
    if (!found || (await db.emailToken.deleteMany({ where })).count !== 1) return null;
    return found.userId;
  }
  const badLink = { error: "Link inválido ou expirado" };

  app.post("/auth/email/verify", async (req, res) => {
    const userId = await useToken(tokenSchema.parse(req.body).token, "verify");
    if (!userId) return void res.status(400).json(badLink);
    await db.user.update({ where: { id: userId }, data: { emailVerifiedAt: new Date() } });
    res.json({ ok: true });
  });

  // respostas iguais exista ou não a conta
  app.post("/auth/email/resend", async (req, res) => {
    const user = await db.user.findUnique({ where: emailSchema.parse(req.body) });
    if (user?.role === "PROFESSIONAL" && !user.emailVerifiedAt) sendLater(user, "verify");
    res.json({ ok: true });
  });

  app.post("/auth/password/forgot", async (req, res) => {
    const user = await db.user.findUnique({ where: emailSchema.parse(req.body) });
    if (user?.role === "PROFESSIONAL") sendLater(user, "reset");
    res.json({ ok: true });
  });

  app.post("/auth/password/reset", async (req, res) => {
    const { token, password } = resetSchema.parse(req.body);
    const passwordHash = await argon2.hash(password, { type: argon2.argon2id });
    const userId = await useToken(token, "reset");
    if (!userId) return void res.status(400).json(badLink);
    await db.$transaction([
      db.user.update({
        where: { id: userId },
        data: { passwordHash, failedLogins: 0, lockedUntil: null, emailVerifiedAt: new Date() },
      }),
      db.session.deleteMany({ where: { userId } }),
    ]);
    res.json({ ok: true });
  });

  app.post("/auth/professional/register", async (req, res) => {
    const { password, email, name, ...profile } = registerSchema.parse(req.body);
    const created = await db.user.create({
      data: {
        role: "PROFESSIONAL", name, email,
        passwordHash: await argon2.hash(password, { type: argon2.argon2id }),
        professional: { create: profile },
      },
    });
    sendLater(created, "verify");
    res.status(201).json({ ok: true });
  });

  app.post("/auth/professional/login", async (req, res) => {
    const { email, password } = loginSchema.parse(req.body);
    const user = await db.user.findUnique({ where: { email } });
    const locked = user?.lockedUntil && user.lockedUntil > new Date();
    const ok = !!user?.passwordHash && !locked && (await argon2.verify(user.passwordHash, password));
    if (!ok) {
      if (user && !locked) {
        const u = await db.user.update({ where: { id: user.id }, data: { failedLogins: { increment: 1 } } });
        if (u.failedLogins >= 5)
          await db.user.update({
            where: { id: u.id },
            data: { failedLogins: 0, lockedUntil: new Date(Date.now() + 15 * 60_000) },
          });
      }
      return void res.status(401).json({ error: "E-mail ou senha inválidos" });
    }
    if (!user.emailVerifiedAt)
      return void res.status(403).json({ error: "Confirme seu e-mail antes de entrar" });
    await db.user.update({ where: { id: user.id }, data: { failedLogins: 0, lockedUntil: null } });
    await startSession(res, user.id);
    res.json({ ok: true });
  });

  app.post("/auth/client/google", async (req, res) => {
    const { credential } = googleSchema.parse(req.body);
    const ticket = await google
      .verifyIdToken({ idToken: credential, audience: googleClientId })
      .catch(() => null);
    const p = ticket?.getPayload();
    if (!p?.email || !p.email_verified) return void res.status(401).json({ error: "Login Google inválido" });
    let user = await db.user.findUnique({ where: { googleSub: p.sub } });
    // não vincula automaticamente a uma conta existente com o mesmo e-mail
    user ??= await db.user.create({
      data: {
        role: "CLIENT", googleSub: p.sub, email: p.email.toLowerCase(),
        name: p.name ?? "Cliente", emailVerifiedAt: new Date(),
      },
    });
    await startSession(res, user.id);
    res.json({ ok: true });
  });

  app.get("/auth/me", async (req, res) => {
    const token: unknown = req.cookies.sid;
    const s = typeof token === "string"
      ? await db.session.findUnique({
          where: { tokenHash: hash(token) },
          include: { user: { select: { id: true, name: true, role: true } } },
        })
      : null;
    if (!s || s.expiresAt < new Date()) return void res.status(401).json({ error: "Não autenticado" });
    res.json(s.user);
  });

  app.post("/auth/logout", async (req, res) => {
    if (typeof req.cookies.sid === "string")
      await db.session.deleteMany({ where: { tokenHash: hash(req.cookies.sid) } });
    res.clearCookie("sid", cookieOpts).json({ ok: true });
  });

  const onError: ErrorRequestHandler = (err, _req, res, _next) => {
    if (err instanceof ZodError) return void res.status(400).json({ error: "Dados inválidos", fields: err.flatten().fieldErrors });
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002")
      return void res.status(409).json({ error: "Não foi possível concluir o cadastro com esses dados" });
    if (err?.status && err.status < 500) return void res.status(err.status).json({ error: "Requisição inválida" });
    console.error(err);
    res.status(500).json({ error: "Erro interno" });
  };
  app.use(onError);
  return app;
}
