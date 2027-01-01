import { z } from "zod";

function checkDigit(digits: string, weights: number[]) {
  const r = weights.reduce((s, w, i) => s + Number(digits[i]) * w, 0) % 11;
  return r < 2 ? 0 : 11 - r;
}
export function isValidDocument(value: string) {
  const d = value;
  if (!/^(\d{11}|[0-9A-Z]{12}\d{2})$/.test(d) || /^(.)\1+$/.test(d)) return false;
  if (d.length === 11) {
    const w = [11, 10, 9, 8, 7, 6, 5, 4, 3, 2];
    return checkDigit(d, w.slice(1)) === Number(d[9]) && checkDigit(d, w) === Number(d[10]);
  }
  // CNPJ numérico ou alfanumérico: valor do caractere = ASCII - 48
  const v = [...d].map((c) => c.charCodeAt(0) - 48);
  const dv = (w: number[]) => {
    const r = w.reduce((s, x, i) => s + v[i]! * x, 0) % 11;
    return r < 2 ? 0 : 11 - r;
  };
  const w = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  return dv(w.slice(1)) === v[12] && dv(w) === v[13];
}

const email = z.string().trim().toLowerCase().email().max(254);
export const registerSchema = z.object({
  name: z.string().trim().min(3).max(120),
  tradeName: z.string().trim().min(2).max(120),
  email,
  phone: z.string().transform((s) => s.replace(/\D/g, "")).pipe(z.string().min(10).max(11)),
  document: z.string().transform((s) => s.replace(/[^0-9a-z]/gi, "").toUpperCase())
    .refine(isValidDocument, "CPF/CNPJ inválido"),
  password: z.string().min(6).max(128),
  plan: z.enum(["ESSENCIAL", "PROFISSIONAL", "PREMIUM"]).default("ESSENCIAL"),
}).strict();
export const loginSchema = z.object({ identifier: z.string().trim().min(1).max(254), password: z.string().min(1).max(128) });
export const googleSchema = z.object({ credential: z.string().min(1).max(4096) });
export const emailSchema = z.object({ email });
export const tokenSchema = z.object({ token: z.string().min(20).max(100) });
export const resetSchema = tokenSchema.extend({ password: z.string().min(6).max(128) });
