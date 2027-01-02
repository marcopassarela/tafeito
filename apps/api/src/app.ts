import { createHash, randomBytes } from "node:crypto";
import argon2 from "argon2";
import cookie from "cookie-parser";
import express, { type Response, type ErrorRequestHandler } from "express";
import rateLimit from "express-rate-limit";
import helmet from "helmet";
import { OAuth2Client } from "google-auth-library";
import { Prisma, type PrismaClient } from "@prisma/client";
import { ZodError, z } from "zod";
import { emailSchema, googleSchema, loginSchema, registerSchema, resetSchema, tokenSchema } from "./validators/schemas.js";
import type { Mailer } from "./services/mail.service.js";
import {
  readProfessionalImage,
  storeProfessionalImage,
} from "./services/photo-storage.service.js";

const hash = (t: string) => createHash("sha256").update(t).digest("hex");
const WEEK = 7 * 24 * 3600 * 1000;

export function createApp(db: PrismaClient, webOrigin: string, googleClientId: string, sendMail: Mailer) {
  const app = express();
  const google = new OAuth2Client();
  const cookieOpts = { httpOnly: true, secure: true, sameSite: "lax", path: "/" } as const;
  const typingUsers = new Map<string, { userId: string; expiresAt: number }>();

  app.set("trust proxy", 1);
  app.use(helmet(), express.json({ limit: "7mb" }), cookie());
  // CSRF: mÃƒÂ©todos que alteram estado sÃƒÂ³ aceitam a origem do frontend
  app.use((req, res, next) => {
    if (req.method !== "GET" && req.get("origin") !== webOrigin)
      return void res.status(403).json({ error: "Origem nÃƒÂ£o permitida" });
    next();
  });
  app.use("/auth", rateLimit({ windowMs: 15 * 60_000, limit: 120, standardHeaders: true, legacyHeaders: false }));
  app.use("/ceo/access", rateLimit({ windowMs: 15 * 60_000, limit: 5, standardHeaders: true, legacyHeaders: false }));

  const CEO_SESSION_MS = 8 * 60 * 60 * 1000;
  const CEO_IDLE_MS = 5 * 60 * 1000;
  const CEO_EMAIL = process.env.CEO_EMAIL?.trim().toLowerCase();
  const CEO_USERNAME = process.env.CEO_USERNAME?.trim();
  const CEO_PASSWORD_HASH = process.env.CEO_PASSWORD_HASH?.trim();
  const CEO_PANEL_PATH = process.env.CEO_PANEL_PATH?.trim();
  const CEO_PANEL_KEY = process.env.CEO_PANEL_KEY?.trim();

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
    const minutes = purpose === "verify" ? 24 * 60 : 10;
    await db.emailToken.deleteMany({ where: { userId: user.id, purpose } });
    await db.emailToken.create({
      data: { tokenHash: hash(token), userId: user.id, purpose, expiresAt: new Date(Date.now() + minutes * 60_000) },
    });
    const [path, subject] = purpose === "verify"
      ? ["verificar-email", "Confirme seu e-mail no Tafeito"]
      : ["redefinir-senha", "Redefina sua senha no Tafeito"];
    // o token vai no fragmento (#) para nÃƒÂ£o aparecer em logs de servidor
    await sendMail(user.email, subject, `${webOrigin}/${path}#token=${token}`, purpose);
  }
  const sendLater = (user: { id: string; email: string }, purpose: Purpose) =>
    void sendLink(user, purpose).catch((e) => console.error("Falha ao enviar e-mail", e));

  // consome o token: sÃƒÂ³ a primeira chamada tem sucesso
  async function useToken(token: string, purpose: Purpose) {
    const where = { tokenHash: hash(token), purpose, expiresAt: { gt: new Date() } };
    const found = await db.emailToken.findFirst({ where });
    if (!found || (await db.emailToken.deleteMany({ where })).count !== 1) return null;
    return found.userId;
  }
  const badLink = { error: "Link invÃƒÂ¡lido ou expirado" };

  app.post("/auth/email/verify", async (req, res) => {
    const userId = await useToken(tokenSchema.parse(req.body).token, "verify");
    if (!userId) return void res.status(400).json(badLink);
    await db.user.update({ where: { id: userId }, data: { emailVerifiedAt: new Date() } });
    res.json({ ok: true });
  });

  // respostas iguais exista ou nÃƒÂ£o a conta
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
    const { password, email, name, plan, ...profile } = registerSchema.parse(req.body);
    const planPrices = {
      ESSENCIAL: 4990,
      PROFISSIONAL: 7990,
      PREMIUM: 11990,
    } as const;
    const created = await db.user.create({
      data: {
        role: "PROFESSIONAL", name, email,
        passwordHash: await argon2.hash(password, { type: argon2.argon2id }),
        professional: {
          create: {
            ...profile,
            selectedPlan: plan,
            selectedPlanPriceCents: planPrices[plan],
          },
        },
      },
    });
    sendLater(created, "verify");
    res.status(201).json({ ok: true });
  });

  app.post("/auth/professional/login", async (req, res) => {
    const { identifier, password } = loginSchema.parse(req.body);
    const normalized = identifier.replace(/[^0-9a-z]/gi, "").toUpperCase();
    const isEmail = identifier.includes("@");

    const user = await db.user.findFirst({
      where: {
        role: "PROFESSIONAL",
        OR: isEmail
          ? [{ email: identifier.toLowerCase() }]
          : [{ professional: { is: { document: normalized } } }],
      },
    });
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
      return void res.status(401).json({ error: "E-mail ou senha invÃƒÂ¡lidos" });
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
    if (!p?.email || !p.email_verified) return void res.status(401).json({ error: "Login Google invÃƒÂ¡lido" });
    let user = await db.user.findUnique({ where: { googleSub: p.sub } });
    // nÃƒÂ£o vincula automaticamente a uma conta existente com o mesmo e-mail
    if (user && user.role !== "CLIENT") {
      return void res.status(403).json({ error: "Esta conta nÃƒÂ£o pertence ao acesso de cliente." });
    }
    if (!user) {
      const existingEmail = await db.user.findUnique({
        where: { email: p.email.toLowerCase() },
      });
      if (existingEmail) {
        return void res.status(409).json({
          error: "Este e-mail jÃƒÂ¡ estÃƒÂ¡ associado a outra conta.",
        });
      }
    }    user ??= await db.user.create({
      data: {
        role: "CLIENT", googleSub: p.sub, email: p.email.toLowerCase(),
        name: p.name ?? "Cliente", emailVerifiedAt: new Date(),
      },
    });
    await startSession(res, user.id);
    res.json({ ok: true });
  });


  const professionalProfileSchema = z.object({
    tradeName: z.string().trim().min(2).max(120),
    professionalEmail: z.string().trim().email("E-mail profissional invÃƒÂ¡lido").max(160),
    phone: z.string().transform((s) => s.replace(/\D/g, ""))
      .pipe(z.string().regex(/^\d{10,11}$/, "Telefone invÃƒÂ¡lido")),
    category: z.string().trim().min(2).max(80),
    serviceRegion: z.string().trim().min(2).max(160),
    street: z.string().trim().min(2, "Informe a rua").max(160),
    neighborhood: z.string().trim().min(2, "Informe o bairro").max(100),
    postalCode: z.string().transform((s) => s.replace(/\D/g, ""))
      .pipe(z.string().regex(/^\d{8}$/, "CEP invÃƒÂ¡lido")),
    addressNumber: z.string().trim().max(20).optional().default(""),
    referencePoint: z.string().trim().min(2, "Informe o ponto de referÃƒÂªncia").max(200),
    serviceRadius: z.number().int().min(1).max(100),
    description: z.string().trim().min(2).max(200, "A descriÃƒÂ§ÃƒÂ£o deve ter no mÃƒÂ¡ximo 200 caracteres"),
  });

  app.get("/professional/profile", async (req, res) => {
    const token: unknown = req.cookies.sid;
    const session = typeof token === "string"
      ? await db.session.findUnique({
          where: { tokenHash: hash(token) },
          include: { user: { include: { professional: true } } },
        })
      : null;

    if (!session || session.expiresAt < new Date())
      return void res.status(401).json({ error: "NÃƒÂ£o autenticado" });

    if (session.user.role !== "PROFESSIONAL" || !session.user.professional)
      return void res.status(403).json({ error: "Acesso exclusivo para profissionais" });

    const {
      avatarData: _legacyAvatarData,
      avatarPathname,
      ...safeProfile
    } = session.user.professional;

    res.json({
      name: session.user.name,
      email: session.user.email,
      profile: {
        ...safeProfile,
        avatarUrl: avatarPathname
          ? `/api/media/professionals/${session.userId}/avatar`
          : null,
      },
    });
  });

  app.put("/professional/profile", async (req, res) => {
    const token: unknown = req.cookies.sid;
    const session = typeof token === "string"
      ? await db.session.findUnique({
          where: { tokenHash: hash(token) },
          include: { user: { include: { professional: true } } },
        })
      : null;

    if (!session || session.expiresAt < new Date())
      return void res.status(401).json({ error: "NÃƒÂ£o autenticado" });

    if (session.user.role !== "PROFESSIONAL" || !session.user.professional)
      return void res.status(403).json({ error: "Acesso exclusivo para profissionais" });

    const data = professionalProfileSchema.parse(req.body);

    const complete = Boolean(
      data.tradeName &&
      data.phone &&
      data.professionalEmail &&
      data.category &&
      data.serviceRegion &&
      data.street &&
      data.neighborhood &&
      data.postalCode &&
      data.referencePoint &&
      data.serviceRadius &&
      data.description &&
      session.user.professional.avatarPathname
    );

    const profile = await db.professional.update({
      where: { userId: session.userId },
      data: {
        ...data,
        publishedAt: complete && session.user.emailVerifiedAt
          ? (session.user.professional.publishedAt ?? new Date())
          : null,
      },
    });

    const {
      avatarData: _legacyAvatarData,
      avatarPathname,
      ...safeProfile
    } = profile;

    res.json({
      ok: true,
      profile: {
        ...safeProfile,
        avatarUrl: avatarPathname
          ? `/api/media/professionals/${session.userId}/avatar`
          : null,
      },
    });
  });
  const availabilitySchema = z.object({
  availability: z.array(z.object({
    weekday: z.number().int().min(1).max(7),
    startTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).nullable().optional(),
    endTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).nullable().optional(),
  })).max(50),
});

  app.get("/professional/availability", async (req, res) => {
    const token: unknown = req.cookies.sid;
    const session = typeof token === "string"
      ? await db.session.findUnique({
          where: { tokenHash: hash(token) },
          include: { user: { select: { role: true } } },
        })
      : null;

    if (!session || session.expiresAt < new Date())
      return void res.status(401).json({ error: "NÃƒÂ£o autenticado" });
    if (session.user.role !== "PROFESSIONAL")
      return void res.status(403).json({ error: "Acesso exclusivo para profissionais" });

    const professional = await db.professional.findUnique({
      where: { userId: session.userId },
      select: {
        selectedPlan: true,
        availability: { orderBy: { weekday: "asc" } },
      },
    });

    if (!professional)
      return void res.status(404).json({ error: "Perfil profissional nÃƒÂ£o encontrado" });

    res.json(professional);
  });

  app.put("/professional/availability", async (req, res) => {
    const token: unknown = req.cookies.sid;
    const session = typeof token === "string"
      ? await db.session.findUnique({
          where: { tokenHash: hash(token) },
          include: { user: { select: { role: true } } },
        })
      : null;

    if (!session || session.expiresAt < new Date())
      return void res.status(401).json({ error: "NÃƒÂ£o autenticado" });
    if (session.user.role !== "PROFESSIONAL")
      return void res.status(403).json({ error: "Acesso exclusivo para profissionais" });

    const professional = await db.professional.findUnique({
      where: { userId: session.userId },
      select: { selectedPlan: true },
    });

    if (!professional)
      return void res.status(404).json({ error: "Perfil profissional nÃƒÂ£o encontrado" });

    if (professional.selectedPlan === "ESSENCIAL")
      return void res.status(403).json({ error: "A agenda estÃƒÂ¡ disponÃƒÂ­vel nos planos Profissional e Premium." });

    const data = availabilitySchema.parse(req.body);

    if (professional.selectedPlan === "PROFISSIONAL") {
      const weekdays = data.availability.map((day) => day.weekday);

      if (new Set(weekdays).size !== weekdays.length)
        return void res.status(400).json({
          error: "O plano Profissional permite apenas uma marcaÃƒÂ§ÃƒÂ£o por dia.",
        });

      for (const day of data.availability) {
        if (day.startTime || day.endTime)
          return void res.status(400).json({
            error: "O plano Profissional permite marcar apenas os dias disponÃƒÂ­veis.",
          });
      }
    }

    if (professional.selectedPlan === "PREMIUM") {
      const grouped = new Map<number, typeof data.availability>();

      for (const day of data.availability) {
        const start = day.startTime ?? null;
        const end = day.endTime ?? null;

        if (!start || !end)
          return void res.status(400).json({
            error: "Informe o horÃƒÂ¡rio inicial e final de cada intervalo.",
          });

        if (start >= end)
          return void res.status(400).json({
            error: "O horÃƒÂ¡rio final deve ser posterior ao inicial.",
          });

        const items = grouped.get(day.weekday) ?? [];
        items.push(day);
        grouped.set(day.weekday, items);
      }

      for (const intervals of grouped.values()) {
        const sorted = [...intervals].sort((a, b) =>
          (a.startTime ?? "").localeCompare(b.startTime ?? ""),
        );

        for (let index = 1; index < sorted.length; index++) {
          const previous = sorted[index - 1];
          const current = sorted[index];

          if ((current.startTime ?? "") < (previous.endTime ?? "")) {
            return void res.status(400).json({
              error: "Existem horÃƒÂ¡rios sobrepostos no mesmo dia. Ajuste os intervalos.",
            });
          }
        }
      }
    }

    const rows = data.availability.map((day) => ({
      professionalId: session.userId,
      weekday: day.weekday,
      startTime: professional.selectedPlan === "PREMIUM" ? day.startTime ?? null : null,
      endTime: professional.selectedPlan === "PREMIUM" ? day.endTime ?? null : null,
    }));

    await db.$transaction(async (tx) => {
      await tx.professionalAvailability.deleteMany({
        where: { professionalId: session.userId },
      });

      if (rows.length) {
        await tx.professionalAvailability.createMany({ data: rows });
      }
    });

    res.json({ ok: true, availability: rows });
  });
  const availabilityDateSchema = z.object({
    date: z.string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Informe uma data vÃƒÂ¡lida.")
      .refine((value) => {
        const parsed = new Date(`${value}T00:00:00.000Z`);
        return !Number.isNaN(parsed.getTime()) &&
          parsed.toISOString().slice(0, 10) === value;
      }, "Informe uma data vÃƒÂ¡lida."),
    isAvailable: z.boolean(),
    intervals: z.array(z.object({
      startTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
      endTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
    })).max(20).default([]),
  });

  app.get("/professional/availability-dates", async (req, res) => {
    const token: unknown = req.cookies.sid;
    const session = typeof token === "string"
      ? await db.session.findUnique({
          where: { tokenHash: hash(token) },
          include: { user: { select: { role: true } } },
        })
      : null;

    if (!session || session.expiresAt < new Date())
      return void res.status(401).json({ error: "NÃƒÂ£o autenticado" });
    if (session.user.role !== "PROFESSIONAL")
      return void res.status(403).json({ error: "Acesso exclusivo para profissionais" });

    const professional = await db.professional.findUnique({
      where: { userId: session.userId },
      select: { selectedPlan: true },
    });

    if (!professional)
      return void res.status(404).json({ error: "Perfil profissional nÃƒÂ£o encontrado" });
    if (professional.selectedPlan === "ESSENCIAL")
      return void res.status(403).json({
        error: "As exceÃƒÂ§ÃƒÂµes por data estÃƒÂ£o disponÃƒÂ­veis nos planos Profissional e Premium.",
      });

    const availabilityDates = await db.professionalAvailabilityDate.findMany({
      where: { professionalId: session.userId },
      orderBy: { date: "asc" },
      include: {
        intervals: { orderBy: { startTime: "asc" } },
      },
    });

    res.json({ selectedPlan: professional.selectedPlan, availabilityDates });
  });

  app.put("/professional/availability-dates", async (req, res) => {
    const token: unknown = req.cookies.sid;
    const session = typeof token === "string"
      ? await db.session.findUnique({
          where: { tokenHash: hash(token) },
          include: { user: { select: { role: true } } },
        })
      : null;

    if (!session || session.expiresAt < new Date())
      return void res.status(401).json({ error: "NÃƒÂ£o autenticado" });
    if (session.user.role !== "PROFESSIONAL")
      return void res.status(403).json({ error: "Acesso exclusivo para profissionais" });

    const professional = await db.professional.findUnique({
      where: { userId: session.userId },
      select: { selectedPlan: true },
    });

    if (!professional)
      return void res.status(404).json({ error: "Perfil profissional nÃƒÂ£o encontrado" });
    if (professional.selectedPlan === "ESSENCIAL")
      return void res.status(403).json({
        error: "As exceÃƒÂ§ÃƒÂµes por data estÃƒÂ£o disponÃƒÂ­veis nos planos Profissional e Premium.",
      });

    const data = availabilityDateSchema.parse(req.body);

    if (professional.selectedPlan === "PROFISSIONAL" && data.intervals.length > 0)
      return void res.status(400).json({
        error: "O plano Profissional permite apenas marcar a data como disponÃƒÂ­vel ou indisponÃƒÂ­vel.",
      });

    if (professional.selectedPlan === "PREMIUM") {
      if (data.isAvailable && data.intervals.length === 0)
        return void res.status(400).json({
          error: "Informe pelo menos um intervalo para uma data disponÃƒÂ­vel.",
        });

      if (!data.isAvailable && data.intervals.length > 0)
        return void res.status(400).json({
          error: "Uma data indisponÃƒÂ­vel nÃƒÂ£o pode ter horÃƒÂ¡rios.",
        });

      const sorted = [...data.intervals].sort((a, b) =>
        a.startTime.localeCompare(b.startTime),
      );

      for (let index = 0; index < sorted.length; index++) {
        if (sorted[index].startTime >= sorted[index].endTime)
          return void res.status(400).json({
            error: "O horÃƒÂ¡rio final deve ser posterior ao inicial.",
          });

        if (index > 0 && sorted[index].startTime < sorted[index - 1].endTime)
          return void res.status(400).json({
            error: "Existem horÃƒÂ¡rios sobrepostos nessa data.",
          });
      }
    }

    const saved = await db.$transaction(async (tx) => {
      await tx.professionalAvailabilityDate.deleteMany({
        where: {
          professionalId: session.userId,
          date: data.date,
        },
      });

      return tx.professionalAvailabilityDate.create({
        data: {
          professionalId: session.userId,
          date: data.date,
          isAvailable: data.isAvailable,
          intervals: {
            create: professional.selectedPlan === "PREMIUM"
              ? data.intervals
              : [],
          },
        },
        include: {
          intervals: { orderBy: { startTime: "asc" } },
        },
      });
    });

    res.json({ ok: true, availabilityDate: saved });
  });
  app.delete("/professional/availability-dates/:date", async (req, res) => {
    const token: unknown = req.cookies.sid;
    const session = typeof token === "string"
      ? await db.session.findUnique({
          where: { tokenHash: hash(token) },
          include: { user: { select: { role: true } } },
        })
      : null;

    if (!session || session.expiresAt < new Date())
      return void res.status(401).json({ error: "NÃƒÂ£o autenticado" });
    if (session.user.role !== "PROFESSIONAL")
      return void res.status(403).json({ error: "Acesso exclusivo para profissionais" });

    const date = String(req.params.date);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) ||
        new Date(`${date}T00:00:00.000Z`).toISOString().slice(0, 10) !== date)
      return void res.status(400).json({ error: "Data invÃƒÂ¡lida" });

    const professional = await db.professional.findUnique({
      where: { userId: session.userId },
      select: { selectedPlan: true },
    });

    if (!professional)
      return void res.status(404).json({ error: "Perfil profissional nÃƒÂ£o encontrado" });
    if (professional.selectedPlan === "ESSENCIAL")
      return void res.status(403).json({
        error: "As exceÃƒÂ§ÃƒÂµes por data estÃƒÂ£o disponÃƒÂ­veis nos planos Profissional e Premium.",
      });

    await db.professionalAvailabilityDate.deleteMany({
      where: { professionalId: session.userId, date },
    });

    res.json({ ok: true });
  });
  const reviewSchema = z.object({
    rating: z.number().min(0.5).max(5)
      .refine((value) => Number.isInteger(value * 2), "Use intervalos de meia estrela"),
    comment: z.string().trim().max(500).optional(),
  });

  // CatÃƒÂ¡logo pÃƒÂºblico: somente perfis completos, publicados e com e-mail confirmado.
  app.get("/professionals", async (req, res) => {
    const q = String(req.query.q ?? "").trim();
    const category = String(req.query.category ?? "").trim();
    const region = String(req.query.region ?? "").trim();

    const locationToken: unknown = req.cookies.sid;
    const locationSession = typeof locationToken === "string"
      ? await db.session.findUnique({
          where: { tokenHash: hash(locationToken) },
          include: {
            user: {
              select: {
                role: true,
                latitude: true,
                longitude: true,
                professional: {
                  select: { latitude: true, longitude: true },
                },
              },
            },
          },
        })
      : null;

    const locationUser = locationSession && locationSession.expiresAt >= new Date()
      ? locationSession.user
      : null;

    const origin: { latitude: number; longitude: number } | null =
      locationUser?.role === "CLIENT"
        && locationUser.latitude !== null
        && locationUser.longitude !== null
        ? { latitude: locationUser.latitude, longitude: locationUser.longitude }
        : locationUser?.role === "PROFESSIONAL"
          && locationUser.professional?.latitude != null
          && locationUser.professional?.longitude != null
          ? {
              latitude: locationUser.professional.latitude,
              longitude: locationUser.professional.longitude,
            }
          : null;

    const professionals = await db.professional.findMany({
      where: {
        publishedAt: { not: null },
        street: { not: null },
        neighborhood: { not: null },
        postalCode: { not: null },
        referencePoint: { not: null },
        user: { is: { role: "PROFESSIONAL", emailVerifiedAt: { not: null } } },
        ...(category ? { category: { contains: category } } : {}),
        ...(region ? { serviceRegion: { contains: region } } : {}),
        ...(q ? {
          OR: [
            { tradeName: { contains: q } },
            { category: { contains: q } },
            { serviceRegion: { contains: q } },
            { description: { contains: q } },
          ],
        } : {}),
      },
      orderBy: { publishedAt: "desc" },
      select: {
        userId: true,
        tradeName: true,
        category: true,
        serviceRegion: true,
        serviceRadius: true,
        latitude: true,
        longitude: true,
        description: true,
        avatarPathname: true,
        city: true,
        state: true,
        selectedPlan: true,
        availability: {
          orderBy: [{ weekday: "asc" }, { startTime: "asc" }],
          select: { id: true, weekday: true, startTime: true, endTime: true },
        },
      },
    });

    const distanceBetweenKm = (
      latitude1: number,
      longitude1: number,
      latitude2: number,
      longitude2: number,
    ) => {
      const radians = (degrees: number) => degrees * Math.PI / 180;
      const deltaLatitude = radians(latitude2 - latitude1);
      const deltaLongitude = radians(longitude2 - longitude1);
      const a =
        Math.sin(deltaLatitude / 2) ** 2 +
        Math.cos(radians(latitude1)) *
        Math.cos(radians(latitude2)) *
        Math.sin(deltaLongitude / 2) ** 2;

      return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    };

    let nearbyProfessionals = professionals.map((item) => ({
      item,
      distanceKm: origin && item.latitude !== null && item.longitude !== null
        ? distanceBetweenKm(
            origin.latitude,
            origin.longitude,
            item.latitude,
            item.longitude,
          )
        : null,
    }));

    let appliedRadiusKm: number | null = null;

    if (origin) {
      for (const radius of [5, 10, 20, 40, 80, 100]) {
        appliedRadiusKm = radius;
        nearbyProfessionals = professionals
          .map((item) => ({
            item,
            distanceKm: item.latitude !== null && item.longitude !== null
              ? distanceBetweenKm(
                  origin.latitude,
                  origin.longitude,
                  item.latitude,
                  item.longitude,
                )
              : null,
          }))
          .filter(({ item, distanceKm }) =>
            distanceKm !== null &&
            distanceKm <= radius &&
            distanceKm <= item.serviceRadius
          )
          .sort((a, b) => (a.distanceKm ?? Infinity) - (b.distanceKm ?? Infinity));

        if (nearbyProfessionals.length >= 10 || radius === 100) break;
      }
    }

    if (origin) {
      const professionalsWithoutLocation = professionals
        .filter((item) => item.latitude === null || item.longitude === null)
        .map((item) => ({ item, distanceKm: null }));

      nearbyProfessionals = [
        ...nearbyProfessionals,
        ...professionalsWithoutLocation,
      ];
    }

    const ids = nearbyProfessionals.map(({ item }) => item.userId);
    const stats = ids.length
      ? await db.review.groupBy({
          by: ["professionalId"],
          where: { professionalId: { in: ids } },
          _avg: { rating: true },
          _count: { _all: true },
        })
      : [];

    const statsById = new Map(stats.map((item) => [
      item.professionalId,
      { average: item._avg.rating ?? 0, count: item._count._all },
    ]));

    res.json(nearbyProfessionals.map(({ item, distanceKm }) => {
      const {
        latitude: _latitude,
        longitude: _longitude,
        avatarPathname,
        ...publicItem
      } = item;

      return {
        ...publicItem,
        avatarUrl: avatarPathname ? `/api/media/professionals/${item.userId}/avatar` : null,
        distanceKm: distanceKm === null ? null : Math.round(distanceKm * 10) / 10,
        searchRadiusKm: appliedRadiusKm,
        rating: statsById.get(item.userId)?.average ?? 0,
        reviewCount: statsById.get(item.userId)?.count ?? 0,
      };
    }));
  });

  const photoLimits = {
    ESSENCIAL: 3,
    PROFISSIONAL: 7,
    PREMIUM: 20,
  } as const;

  app.get("/professional/photos", async (req, res) => {
    const token: unknown = req.cookies.sid;
    const session = typeof token === "string"
      ? await db.session.findUnique({
          where: { tokenHash: hash(token) },
          include: { user: { select: { role: true } } },
        })
      : null;

    if (!session || session.expiresAt < new Date())
      return void res.status(401).json({ error: "NÃƒÂ£o autenticado" });
    if (session.user.role !== "PROFESSIONAL")
      return void res.status(403).json({ error: "Acesso exclusivo para profissionais" });

    const professional = await db.professional.findUnique({
      where: { userId: session.userId },
      select: { selectedPlan: true },
    });
    if (!professional)
      return void res.status(404).json({ error: "Perfil profissional nÃƒÂ£o encontrado" });

    const photos = await db.professionalPhoto.findMany({
      where: { professionalId: session.userId },
      orderBy: { createdAt: "asc" },
      select: { id: true, pathname: true, data: true, createdAt: true },
    });

    res.json({
      photos: photos.map(({ id, pathname, data, createdAt }) => ({
        id,
        url: pathname ? `/api/media/photos/${id}` : data,
        createdAt,
      })),
      limit: photoLimits[professional.selectedPlan],
    });
  });

  app.post(
    "/professional/photos",
    express.raw({ type: "image/webp", limit: "1.5mb" }),
    async (req, res) => {
      const token: unknown = req.cookies.sid;
      const session = typeof token === "string"
        ? await db.session.findUnique({
            where: { tokenHash: hash(token) },
            include: { user: { select: { role: true } } },
          })
        : null;

      if (!session || session.expiresAt < new Date())
        return void res.status(401).json({ error: "NÃƒÂ£o autenticado" });
      if (session.user.role !== "PROFESSIONAL")
        return void res.status(403).json({ error: "Acesso exclusivo para profissionais" });
      if (!Buffer.isBuffer(req.body) || !req.body.length)
        return void res.status(400).json({ error: "Envie uma imagem WebP vÃƒÂ¡lida." });

      const professional = await db.professional.findUnique({
        where: { userId: session.userId },
        select: { selectedPlan: true },
      });
      if (!professional)
        return void res.status(404).json({ error: "Perfil profissional nÃƒÂ£o encontrado" });

      const limit = photoLimits[professional.selectedPlan];
      const count = await db.professionalPhoto.count({
        where: { professionalId: session.userId },
      });
      if (count >= limit)
        return void res.status(409).json({ error: `Limite de ${limit} fotos do seu plano atingido.` });

      const stored = await storeProfessionalImage(
        db,
        session.userId,
        req.body,
        "gallery",
      );

      try {
        const photo = await db.professionalPhoto.create({
          data: {
            professionalId: session.userId,
            pathname: stored.pathname,
          },
          select: { id: true, createdAt: true },
        });

        res.status(201).json({
          photo: {
            ...photo,
            url: `/api/media/photos/${photo.id}`,
          },
          limit,
        });
      } catch (error) {
        await db.pendingBlobDeletion.upsert({
          where: { pathname: stored.pathname },
          create: { pathname: stored.pathname },
          update: {},
        });
        throw error;
      }
    },
  );

  app.delete("/professional/photos/:id", async (req, res) => {
    const token: unknown = req.cookies.sid;
    const session = typeof token === "string"
      ? await db.session.findUnique({
          where: { tokenHash: hash(token) },
          include: { user: { select: { role: true } } },
        })
      : null;

    if (!session || session.expiresAt < new Date())
      return void res.status(401).json({ error: "NÃƒÂ£o autenticado" });
    if (session.user.role !== "PROFESSIONAL")
      return void res.status(403).json({ error: "Acesso exclusivo para profissionais" });

    const photo = await db.professionalPhoto.findFirst({
      where: { id: req.params.id, professionalId: session.userId },
      select: { id: true, pathname: true },
    });

    if (!photo)
      return void res.status(404).json({ error: "Foto nÃƒÂ£o encontrada" });

    await db.$transaction(async (tx) => {
      if (photo.pathname) {
        await tx.pendingBlobDeletion.upsert({
          where: { pathname: photo.pathname },
          create: { pathname: photo.pathname },
          update: {},
        });
      }

      await tx.professionalPhoto.delete({
        where: { id: photo.id },
      });
    });

    res.json({ ok: true });
  });

  app.put(
    "/professional/avatar",
    express.raw({ type: "image/webp", limit: "1.5mb" }),
    async (req, res) => {
      const token: unknown = req.cookies.sid;
      const session = typeof token === "string"
        ? await db.session.findUnique({
            where: { tokenHash: hash(token) },
            include: { user: { select: { role: true } } },
          })
        : null;

      if (!session || session.expiresAt < new Date())
        return void res.status(401).json({ error: "NÃƒÂ£o autenticado" });
      if (session.user.role !== "PROFESSIONAL")
        return void res.status(403).json({ error: "Acesso exclusivo para profissionais" });
      if (!Buffer.isBuffer(req.body) || !req.body.length)
        return void res.status(400).json({ error: "Envie uma imagem WebP vÃƒÂ¡lida." });

      const professional = await db.professional.findUnique({
        where: { userId: session.userId },
        select: { avatarPathname: true },
      });
      if (!professional)
        return void res.status(404).json({ error: "Perfil profissional nÃƒÂ£o encontrado" });

      const stored = await storeProfessionalImage(
        db,
        session.userId,
        req.body,
        "avatar",
      );

      try {
        await db.$transaction(async (tx) => {
          await tx.professional.update({
            where: { userId: session.userId },
            data: { avatarPathname: stored.pathname },
          });

          if (professional.avatarPathname) {
            await tx.pendingBlobDeletion.upsert({
              where: { pathname: professional.avatarPathname },
              create: { pathname: professional.avatarPathname },
              update: {},
            });
          }
        });
      } catch (error) {
        await db.pendingBlobDeletion.upsert({
          where: { pathname: stored.pathname },
          create: { pathname: stored.pathname },
          update: {},
        });
        throw error;
      }

      res.json({
        ok: true,
        avatarUrl: `/api/media/professionals/${session.userId}/avatar`,
      });
    },
  );

  app.get("/media/professionals/:id/avatar", async (req, res) => {
    const token: unknown = req.cookies.sid;
    const session = typeof token === "string"
      ? await db.session.findUnique({
          where: { tokenHash: hash(token) },
          select: { userId: true, expiresAt: true },
        })
      : null;

    if (!session || session.expiresAt < new Date())
      return void res.status(401).json({ error: "NÃƒÂ£o autenticado" });

    const professional = await db.professional.findUnique({
      where: { userId: req.params.id },
      select: {
        avatarPathname: true,
        publishedAt: true,
        user: { select: { role: true, emailVerifiedAt: true } },
      },
    });

    if (!professional)
      return void res.status(404).json({ error: "Imagem nÃƒÂ£o encontrada" });

    const isOwner = session.userId === req.params.id;
    const isPublic =
      !!professional.publishedAt &&
      professional.user.role === "PROFESSIONAL" &&
      !!professional.user.emailVerifiedAt;

    if (!isOwner && !isPublic)
      return void res.status(404).json({ error: "Imagem nÃƒÂ£o encontrada" });

    if (!professional.avatarPathname)
      return void res.status(404).json({ error: "Imagem nÃƒÂ£o encontrada" });

    const image = await readProfessionalImage(
      db,
      req.params.id,
      professional.avatarPathname,
    );

    res
      .type("image/webp")
      .set("Cache-Control", "private, no-store")
      .set("X-Content-Type-Options", "nosniff")
      .send(image);
  });
  app.get("/media/photos/:id", async (req, res) => {
    const token: unknown = req.cookies.sid;
    const session = typeof token === "string"
      ? await db.session.findUnique({
          where: { tokenHash: hash(token) },
          select: { userId: true, expiresAt: true },
        })
      : null;

    if (!session || session.expiresAt < new Date())
      return void res.status(401).json({ error: "NÃƒÂ£o autenticado" });

    const photo = await db.professionalPhoto.findUnique({
      where: { id: req.params.id },
      select: {
        pathname: true,
        professional: {
          select: {
            userId: true,
            publishedAt: true,
            user: { select: { role: true, emailVerifiedAt: true } },
          },
        },
      },
    });

    if (!photo)
      return void res.status(404).json({ error: "Imagem nÃƒÂ£o encontrada" });

    const isOwner = session.userId === photo.professional.userId;
    const isPublic =
      !!photo.professional.publishedAt &&
      photo.professional.user.role === "PROFESSIONAL" &&
      !!photo.professional.user.emailVerifiedAt;

    if (!isOwner && !isPublic)
      return void res.status(404).json({ error: "Imagem nÃƒÂ£o encontrada" });

    if (!photo.pathname)
      return void res.status(404).json({ error: "Imagem nÃƒÂ£o encontrada" });

    const image = await readProfessionalImage(
      db,
      photo.professional.userId,
      photo.pathname,
    );

    res
      .type("image/webp")
      .set("Cache-Control", "private, no-store")
      .set("X-Content-Type-Options", "nosniff")
      .send(image);
  });  app.get("/professionals/:id", async (req, res) => {
    const token: unknown = req.cookies.sid;
    const session = typeof token === "string"
      ? await db.session.findUnique({
          where: { tokenHash: hash(token) },
          include: { user: { select: { id: true, role: true } } },
        })
      : null;

    if (!session || session.expiresAt < new Date())
      return void res.status(401).json({
        error: "Entre na sua conta para visualizar o perfil do profissional.",
      });

    if (!["CLIENT", "PROFESSIONAL"].includes(session.user.role))
      return void res.status(403).json({ error: "Acesso nÃƒÂ£o permitido." });

    const professional = await db.professional.findFirst({
      where: {
        userId: req.params.id,
        publishedAt: { not: null },
        street: { not: null },
        neighborhood: { not: null },
        postalCode: { not: null },
        referencePoint: { not: null },
        user: { is: { role: "PROFESSIONAL", emailVerifiedAt: { not: null } } },
      },
      select: {
        userId: true,
        tradeName: true,
        category: true,
        serviceRegion: true,
        serviceRadius: true,
        latitude: true,
        longitude: true,
        description: true,
        avatarPathname: true,
        avatarData: true,
        city: true,
        state: true,
        selectedPlan: true,
        availability: {
          orderBy: [{ weekday: "asc" }, { startTime: "asc" }],
          select: { id: true, weekday: true, startTime: true, endTime: true },
        },
        availabilityDates: {
          orderBy: { date: "asc" },
          select: {
            id: true,
            date: true,
            isAvailable: true,
            intervals: {
              orderBy: { startTime: "asc" },
              select: { id: true, startTime: true, endTime: true },
            },
          },
        },        photos: {
          orderBy: { createdAt: "asc" },
          select: { id: true, pathname: true, data: true, createdAt: true },
        },
        reviews: {
          orderBy: { createdAt: "desc" },
          take: 30,
          select: {
            rating: true,
            comment: true,
            createdAt: true,
            client: { select: { name: true } },
          },
        },
      },
    });

    if (!professional) return void res.status(404).json({ error: "Profissional nÃƒÂ£o encontrado" });

    const stats = await db.review.aggregate({
      where: { professionalId: professional.userId },
      _avg: { rating: true },
      _count: { _all: true },
    });

    const { avatarPathname, avatarData, photos, ...publicProfessional } = professional;

    res.json({
      ...publicProfessional,
      avatarUrl: avatarPathname
        ? `/api/media/professionals/${professional.userId}/avatar`
        : avatarData ?? null,
      photos: photos.map(({ id, pathname, data, createdAt }) => ({
        id,
        url: pathname ? `/api/media/photos/${id}` : data,
        createdAt,
      })),
      rating: stats._avg.rating ?? 0,
      reviewCount: stats._count._all,
    });
  });

  app.post("/professionals/:id/reviews", async (req, res) => {
    const token: unknown = req.cookies.sid;
    const session = typeof token === "string"
      ? await db.session.findUnique({
          where: { tokenHash: hash(token) },
          include: { user: { select: { id: true, role: true } } },
        })
      : null;

    if (!session || session.expiresAt < new Date())
      return void res.status(401).json({ error: "Entre como cliente para avaliar" });

    if (session.user.role !== "CLIENT")
      return void res.status(403).json({ error: "Somente clientes podem avaliar profissionais" });

    const data = reviewSchema.parse(req.body);
    const professional = await db.professional.findFirst({
      where: {
        userId: req.params.id,
        publishedAt: { not: null },
        street: { not: null },
        neighborhood: { not: null },
        postalCode: { not: null },
        referencePoint: { not: null },
        user: { is: { role: "PROFESSIONAL", emailVerifiedAt: { not: null } } },
      },
      select: { userId: true },
    });

    if (!professional)
      return void res.status(404).json({ error: "Profissional nÃƒÂ£o encontrado" });

    await db.review.upsert({
      where: {
        professionalId_clientId: {
          professionalId: professional.userId,
          clientId: session.userId,
        },
      },
      create: {
        professionalId: professional.userId,
        clientId: session.userId,
        rating: data.rating,
        comment: data.comment || null,
      },
      update: {
        rating: data.rating,
        comment: data.comment || null,
      },
    });

    res.json({ ok: true });
  });
  const serviceRequestSchema = z.object({
    description: z.string().trim().min(20).max(2000),
    contactPhone: z.string().trim().max(30).optional().default(""),
    contactEmail: z.string().trim().max(254).email().optional().or(z.literal("")).default(""),
    category: z.string().trim().min(2).max(80),
    propertyType: z.enum(["HOUSE", "BUILDING"]),
    urgency: z.enum(["LOW", "MEDIUM", "HIGH", "EMERGENCY"]),
  }).superRefine((data, ctx) => {
    const digits = data.contactPhone.replace(/\D/g, "");

    if (!digits && !data.contactEmail) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Informe telefone ou e-mail para contato.",
        path: ["contactPhone"],
      });
    }

    if (data.contactPhone && digits.length < 10) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Informe um telefone vÃƒÂ¡lido com DDD.",
        path: ["contactPhone"],
      });
    }
  });

  // Clientes autenticados podem publicar solicitaÃƒÂ§ÃƒÂµes de serviÃƒÂ§o.
  app.post("/service-requests", async (req, res) => {
    const input = serviceRequestSchema.parse(req.body);
    const token: unknown = req.cookies.sid;

    const session = typeof token === "string"
      ? await db.session.findUnique({
          where: { tokenHash: hash(token) },
          include: { user: { select: { id: true, role: true } } },
        })
      : null;

    if (!session || session.expiresAt < new Date())
      return void res.status(401).json({ error: "Entre como cliente para publicar uma solicitaÃƒÂ§ÃƒÂ£o." });

    if (session.user.role !== "CLIENT")
      return void res.status(403).json({ error: "Somente clientes podem publicar solicitaÃƒÂ§ÃƒÂµes." });

    const created = await db.serviceRequest.create({
      data: {
        clientId: session.userId,
        description: input.description,
        contactPhone: input.contactPhone || null,
        contactEmail: input.contactEmail || null,
        category: input.category,
        propertyType: input.propertyType,
        urgency: input.urgency,
      },
      select: {
        id: true,
        description: true,
        contactPhone: true,
        contactEmail: true,
        category: true,
        propertyType: true,
        urgency: true,
        createdAt: true,
      },
    });

    res.status(201).json(created);
  });

  // Profissionais autenticados podem consultar todas as solicitaÃƒÂ§ÃƒÂµes.
  // Profissionais consultam chamados abertos sem acesso aos contatos do cliente.
  app.get("/service-requests", async (req, res) => {
    const token: unknown = req.cookies.sid;

    const session = typeof token === "string"
      ? await db.session.findUnique({
          where: { tokenHash: hash(token) },
          include: { user: { select: { id: true, role: true } } },
        })
      : null;

    if (!session || session.expiresAt < new Date())
      return void res.status(401).json({ error: "Entre como profissional para consultar as solicitacoes." });

    if (session.user.role !== "PROFESSIONAL")
      return void res.status(403).json({ error: "Acesso exclusivo para profissionais." });

    const requests = await db.serviceRequest.findMany({
      where: { OR: [{ status: "OPEN" }, { status: { in: ["IN_PROGRESS", "COMPLETED", "CANCELLED"] }, selectedProfessionalId: session.userId }] },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        description: true,
        category: true,
        propertyType: true,
        urgency: true,
        status: true,
        selectedProfessionalId: true,
        createdAt: true,
        _count: { select: { interests: true } },
        interests: {
          where: { professionalId: session.userId },
          select: { id: true },
        },
      },
    });

    res.json(requests.map(({ _count, interests, ...request }) => ({
      ...request,
      interestCount: _count.interests,
      hasInterest: interests.length > 0,
    })));
  });

  // Um profissional pode demonstrar interesse uma unica vez por chamado.
  app.post("/service-requests/:id/interests", async (req, res) => {
    const token: unknown = req.cookies.sid;

    const session = typeof token === "string"
      ? await db.session.findUnique({
          where: { tokenHash: hash(token) },
          include: { user: { select: { id: true, role: true } } },
        })
      : null;

    if (!session || session.expiresAt < new Date())
      return void res.status(401).json({ error: "Entre como profissional para demonstrar interesse." });

    if (session.user.role !== "PROFESSIONAL")
      return void res.status(403).json({ error: "Acesso exclusivo para profissionais." });

    const professional = await db.professional.findUnique({
      where: { userId: session.userId },
      select: { userId: true },
    });

    if (!professional)
      return void res.status(403).json({ error: "Perfil profissional nao encontrado." });

    const requestId = z.string().trim().min(1).max(100).parse(req.params.id);

    const request = await db.serviceRequest.findUnique({
      where: { id: requestId },
      select: { id: true, status: true },
    });

    if (!request)
      return void res.status(404).json({ error: "Solicitacao nao encontrada." });

    if (request.status !== "OPEN")
      return void res.status(409).json({ error: "Esta solicitacao nao esta mais aberta." });

    await db.$transaction(async (tx) => {
      const current = await tx.serviceRequest.findUnique({
        where: { id: requestId },
        select: { status: true, clientId: true },
      });

      if (!current || current.status !== "OPEN")
        throw Object.assign(new Error("Solicitacao encerrada."), { status: 409 });

      await tx.serviceRequestInterest.create({
        data: {
          serviceRequestId: requestId,
          professionalId: session.userId,
        },
      });

      await tx.notification.create({
        data: {
          userId: current.clientId,
          serviceRequestId: requestId,
          type: "SERVICE_REQUEST_INTEREST",
          title: "Novo profissional interessado",
          message: "Um profissional demonstrou interesse na sua solicitacao.",
        },
      });
    });

    res.status(201).json({ ok: true, message: "Interesse registrado com sucesso." });
  });
  // Cliente consulta suas solicitacoes e os profissionais interessados.
  app.get("/service-requests/mine", async (req, res) => {
    const token: unknown = req.cookies.sid;

    const session = typeof token === "string"
      ? await db.session.findUnique({
          where: { tokenHash: hash(token) },
          include: { user: { select: { id: true, role: true } } },
        })
      : null;

    if (!session || session.expiresAt < new Date())
      return void res.status(401).json({ error: "Entre como cliente para consultar seus servicos." });

    if (session.user.role !== "CLIENT")
      return void res.status(403).json({ error: "Acesso exclusivo para clientes." });

    const requests = await db.serviceRequest.findMany({
      where: { clientId: session.userId, status: { not: "COMPLETED" } },
      orderBy: { createdAt: "desc" },
      include: {
        interests: {
          orderBy: { createdAt: "asc" },
          select: {
            id: true,
            status: true,
            createdAt: true,
            professional: {
              select: {
                userId: true,
                tradeName: true,
                category: true,
                description: true,
                avatarPathname: true,
                city: true,
                state: true,
                user: { select: { name: true } },
                reviews: {
                  select: {
                    rating: true,
                    comment: true,
                    createdAt: true,
                  },
                  orderBy: { createdAt: "desc" },
                },
              },
            },
          },
        },
        selectedProfessional: {
          select: {
            userId: true,
            tradeName: true,
            category: true,
            phone: true,
            professionalEmail: true,
            user: { select: { name: true } },
          },
        },
      },
    });

    res.json(requests.map((request) => ({
      ...request,
      interests: request.interests.map((interest) => {
        const { reviews, avatarPathname, ...professional } = interest.professional;
        const averageRating = reviews.length
          ? reviews.reduce((total, review) => total + review.rating, 0) / reviews.length
          : null;

        return {
          ...interest,
          professional: {
            ...professional,
            avatarUrl: avatarPathname
              ? `/api/media/professionals/${professional.userId}/avatar`
              : null,
            averageRating,
            reviewCount: reviews.length,
            reviews,
          },
        };
      }),
    })));
  });

  // Cliente escolhe um dos profissionais que demonstraram interesse.
  app.post("/service-requests/:id/select", async (req, res) => {
    const token: unknown = req.cookies.sid;

    const session = typeof token === "string"
      ? await db.session.findUnique({
          where: { tokenHash: hash(token) },
          include: { user: { select: { id: true, role: true } } },
        })
      : null;

    if (!session || session.expiresAt < new Date())
      return void res.status(401).json({ error: "Entre como cliente para escolher um profissional." });

    if (session.user.role !== "CLIENT")
      return void res.status(403).json({ error: "Somente clientes podem escolher profissionais." });

    const requestId = z.string().trim().min(1).max(100).parse(req.params.id);
    const input = z.object({
      professionalId: z.string().trim().min(1).max(100),
    }).parse(req.body);

    await db.$transaction(async (tx) => {
      const request = await tx.serviceRequest.findFirst({
        where: {
          id: requestId,
          clientId: session.userId,
          status: "OPEN",
          selectedProfessionalId: null,
        },
        include: {
          interests: {
            where: { status: "PENDING" },
            select: { professionalId: true },
          },
        },
      });

      if (!request)
        throw Object.assign(new Error("Solicitacao nao encontrada ou ja encerrada."), { status: 409 });

      const interested = request.interests.some(
        (interest) => interest.professionalId === input.professionalId,
      );

      if (!interested)
        throw Object.assign(new Error("Este profissional nao demonstrou interesse nesta solicitacao."), { status: 400 });

      const professional = await tx.professional.findUnique({
        where: { userId: input.professionalId },
        select: { selectedPlan: true },
      });

      if (!professional)
        throw Object.assign(new Error("Perfil profissional nao encontrado."), { status: 404 });

      const monthlyLimits = {
        ESSENCIAL: 3,
        PROFISSIONAL: 15,
        PREMIUM: null,
      } as const;

      const monthlyLimit = monthlyLimits[professional.selectedPlan];

      if (monthlyLimit !== null) {
        const now = new Date();
        const dateParts = new Intl.DateTimeFormat("en-US", {
          timeZone: "America/Sao_Paulo",
          year: "numeric",
          month: "numeric",
        }).formatToParts(now);

        const year = Number(dateParts.find((part) => part.type === "year")?.value);
        const month = Number(dateParts.find((part) => part.type === "month")?.value);

        const monthStart = new Date(Date.UTC(year, month - 1, 1, 3));
        const nextMonthStart = new Date(Date.UTC(year, month, 1, 3));

        const monthlyCount = await tx.serviceRequest.count({
          where: {
            selectedProfessionalId: input.professionalId,
            selectedAt: {
              gte: monthStart,
              lt: nextMonthStart,
            },
            status: {
              in: ["IN_PROGRESS", "COMPLETED"],
            },
          },
        });

        if (monthlyCount >= monthlyLimit) {
          throw Object.assign(
            new Error(`Limite mensal de ${monthlyLimit} atendimentos do plano atingido.`),
            { status: 409 },
          );
        }
      }
      const updated = await tx.serviceRequest.updateMany({
        where: {
          id: requestId,
          clientId: session.userId,
          status: "OPEN",
          selectedProfessionalId: null,
        },
        data: {
          status: "IN_PROGRESS",
          selectedProfessionalId: input.professionalId,
          selectedAt: new Date(),
        },
      });

      if (updated.count !== 1)
        throw Object.assign(new Error("Esta solicitacao ja foi selecionada."), { status: 409 });

      await tx.serviceRequestInterest.updateMany({
        where: {
          serviceRequestId: requestId,
          status: "PENDING",
        },
        data: { status: "NOT_SELECTED" },
      });

      await tx.serviceRequestInterest.update({
        where: {
          serviceRequestId_professionalId: {
            serviceRequestId: requestId,
            professionalId: input.professionalId,
          },
        },
        data: { status: "SELECTED" },
      });

      await tx.notification.create({
        data: {
          userId: input.professionalId,
          serviceRequestId: requestId,
          type: "SERVICE_REQUEST_SELECTED",
          title: "Voce foi escolhido!",
          message: "O cliente escolheu voce para realizar o servico. Consulte os detalhes da solicitacao.",
        },
      });

      const otherProfessionals = request.interests
        .filter((interest) => interest.professionalId !== input.professionalId)
        .map((interest) => interest.professionalId);

      if (otherProfessionals.length > 0) {
        await tx.notification.createMany({
          data: otherProfessionals.map((professionalId) => ({
            userId: professionalId,
            serviceRequestId: requestId,
            type: "SERVICE_REQUEST_NOT_SELECTED" as const,
            title: "Solicitacao encerrada",
            message: "O cliente escolheu outro profissional para realizar este servico.",
          })),
        });
      }
    });

    res.json({ ok: true, message: "Profissional selecionado com sucesso." });
  });
  // Somente o profissional selecionado pode concluir o servico.
  app.patch("/service-requests/:id/status", async (req, res) => {
    const token: unknown = req.cookies.sid;

    const session = typeof token === "string"
      ? await db.session.findUnique({
          where: { tokenHash: hash(token) },
          include: { user: { select: { id: true, role: true } } },
        })
      : null;

    if (!session || session.expiresAt < new Date())
      return void res.status(401).json({ error: "Entre como profissional para concluir o servico." });

    if (session.user.role !== "PROFESSIONAL")
      return void res.status(403).json({ error: "Somente profissionais podem concluir o servico." });

    const requestId = z.string().trim().min(1).max(100).parse(req.params.id);
    const input = z.object({
      status: z.literal("COMPLETED"),
    }).parse(req.body);

    const request = await db.serviceRequest.findFirst({
      where: {
        id: requestId,
        selectedProfessionalId: session.userId,
        status: "IN_PROGRESS",
      },
      select: {
        id: true,
        clientId: true,
      },
    });

    if (!request)
      return void res.status(404).json({ error: "Servico nao encontrado ou voce nao foi selecionado." });

    await db.$transaction(async (tx) => {
      const updated = await tx.serviceRequest.updateMany({
        where: {
          id: requestId,
          selectedProfessionalId: session.userId,
          status: "IN_PROGRESS",
        },
        data: { status: input.status },
      });

      if (updated.count !== 1)
        throw Object.assign(new Error("O status do servico foi alterado."), { status: 409 });

      await tx.notification.create({
        data: {
          userId: request.clientId,
          serviceRequestId: requestId,
          type: "SERVICE_REQUEST_COMPLETED",
          title: "Servico concluido",
          message: "O profissional informou que concluiu o servico.",
        },
      });
    });

    res.json({ ok: true, message: "Servico marcado como concluido." });
  });
  // Cliente ou profissional selecionado pode cancelar um atendimento em andamento.
  app.patch("/service-requests/:id/cancel", async (req, res) => {
    const token: unknown = req.cookies.sid;

    const session = typeof token === "string"
      ? await db.session.findUnique({
          where: { tokenHash: hash(token) },
          include: { user: { select: { id: true, role: true } } },
        })
      : null;

    if (!session || session.expiresAt < new Date())
      return void res.status(401).json({ error: "Entre na sua conta para cancelar o atendimento." });

    const requestId = z.string().trim().min(1).max(100).parse(req.params.id);

    const request = await db.serviceRequest.findFirst({
      where: {
        id: requestId,
        status: "IN_PROGRESS",
      },
      select: {
        id: true,
        clientId: true,
        selectedProfessionalId: true,
      },
    });

    if (!request || !request.selectedProfessionalId)
      return void res.status(404).json({ error: "Atendimento nao encontrado ou ja encerrado." });

    const isClient = session.user.role === "CLIENT" &&
      request.clientId === session.userId;

    const isProfessional = session.user.role === "PROFESSIONAL" &&
      request.selectedProfessionalId === session.userId;

    if (!isClient && !isProfessional)
      return void res.status(403).json({ error: "Voce nao tem permissao para cancelar este atendimento." });

    const otherUserId = isClient
      ? request.selectedProfessionalId
      : request.clientId;

    await db.$transaction(async (tx) => {
      const updated = await tx.serviceRequest.updateMany({
        where: {
          id: requestId,
          clientId: request.clientId,
          selectedProfessionalId: request.selectedProfessionalId,
          status: "IN_PROGRESS",
        },
        data: { status: "CANCELLED" },
      });

      if (updated.count !== 1)
        throw Object.assign(new Error("O atendimento ja foi alterado ou encerrado."), { status: 409 });

      await tx.notification.create({
        data: {
          userId: otherUserId,
          serviceRequestId: requestId,
          type: "SERVICE_REQUEST_CANCELLED",
          title: "Atendimento cancelado",
          message: isClient
            ? "O cliente cancelou o atendimento."
            : "O profissional cancelou o atendimento.",
        },
      });
    });

    res.json({ ok: true, message: "Atendimento cancelado com sucesso." });
  });
  // Cliente exclui uma solicitacao ainda aberta e sem profissional escolhido.
  app.delete("/service-requests/:id", async (req, res) => {
    const token: unknown = req.cookies.sid;

    const session = typeof token === "string"
      ? await db.session.findUnique({
          where: { tokenHash: hash(token) },
          include: { user: { select: { id: true, role: true } } },
        })
      : null;

    if (!session || session.expiresAt < new Date())
      return void res.status(401).json({ error: "Entre como cliente para excluir a solicitacao." });

    if (session.user.role !== "CLIENT")
      return void res.status(403).json({ error: "Somente clientes podem excluir solicitacoes." });

    const requestId = z.string().trim().min(1).max(100).parse(req.params.id);

    await db.$transaction(async (tx) => {
      const request = await tx.serviceRequest.findFirst({
        where: {
          id: requestId,
          clientId: session.userId,
          status: "OPEN",
          selectedProfessionalId: null,
        },
        select: {
          id: true,
          interests: { select: { professionalId: true } },
        },
      });

      if (!request)
        throw Object.assign(new Error("Somente solicitacoes abertas e sem profissional escolhido podem ser excluidas."), { status: 409 });

      if (request.interests.length > 0) {
        await tx.notification.createMany({
          data: request.interests.map((interest) => ({
            userId: interest.professionalId,
            serviceRequestId: requestId,
            type: "SERVICE_REQUEST_CANCELLED" as const,
            title: "Solicitacao removida",
            message: "O cliente removeu a solicitacao na qual voce demonstrou interesse.",
          })),
        });
      }

      const deleted = await tx.serviceRequest.deleteMany({
        where: {
          id: requestId,
          clientId: session.userId,
          status: "OPEN",
          selectedProfessionalId: null,
        },
      });

      if (deleted.count !== 1)
        throw Object.assign(new Error("Nao foi possivel excluir esta solicitacao."), { status: 409 });
    });

    res.json({ ok: true, message: "Solicitacao excluida." });
  });

  // Usuario consulta somente suas proprias notificacoes.
  app.get("/notifications", async (req, res) => {
    const token: unknown = req.cookies.sid;

    const session = typeof token === "string"
      ? await db.session.findUnique({
          where: { tokenHash: hash(token) },
          include: { user: { select: { id: true, role: true } } },
        })
      : null;

    if (!session || session.expiresAt < new Date())
      return void res.status(401).json({ error: "Entre para consultar suas notificacoes." });

    const [notifications, unreadCount] = await Promise.all([
      db.notification.findMany({
        where: { userId: session.userId },
        orderBy: { createdAt: "desc" },
        take: 50,
        select: {
          id: true,
          serviceRequestId: true,
          type: true,
          title: true,
          message: true,
          readAt: true,
          createdAt: true,
        },
      }),
      db.notification.count({
        where: {
          userId: session.userId,
          readAt: null,
        },
      }),
    ]);

    res.json({ notifications, unreadCount });
  });

  // Marca uma notificacao propria como lida.
  app.patch("/notifications/:id/read", async (req, res) => {
    const token: unknown = req.cookies.sid;

    const session = typeof token === "string"
      ? await db.session.findUnique({
          where: { tokenHash: hash(token) },
          include: { user: { select: { id: true, role: true } } },
        })
      : null;

    if (!session || session.expiresAt < new Date())
      return void res.status(401).json({ error: "Entre para atualizar suas notificacoes." });

    const notificationId = z.string().trim().min(1).max(100).parse(req.params.id);

    const updated = await db.notification.updateMany({
      where: {
        id: notificationId,
        userId: session.userId,
        readAt: null,
      },
      data: { readAt: new Date() },
    });

    if (updated.count === 0) {
      const exists = await db.notification.findFirst({
        where: {
          id: notificationId,
          userId: session.userId,
        },
        select: { id: true },
      });

      if (!exists)
        return void res.status(404).json({ error: "Notificacao nao encontrada." });
    }

    res.json({ ok: true });
  });

  // Marca todas as notificacoes do usuario como lidas.
  app.post("/notifications/read-all", async (req, res) => {
    const token: unknown = req.cookies.sid;

    const session = typeof token === "string"
      ? await db.session.findUnique({
          where: { tokenHash: hash(token) },
          include: { user: { select: { id: true, role: true } } },
        })
      : null;

    if (!session || session.expiresAt < new Date())
      return void res.status(401).json({ error: "Entre para atualizar suas notificacoes." });

    const result = await db.notification.updateMany({
      where: {
        userId: session.userId,
        readAt: null,
      },
      data: { readAt: new Date() },
    });

    res.json({ ok: true, updated: result.count });
  });
  // Chat privado entre cliente e profissional escolhido.
  app.get("/service-requests/:id/messages", async (req, res) => {
    const token: unknown = req.cookies.sid;
    const session = typeof token === "string"
      ? await db.session.findUnique({
          where: { tokenHash: hash(token) },
          include: { user: { select: { id: true, role: true } } },
        })
      : null;

    if (!session || session.expiresAt < new Date())
      return void res.status(401).json({ error: "SessÃƒÂ£o invÃƒÂ¡lida ou expirada." });

    if (session.user.role !== "CLIENT" && session.user.role !== "PROFESSIONAL")
      return void res.status(403).json({ error: "Acesso nÃƒÂ£o permitido." });

    const requestId = z.string().trim().min(1).max(100).parse(req.params.id);
    const participantWhere = session.user.role === "CLIENT"
      ? { clientId: session.userId }
      : { selectedProfessionalId: session.userId };

    const request = await db.serviceRequest.findFirst({
      where: {
        id: requestId,
        ...participantWhere,
        status: { in: ["IN_PROGRESS", "COMPLETED", "CANCELLED"] },
        selectedProfessionalId: { not: null },
      },
      select: { id: true, clientId: true, selectedProfessionalId: true },
    });

    if (!request)
      return void res.status(404).json({ error: "Conversa nÃƒÂ£o encontrada ou sem permissÃƒÂ£o." });

    const now = new Date();
    await db.serviceMessage.deleteMany({
      where: { serviceRequestId: requestId, expiresAt: { lte: now } },
    });

    const messages = await db.serviceMessage.findMany({
      where: { serviceRequestId: requestId, expiresAt: { gt: now } },
      orderBy: { createdAt: "asc" },
      include: { sender: { select: { id: true, name: true, role: true } } },
    });

    const peerId = request.clientId === session.userId
      ? request.selectedProfessionalId
      : request.clientId;
    const typingKey = `${requestId}:${peerId}`;
    const peerTyping = typingUsers.get(typingKey);
    const isPeerTyping = Boolean(peerTyping && peerTyping.expiresAt > Date.now());

    if (peerTyping && !isPeerTyping) typingUsers.delete(typingKey);

    res.json({
      messages: messages.map((message) => ({
        id: message.id,
        body: message.body,
        createdAt: message.createdAt,
        expiresAt: message.expiresAt,
        sender: message.sender,
        mine: message.senderId === session.userId,
      })),
      typing: isPeerTyping,
    });
  });

  app.post(
    "/service-requests/:id/typing",
    rateLimit({ windowMs: 60_000, limit: 45, standardHeaders: true, legacyHeaders: false }),
    async (req, res) => {
      const token: unknown = req.cookies.sid;
      const session = typeof token === "string"
        ? await db.session.findUnique({
            where: { tokenHash: hash(token) },
            include: { user: { select: { id: true, role: true } } },
          })
        : null;

      if (!session || session.expiresAt < new Date())
        return void res.status(401).json({ error: "SessÃƒÂ£o invÃƒÂ¡lida ou expirada." });

      if (session.user.role !== "CLIENT" && session.user.role !== "PROFESSIONAL")
        return void res.status(403).json({ error: "Acesso nÃƒÂ£o permitido." });

      const requestId = z.string().trim().min(1).max(100).parse(req.params.id);
      const input = z.object({ typing: z.boolean() }).parse(req.body);

      const participantWhere = session.user.role === "CLIENT"
        ? { clientId: session.userId }
        : { selectedProfessionalId: session.userId };

      const request = await db.serviceRequest.findFirst({
        where: {
          id: requestId,
          ...participantWhere,
          status: { in: ["IN_PROGRESS", "COMPLETED", "CANCELLED"] },
          selectedProfessionalId: { not: null },
        },
        select: { id: true },
      });

      if (!request)
        return void res.status(404).json({ error: "Conversa nÃƒÂ£o encontrada ou sem permissÃƒÂ£o." });

      const typingKey = `${requestId}:${session.userId}`;

      if (input.typing) {
        typingUsers.set(typingKey, {
          userId: session.userId,
          expiresAt: Date.now() + 5000,
        });
      } else {
        typingUsers.delete(typingKey);
      }

      res.json({ ok: true });
    }
  );

  app.post(
    "/service-requests/:id/messages",
    rateLimit({ windowMs: 60_000, limit: 20, standardHeaders: true, legacyHeaders: false }),
    async (req, res) => {
      const token: unknown = req.cookies.sid;
      const session = typeof token === "string"
        ? await db.session.findUnique({
            where: { tokenHash: hash(token) },
            include: { user: { select: { id: true, role: true } } },
          })
        : null;

      if (!session || session.expiresAt < new Date())
        return void res.status(401).json({ error: "SessÃƒÂ£o invÃƒÂ¡lida ou expirada." });

      if (session.user.role !== "CLIENT" && session.user.role !== "PROFESSIONAL")
        return void res.status(403).json({ error: "Acesso nÃƒÂ£o permitido." });

      const requestId = z.string().trim().min(1).max(100).parse(req.params.id);
      const input = z.object({ body: z.string().trim().min(1).max(2000) }).parse(req.body);

      const participantWhere = session.user.role === "CLIENT"
        ? { clientId: session.userId }
        : { selectedProfessionalId: session.userId };

      const request = await db.serviceRequest.findFirst({
        where: {
          id: requestId,
          ...participantWhere,
          status: { in: ["IN_PROGRESS", "COMPLETED", "CANCELLED"] },
          selectedProfessionalId: { not: null },
        },
        select: { id: true },
      });

      if (!request)
        return void res.status(404).json({ error: "Conversa nÃƒÂ£o encontrada ou sem permissÃƒÂ£o." });

      const message = await db.serviceMessage.create({
        data: {
          serviceRequestId: requestId,
          senderId: session.userId,
          body: input.body,
          expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
        },
        include: { sender: { select: { id: true, name: true, role: true } } },
      });

      res.status(201).json({
        id: message.id,
        body: message.body,
        createdAt: message.createdAt,
        expiresAt: message.expiresAt,
        sender: message.sender,
        mine: true,
      });
    }
  );
  // Somente o profissional escolhido pode consultar os contatos do cliente.
  app.get("/service-requests/:id/details", async (req, res) => {
    const token: unknown = req.cookies.sid;

    const session = typeof token === "string"
      ? await db.session.findUnique({
          where: { tokenHash: hash(token) },
          include: { user: { select: { id: true, role: true } } },
        })
      : null;

    if (!session || session.expiresAt < new Date())
      return void res.status(401).json({ error: "Entre como profissional para consultar o servico." });

    if (session.user.role !== "PROFESSIONAL")
      return void res.status(403).json({ error: "Acesso exclusivo para profissionais." });

    const requestId = z.string().trim().min(1).max(100).parse(req.params.id);

    const request = await db.serviceRequest.findFirst({
      where: {
        id: requestId,
        selectedProfessionalId: session.userId,
        status: { in: ["IN_PROGRESS", "COMPLETED", "CANCELLED"] },
      },
      select: {
        id: true,
        description: true,
        contactPhone: true,
        contactEmail: true,
        category: true,
        propertyType: true,
        urgency: true,
        status: true,
        selectedAt: true,
        createdAt: true,
        client: {
          select: { name: true },
        },
      },
    });

    if (!request)
      return void res.status(404).json({ error: "Servico nao encontrado ou voce nao foi selecionado." });

    res.json(request);
  });
  app.post(
    "/professional/account/delete",
    rateLimit({ windowMs: 15 * 60_000, limit: 5, standardHeaders: true, legacyHeaders: false }),
    async (req, res) => {
      const input = z.object({
        identifier: z.string().trim().min(1).max(160),
        password: z.string().min(1).max(200),
      }).parse(req.body);

      const token: unknown = req.cookies.sid;
      const session = typeof token === "string"
        ? await db.session.findUnique({
            where: { tokenHash: hash(token) },
            include: { user: { include: { professional: true } } },
          })
        : null;

      if (!session || session.expiresAt < new Date())
        return void res.status(401).json({ error: "SessÃƒÂ£o expirada. Entre novamente." });

      const user = session.user;
      if (user.role !== "PROFESSIONAL" || !user.professional)
        return void res.status(403).json({ error: "Acesso exclusivo para profissionais." });

      const identifier = input.identifier.trim();
      const isEmail = identifier.includes("@");
      const normalized = identifier.replace(/[^0-9a-z]/gi, "").toUpperCase();

      const identifierMatches = isEmail
        ? user.email.toLowerCase() === identifier.toLowerCase()
        : user.professional.document.replace(/[^0-9a-z]/gi, "").toUpperCase() === normalized;

      if (!identifierMatches)
        return void res.status(401).json({ error: "Dados de confirmaÃƒÂ§ÃƒÂ£o invÃƒÂ¡lidos." });

      if (!user.passwordHash)
        return void res.status(400).json({
          error: "Esta conta nÃƒÂ£o possui senha cadastrada. Defina uma senha antes de excluir a conta.",
        });

      if (user.lockedUntil && user.lockedUntil > new Date())
        return void res.status(423).json({ error: "Conta temporariamente bloqueada. Tente mais tarde." });

      const passwordMatches = await argon2.verify(user.passwordHash, input.password);
      if (!passwordMatches) {
        const updated = await db.user.update({
          where: { id: user.id },
          data: { failedLogins: { increment: 1 } },
        });

        if (updated.failedLogins >= 5) {
          await db.user.update({
            where: { id: user.id },
            data: {
              failedLogins: 0,
              lockedUntil: new Date(Date.now() + 15 * 60_000),
            },
          });
        }

        return void res.status(401).json({ error: "Dados de confirmaÃƒÂ§ÃƒÂ£o invÃƒÂ¡lidos." });
      }

      const storedPhotos = await db.professionalPhoto.findMany({
        where: { professionalId: session.userId },
        select: { pathname: true },
      });

      const pathnames = [
        user.professional.avatarPathname,
        ...storedPhotos.map((photo) => photo.pathname),
      ].filter((pathname): pathname is string => Boolean(pathname));

      await db.$transaction(async (tx) => {
        for (const pathname of new Set(pathnames)) {
          await tx.pendingBlobDeletion.upsert({
            where: { pathname },
            create: { pathname },
            update: {},
          });
        }

        await tx.user.delete({ where: { id: session.userId } });
      });
      res.clearCookie("sid", cookieOpts).json({ ok: true });
    }
  );
  const accountLocationSchema = z.object({
    latitude: z.number().min(-90).max(90),
    longitude: z.number().min(-180).max(180),
  });

  app.post("/me/location", async (req, res) => {
    const token: unknown = req.cookies.sid;
    const session = typeof token === "string"
      ? await db.session.findUnique({
          where: { tokenHash: hash(token) },
          include: { user: { select: { role: true } } },
        })
      : null;

    if (!session || session.expiresAt < new Date())
      return void res.status(401).json({ error: "NÃƒÂ£o autenticado" });

    const { latitude, longitude } = accountLocationSchema.parse(req.body);
    const locationUpdatedAt = new Date();

    if (session.user.role === "CLIENT") {
      await db.user.update({
        where: { id: session.userId },
        data: { latitude, longitude, locationUpdatedAt },
      });
    } else if (session.user.role === "PROFESSIONAL") {
      await db.professional.update({
        where: { userId: session.userId },
        data: { latitude, longitude, locationUpdatedAt },
      });
    } else {
      return void res.status(403).json({ error: "LocalizaÃƒÂ§ÃƒÂ£o indisponÃƒÂ­vel para esta conta" });
    }

    res.json({ ok: true, locationUpdatedAt });
  });

  app.get("/auth/me", async (req, res) => {
    const token: unknown = req.cookies.sid;
    const s = typeof token === "string"
      ? await db.session.findUnique({
          where: { tokenHash: hash(token) },
          include: { user: { select: { id: true, name: true, role: true } } },
        })
      : null;
    if (!s || s.expiresAt < new Date()) return void res.status(401).json({ error: "NÃƒÂ£o autenticado" });
    res.json(s.user);
  });

  app.post("/auth/logout", async (req, res) => {
    if (typeof req.cookies.sid === "string")
      await db.session.deleteMany({ where: { tokenHash: hash(req.cookies.sid) } });
    res.clearCookie("sid", cookieOpts).json({ ok: true });
  });

  // A URL secreta e uma barreira adicional; a autorizacao real depende da sessao CEO.
  function validCEOEntry(req: express.Request) {
    return Boolean(
      CEO_PANEL_KEY &&
      CEO_PANEL_KEY.length >= 32 &&
      req.get("x-ceo-panel-key") === CEO_PANEL_KEY
    );
  }



  async function touchCEOSession(req: express.Request) {
    const token: unknown = req.cookies.ceo_sid;
    if (typeof token !== "string") return false;

    const now = new Date();
    const tokenHash = hash(token);

    const updated = await db.cEOSession.updateMany({
      where: {
        tokenHash,
        expiresAt: { gt: now },
        lastUsedAt: { gt: new Date(now.getTime() - CEO_IDLE_MS) },
      },
      data: { lastUsedAt: now },
    });

    if (updated.count === 1) return true;

    await db.cEOSession.deleteMany({ where: { tokenHash } });
    return false;
  }

  app.post("/ceo/access/request", async (req, res) => {
    if (!validCEOEntry(req) || !CEO_EMAIL || !CEO_PANEL_PATH) {
      return void res.status(404).json({ error: "Recurso nao encontrado" });
    }

    const token = randomBytes(32).toString("base64url");
    const expiresAt = new Date(Date.now() + 10 * 60_000);

    await db.cEOAccessToken.deleteMany({
      where: { expiresAt: { lte: new Date() } },
    });

    await db.cEOAccessToken.create({
      data: { tokenHash: hash(token), expiresAt },
    });

    const link = `${webOrigin}/ceo/${CEO_PANEL_PATH}#token=${token}`;

    try {
      await sendMail(
        CEO_EMAIL,
        "Acesso seguro ao Painel CEO do Tafeito",
        link,
        "ceo"
      );
    } catch (error) {
      await db.cEOAccessToken.deleteMany({
        where: { tokenHash: hash(token) },
      });
      throw error;
    }

    await db.cEOAccessAudit.create({
      data: { event: "ACCESS_REQUESTED" },
    });

    res.json({
      ok: true,
      message: "Se a solicitacao for valida, o link sera enviado.",
    });
  });

  app.post("/ceo/access/consume", async (req, res) => {
    if (!validCEOEntry(req)) {
      return void res.status(404).json({ error: "Recurso nao encontrado" });
    }

    const parsed = tokenSchema.safeParse(req.body);
    if (!parsed.success) {
      return void res.status(400).json({ error: "Link invalido" });
    }

    const now = new Date();
    const tokenHash = hash(parsed.data.token);
    const challengeToken = randomBytes(32).toString("base64url");
    const challengeExpires = new Date(now.getTime() + 5 * 60_000);

    const accepted = await db.$transaction(async (tx) => {
      const consumed = await tx.cEOAccessToken.deleteMany({
        where: { tokenHash, expiresAt: { gt: now } },
      });

      if (consumed.count !== 1) return false;

      await tx.cEOAccessChallenge.deleteMany({});
      await tx.cEOAccessChallenge.create({
        data: {
          tokenHash: hash(challengeToken),
          expiresAt: challengeExpires,
        },
      });

      await tx.cEOAccessAudit.create({
        data: { event: "EMAIL_LINK_VERIFIED" },
      });

      return true;
    });

    if (!accepted) {
      return void res.status(401).json({
        error: "Link invalido, expirado ou ja utilizado",
      });
    }

    res.clearCookie("ceo_sid", cookieOpts);
    res.cookie("ceo_pre_auth", challengeToken, {
      ...cookieOpts,
      maxAge: 5 * 60_000,
    });

    res.json({ ok: true, stage: "credentials" });
  });

  app.post(
    "/ceo/login",
    rateLimit({
      windowMs: 15 * 60_000,
      limit: 5,
      standardHeaders: true,
      legacyHeaders: false,
    }),
    async (req, res) => {
      if (!validCEOEntry(req)) {
        return void res.status(404).json({ error: "Recurso nao encontrado" });
      }

      const parsed = z.object({
        username: z.string().trim().min(1).max(64),
        password: z.string().min(1).max(256),
      }).safeParse(req.body);

      if (!parsed.success) {
        return void res.status(400).json({ error: "Credenciais invalidas" });
      }

      const challenge: unknown = req.cookies.ceo_pre_auth;
      if (typeof challenge !== "string") {
        res.clearCookie("ceo_pre_auth", cookieOpts);
        return void res.status(401).json({ error: "Validacao por e-mail necessaria" });
      }

      const now = new Date();
      const challengeHash = hash(challenge);

      const activeChallenge = await db.cEOAccessChallenge.findFirst({
        where: {
          tokenHash: challengeHash,
          expiresAt: { gt: now },
        },
      });

      if (!activeChallenge) {
        await db.cEOAccessChallenge.deleteMany({
          where: { tokenHash: challengeHash },
        });
        res.clearCookie("ceo_pre_auth", cookieOpts);
        return void res.status(401).json({ error: "Etapa de acesso expirada" });
      }

      let passwordValid = false;

      if (
        CEO_USERNAME &&
        CEO_PASSWORD_HASH?.startsWith("$argon2id$") &&
        parsed.data.username === CEO_USERNAME
      ) {
        try {
          passwordValid = await argon2.verify(
            CEO_PASSWORD_HASH,
            parsed.data.password
          );
        } catch {
          passwordValid = false;
        }
      }

      if (!passwordValid) {
        return void res.status(401).json({ error: "Usuario ou senha invalidos" });
      }

      const sessionToken = randomBytes(32).toString("base64url");
      const sessionExpires = new Date(now.getTime() + CEO_SESSION_MS);

      const granted = await db.$transaction(async (tx) => {
        const consumed = await tx.cEOAccessChallenge.deleteMany({
          where: {
            tokenHash: challengeHash,
            expiresAt: { gt: now },
          },
        });

        if (consumed.count !== 1) return false;

        await tx.cEOSession.create({
          data: {
            tokenHash: hash(sessionToken),
            expiresAt: sessionExpires,
            lastUsedAt: now,
          },
        });

        await tx.cEOAccessAudit.create({
          data: { event: "ACCESS_GRANTED" },
        });

        return true;
      });

      if (!granted) {
        res.clearCookie("ceo_pre_auth", cookieOpts);
        return void res.status(401).json({ error: "Etapa de acesso expirada" });
      }

      res.clearCookie("ceo_pre_auth", cookieOpts);
      res.cookie("ceo_sid", sessionToken, {
        ...cookieOpts,
        maxAge: CEO_SESSION_MS,
      });

      res.json({ ok: true, authenticated: true });
    }
  );

  app.get("/ceo/me", async (req, res) => {
    if (!validCEOEntry(req)) {
      return void res.status(404).json({ error: "Recurso nao encontrado" });
    }

    if (!(await touchCEOSession(req))) {
      res.clearCookie("ceo_sid", cookieOpts);
      return void res.status(401).json({ error: "Sessao CEO expirada" });
    }

    res.setHeader("Cache-Control", "no-store");
    res.json({ authenticated: true, role: "CEO" });
  });

  app.post("/ceo/logout", async (req, res) => {
    if (!validCEOEntry(req)) {
      return void res.status(404).json({ error: "Recurso nao encontrado" });
    }

    const session: unknown = req.cookies.ceo_sid;
    const challenge: unknown = req.cookies.ceo_pre_auth;

    if (typeof session === "string") {
      await db.cEOSession.deleteMany({
        where: { tokenHash: hash(session) },
      });
    }

    if (typeof challenge === "string") {
      await db.cEOAccessChallenge.deleteMany({
        where: { tokenHash: hash(challenge) },
      });
    }

    await db.cEOAccessAudit.create({
      data: { event: "LOGOUT" },
    });

    res.clearCookie("ceo_sid", cookieOpts);
    res.clearCookie("ceo_pre_auth", cookieOpts);
    res.json({ ok: true });
  });

  app.get("/ceo/dashboard", async (req, res) => {
    if (!validCEOEntry(req)) {
      return void res.status(404).json({ error: "Recurso nao encontrado" });
    }

    if (!(await touchCEOSession(req))) {
      res.clearCookie("ceo_sid", cookieOpts);
      return void res.status(401).json({ error: "Sessao CEO expirada" });
    }

    const now = new Date();
    const firstMonth = new Date(now.getFullYear(), now.getMonth() - 11, 1);

    const [
      clients,
      professionals,
      plans,
      newUsers,
      professionalList,
      clientList,
      requestStatuses,
      requestsByMonth,
      interestStatuses,
      reviews,
      reviewAverage,
      audit,
      activeSessions,
      activeChallenges,
    ] = await Promise.all([
      db.user.count({ where: { role: "CLIENT" } }),
      db.professional.count(),
      db.professional.groupBy({
        by: ["selectedPlan"],
        _count: { _all: true },
        _sum: { selectedPlanPriceCents: true },
      }),
      db.user.findMany({
        where: {
          role: { in: ["CLIENT", "PROFESSIONAL"] },
          createdAt: { gte: firstMonth },
        },
        select: { role: true, createdAt: true },
      }),
      db.professional.findMany({
        orderBy: { user: { createdAt: "desc" } },
        take: 100,
        select: {
          userId: true,
          tradeName: true,
          category: true,
          selectedPlan: true,
          selectedPlanPriceCents: true,
          subscriptionStatus: true,
          subscriptionCancelledAt: true,
          publishedAt: true,
          city: true,
          state: true,
          user: {
            select: { name: true, email: true, createdAt: true },
          },
        },
      }),
      db.user.findMany({
        where: { role: "CLIENT" },
        orderBy: { createdAt: "desc" },
        take: 100,
        select: {
          id: true,
          name: true,
          email: true,
          createdAt: true,
          _count: {
            select: {
              serviceRequests: true,
              reviewsGiven: true,
            },
          },
        },
      }),
      db.serviceRequest.groupBy({
        by: ["status"],
        _count: { _all: true },
      }),
      db.serviceRequest.findMany({
        where: { createdAt: { gte: firstMonth } },
        select: { createdAt: true, status: true },
      }),
      db.serviceRequestInterest.groupBy({
        by: ["status"],
        _count: { _all: true },
      }),
      db.review.count(),
      db.review.aggregate({ _avg: { rating: true } }),
      db.cEOAccessAudit.findMany({
        orderBy: { createdAt: "desc" },
        take: 50,
        select: { event: true, createdAt: true },
      }),
      db.cEOSession.count({ where: { expiresAt: { gt: now } } }),
      db.cEOAccessChallenge.count({ where: { expiresAt: { gt: now } } }),
    ]);

    const months = Array.from({ length: 12 }, (_, index) => {
      const date = new Date(
        now.getFullYear(),
        now.getMonth() - 11 + index,
        1
      );

      const key = `${date.getFullYear()}-${String(
        date.getMonth() + 1
      ).padStart(2, "0")}`;

      return {
        key,
        label: new Intl.DateTimeFormat("pt-BR", {
          month: "short",
          year: "2-digit",
        }).format(date),
        clients: 0,
        professionals: 0,
        requests: 0,
      };
    });

    const monthMap = new Map(months.map((month) => [month.key, month]));

    for (const user of newUsers) {
      const key = `${user.createdAt.getFullYear()}-${String(
        user.createdAt.getMonth() + 1
      ).padStart(2, "0")}`;

      const month = monthMap.get(key);
      if (!month) continue;

      if (user.role === "CLIENT") month.clients += 1;
      if (user.role === "PROFESSIONAL") month.professionals += 1;
    }

    for (const request of requestsByMonth) {
      const key = `${request.createdAt.getFullYear()}-${String(
        request.createdAt.getMonth() + 1
      ).padStart(2, "0")}`;

      const month = monthMap.get(key);
      if (month) month.requests += 1;
    }

    const totalEstimatedMonthlyCents = plans.reduce(
      (sum, plan) => sum + (plan._sum.selectedPlanPriceCents ?? 0),
      0
    );

    res.setHeader("Cache-Control", "no-store");
    res.json({
      totals: { clients, professionals },
      plans: plans.map((item) => ({
        name: item.selectedPlan,
        count: item._count._all,
        estimatedMonthlyCents: item._sum.selectedPlanPriceCents ?? 0,
      })),
      registrations: months,
      professionalsList: professionalList.map((item) => ({
        id: item.userId,
        name: item.user.name,
        email: item.user.email,
        tradeName: item.tradeName,
        category: item.category,
        plan: item.selectedPlan,
        priceCents: item.selectedPlanPriceCents,
        subscriptionStatus: item.subscriptionStatus,
        subscriptionCancelledAt: item.subscriptionCancelledAt,
        published: item.publishedAt !== null,
        createdAt: item.user.createdAt,
        city: item.city,
        state: item.state,
      })),
      clientsList: clientList.map((item) => ({
        id: item.id,
        name: item.name,
        email: item.email,
        createdAt: item.createdAt,
        serviceRequests: item._count.serviceRequests,
        reviews: item._count.reviewsGiven,
      })),
      operations: {
        requests: requestStatuses.map((item) => ({
          status: item.status,
          count: item._count._all,
        })),
        interests: interestStatuses.map((item) => ({
          status: item.status,
          count: item._count._all,
        })),
        requestsByMonth: months.map((item) => ({
          key: item.key,
          label: item.label,
          count: item.requests,
        })),
        reviews,
        averageRating: reviewAverage._avg.rating ?? 0,
      },
      finance: {
        estimatedMonthlyCents: totalEstimatedMonthlyCents,
        plans: plans.map((item) => ({
          name: item.selectedPlan,
          professionals: item._count._all,
          estimatedMonthlyCents: item._sum.selectedPlanPriceCents ?? 0,
        })),
      },
      security: {
        activeSessions,
        pendingChallenges: activeChallenges,
        audit: audit.map((item) => ({
          event: item.event,
          createdAt: item.createdAt,
        })),
      },
      generatedAt: now.toISOString(),
    });
  });

  app.patch("/ceo/professionals/:id/plan", async (req, res) => {
    if (!validCEOEntry(req)) {
      return void res.status(404).json({ error: "Recurso nao encontrado" });
    }

    if (!(await touchCEOSession(req))) {
      res.clearCookie("ceo_sid", cookieOpts);
      return void res.status(401).json({ error: "Sessao CEO expirada" });
    }

    const input = z.object({
      plan: z.enum(["ESSENCIAL", "PROFISSIONAL", "PREMIUM"]),
    }).safeParse(req.body);

    if (!input.success) {
      return void res.status(400).json({ error: "Plano inválido." });
    }

    const prices = {
      ESSENCIAL: 4990,
      PROFISSIONAL: 7990,
      PREMIUM: 11990,
    } as const;

    const professional = await db.professional.findUnique({
      where: { userId: req.params.id },
      select: { userId: true },
    });

    if (!professional) {
      return void res.status(404).json({ error: "Profissional não encontrado." });
    }

    await db.professional.update({
      where: { userId: professional.userId },
      data: {
        selectedPlan: input.data.plan,
        selectedPlanPriceCents: prices[input.data.plan],
      },
    });

    res.setHeader("Cache-Control", "no-store");
    res.json({ ok: true, plan: input.data.plan });
  });

  app.post("/ceo/professionals/:id/cancel-subscription", async (req, res) => {
    if (!validCEOEntry(req)) {
      return void res.status(404).json({ error: "Recurso nao encontrado" });
    }

    if (!(await touchCEOSession(req))) {
      res.clearCookie("ceo_sid", cookieOpts);
      return void res.status(401).json({ error: "Sessao CEO expirada" });
    }

    const professional = await db.professional.findUnique({
      where: { userId: req.params.id },
      select: {
        userId: true,
        subscriptionStatus: true,
        subscriptionCancelledAt: true,
      },
    });

    if (!professional) {
      return void res.status(404).json({ error: "Profissional não encontrado." });
    }

    if (professional.subscriptionStatus !== "CANCELLED") {
      await db.professional.update({
        where: { userId: professional.userId },
        data: {
          subscriptionStatus: "CANCELLED",
          subscriptionCancelledAt: new Date(),
        },
      });
    }

    res.setHeader("Cache-Control", "no-store");
    res.json({
      ok: true,
      subscriptionStatus: "CANCELLED",
      billingProvider: "NOT_CONFIGURED",
    });
  });

  app.delete("/ceo/professionals/:id", async (req, res) => {
    if (!validCEOEntry(req)) {
      return void res.status(404).json({ error: "Recurso nao encontrado" });
    }

    if (!(await touchCEOSession(req))) {
      res.clearCookie("ceo_sid", cookieOpts);
      return void res.status(401).json({ error: "Sessao CEO expirada" });
    }

    const user = await db.user.findUnique({
      where: { id: req.params.id },
      include: {
        professional: {
          select: {
            userId: true,
            avatarPathname: true,
          },
        },
      },
    });

    if (!user || user.role !== "PROFESSIONAL" || !user.professional) {
      return void res.status(404).json({ error: "Profissional não encontrado." });
    }

    const storedPhotos = await db.professionalPhoto.findMany({
      where: { professionalId: user.id },
      select: { pathname: true },
    });

    const pathnames = [
      user.professional.avatarPathname,
      ...storedPhotos.map((photo) => photo.pathname),
    ].filter((pathname): pathname is string => Boolean(pathname));

    await db.$transaction(async (tx) => {
      for (const pathname of new Set(pathnames)) {
        await tx.pendingBlobDeletion.upsert({
          where: { pathname },
          create: { pathname },
          update: {},
        });
      }

      await tx.user.delete({ where: { id: user.id } });
    });

    res.setHeader("Cache-Control", "no-store");
    res.json({ ok: true });
  });

  const onError: ErrorRequestHandler = (err, _req, res, _next) => {
    if (err instanceof ZodError) return void res.status(400).json({ error: "Dados invÃƒÂ¡lidos", fields: err.flatten().fieldErrors });
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002")
      return void res.status(409).json({ error: "NÃƒÂ£o foi possÃƒÂ­vel concluir o cadastro com esses dados" });
    if (err?.status && err.status < 500) return void res.status(err.status).json({ error: "RequisiÃƒÂ§ÃƒÂ£o invÃƒÂ¡lida" });
    console.error(err);
    res.status(500).json({ error: "Erro interno" });
  };
  app.use(onError);
  return app;
}



