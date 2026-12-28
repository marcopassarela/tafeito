import { readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const API = "http://localhost:4000";
const ORIGIN = "http://localhost:3000";
let cookie = "";

function cpf() {
  const d = Array.from({ length: 9 }, () => Math.floor(Math.random() * 10));
  for (let n = 0; n < 2; n++) {
    const soma = d.reduce((s, x, i) => s + x * (d.length + 1 - i), 0);
    const r = soma % 11;
    d.push(r < 2 ? 0 : 11 - r);
  }
  return d.join("");
}

async function chamar(nome, esperado, metodo, rota, corpo) {
  const res = await fetch(API + rota, {
    method: metodo,
    headers: { "Content-Type": "application/json", Origin: ORIGIN, Cookie: cookie },
    body: corpo ? JSON.stringify(corpo) : undefined,
  });
  const novo = res.headers.get("set-cookie");
  if (novo) cookie = novo.split(";")[0];
  const texto = await res.text();
  console.log(res.status === esperado ? "OK   " : "FALHA", nome, res.status, texto);
}

const email = `teste${Date.now()}@exemplo.com`;
const password = "senha-de-teste-123";
const cadastro = {
  name: "Maria Teste",
  tradeName: "Maria Elétrica",
  email,
  phone: "48999999999",
  document: cpf(),
  password,
};

async function pedirToken(tipo) {
  const arquivo = join(tmpdir(), "tafeito-ultimo-link.json");
  for (let i = 0; i < 50; i++) {
    try {
      const { to, link } = JSON.parse(await readFile(arquivo, "utf8"));
      if (to === email && link.includes(tipo)) return link.split("#token=")[1];
    } catch {
      // arquivo ainda não existe ou está sendo escrito
    }
    await new Promise((ok) => setTimeout(ok, 100));
  }
  throw new Error(`O link de ${tipo} não apareceu. A API está com o mail.ts novo e sem RESEND_API_KEY?`);
}

try {
  const base = "/auth/professional";
  await chamar("cadastro", 201, "POST", `${base}/register`, cadastro);
  await chamar("cadastro repetido", 409, "POST", `${base}/register`, cadastro);
  await chamar("login sem confirmar", 403, "POST", `${base}/login`, { email, password });

  const token = await pedirToken("verificar-email");
  await chamar("confirmar e-mail", 200, "POST", "/auth/email/verify", { token });
  await chamar("link reutilizado", 400, "POST", "/auth/email/verify", { token });
  await chamar("login", 200, "POST", `${base}/login`, { email, password });
  await chamar("quem sou eu", 200, "GET", "/auth/me");

  await chamar("esqueci a senha", 200, "POST", "/auth/password/forgot", { email });
  const reset = await pedirToken("redefinir-senha");
  const nova = "outra-senha-456";
  await chamar("trocar senha", 200, "POST", "/auth/password/reset", { token: reset, password: nova });
  await chamar("sessão antiga encerrada", 401, "GET", "/auth/me");
  await chamar("senha antiga", 401, "POST", `${base}/login`, { email, password });
  await chamar("senha nova", 200, "POST", `${base}/login`, { email, password: nova });
  await chamar("logout", 200, "POST", "/auth/logout");
} catch (erro) {
  console.error("O teste parou:", erro.cause?.code ?? erro.message);
}
