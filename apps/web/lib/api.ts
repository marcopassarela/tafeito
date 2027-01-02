export class ApiError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}

export async function api<T = { ok: true }>(path: string, body?: unknown, method = body ? "POST" : "GET"): Promise<T> {
  const res = await fetch(`/api${path}`, {
    credentials: "include",
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  }).catch(() => null);
  if (!res) throw new ApiError("Sem conexão. Tente de novo.", 0);
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const fields = data?.fields ? ` (${Object.keys(data.fields).map((f) => names[f] ?? f).join(", ")})` : "";
    throw new ApiError((data?.error ?? "Não foi possível falar com o servidor") + fields, res.status);
  }
  return data as T;
}


export async function apiUpload<T = { ok: true }>(
  path: string,
  body: Blob,
  method = "POST",
): Promise<T> {
  const res = await fetch(`/api${path}`, {
    credentials: "include",
    method,
    headers: { "Content-Type": "image/webp" },
    body,
  }).catch(() => null);

  if (!res) throw new ApiError("Sem conexão. Tente de novo.", 0);

  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new ApiError(data?.error ?? "Não foi possível enviar a imagem.", res.status);
  }

  return data as T;
}
const names: Record<string, string> = {
  name: "nome", tradeName: "nome comercial", email: "e-mail", phone: "telefone", document: "CPF/CNPJ", password: "senha",
};
