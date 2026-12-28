"use client";
import Link from "next/link";
import { Form } from "@/components/forms/form";
import { api } from "@/lib/api";

export default function Redefinir() {
  return (
    <Form
      title="Nova senha"
      action="Salvar nova senha"
      fields={[{ name: "password", label: "Nova senha (mínimo de 10 caracteres)", type: "password", autoComplete: "new-password", minLength: 10 }]}
      onSubmit={async (v) => {
        const token = new URLSearchParams(location.hash.slice(1)).get("token") ?? "";
        await api("/auth/password/reset", { token, password: v.password });
        return "Senha salva. Entre com a nova senha.";
      }}
    >
      <Link href="/entrar" className="link">Ir para entrar</Link>
    </Form>
  );
}
