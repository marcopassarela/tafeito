import { createHash, randomBytes } from "node:crypto";
import argon2 from "argon2";
import cookie from "cookie-parser";
import express, { type Response, type ErrorRequestHandler } from "express";
import rateLimit from "express-rate-limit";
import helmet from "helmet";
import { OAuth2Client } from "google-auth-library";
import { Prisma, type PrismaClient } from "@prisma/client";
import { ZodError } from "zod";
import { googleSchema, loginSchema, registerSchema } from "./validation.js";

const hash = (t: string) => createHash("sha256").update(t).digest("hex");
const WEEK = 7 * 24 * 3600 * 1000;

export function createApp(db: PrismaClient, webOrigin: string, googleClientId: string) {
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
  app.use("/auth", rateLimit({ windowMs: 15 * 60_000, limit: 30 }));

  async function startSession(res: Response, userId: string) {
    const token = randomBytes(32).toString("base64url");
    await db.session.create({
      data: { tokenHash: hash(token), userId, expiresAt: new Date(Date.now() + WEEK) },
    });
    res.cookie("sid", token, { ...cookieOpts, maxAge: WEEK });
  }

  app.post("/auth/professional/register", async (req, res) => {
    const { password, email, name, ...profile } = registerSchema.parse(req.body);
    await db.user.create({
      data: {
        role: "PROFESSIONAL", name, email,
        passwordHash: await argon2.hash(password, { type: argon2.argon2id }),
        professional: { create: profile },
      },
    });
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
