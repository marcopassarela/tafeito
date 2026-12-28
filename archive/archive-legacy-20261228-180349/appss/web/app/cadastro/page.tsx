"use client";
import Link from "next/link";
import { Form } from "@/components/form";
import { api } from "@/lib/api";

export default function Cadastro() {
  return (
    <Form
      title="Cadastro profissional"
      action="Criar conta"
      fields={[
        { name: "name", label: "Nome completo ou razão social", autoComplete: "name" },
        { name: "tradeName", label: "Nome comercial" },
        { name: "document", label: "CPF ou CNPJ" },
        { name: "phone", label: "Telefone com DDD", type: "tel", autoComplete: "tel" },
        { name: "email", label: "E-mail", type: "email", autoComplete: "email" },
        { name: "password", label: "Senha (mínimo de 10 caracteres)", type: "password", autoComplete: "new-password", minLength: 10 },
      ]}
      onSubmit={async (v) => {
        await api("/auth/professional/register", v);
        return "Conta criada. Abra o link que enviamos ao seu e-mail para confirmar.";
      }}
    >
      <Link href="/entrar" className="link">Já tenho conta</Link>
    </Form>
  );
}
