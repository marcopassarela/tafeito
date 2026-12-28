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

try {
  await chamar("cadastro", 201, "POST", "/auth/professional/register", cadastro);
  await chamar("cadastro repetido", 409, "POST", "/auth/professional/register", cadastro);
  await chamar("senha errada", 401, "POST", "/auth/professional/login", { email, password: "errada" });
  await chamar("login", 200, "POST", "/auth/professional/login", { email, password });
  await chamar("quem sou eu", 200, "GET", "/auth/me");
  await chamar("logout", 200, "POST", "/auth/logout");
  await chamar("depois do logout", 401, "GET", "/auth/me");
} catch (erro) {
  console.error("Não consegui falar com a API. O 'npm run dev' está rodando?", erro.cause?.code ?? erro.message);
}