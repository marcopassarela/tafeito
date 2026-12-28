"use client";
import Link from "next/link";
import { Form } from "@/components/forms/form";
import { api } from "@/lib/api";

export default function Cadastro() {
  return <Form title="Crie seu perfil profissional" description="Comece apresentando o essencial. Depois da confirmação do e-mail, você poderá completar seu perfil." action="Criar minha conta" fields={[{ name: "name", label: "Nome completo ou razão social", autoComplete: "name", placeholder: "Como devemos chamar você?" }, { name: "tradeName", label: "Nome comercial", placeholder: "Ex.: Elétrica Silva" }, { name: "document", label: "CPF ou CNPJ", placeholder: "Somente números ou formato tradicional" }, { name: "phone", label: "Telefone com DDD", type: "tel", autoComplete: "tel", placeholder: "(00) 00000-0000" }, { name: "email", label: "E-mail profissional", type: "email", autoComplete: "email", placeholder: "voce@empresa.com" }, { name: "password", label: "Senha", type: "password", autoComplete: "new-password", minLength: 10, placeholder: "Mínimo de 10 caracteres", hint: "Use uma combinação única de letras, números e símbolos." }]} onSubmit={async (values) => { await api("/auth/professional/register", values); return "Conta criada. Abra o link enviado ao seu e-mail para confirmar seu cadastro."; }}><Link href="/entrar" className="text-link">Já tenho uma conta</Link></Form>;
}
