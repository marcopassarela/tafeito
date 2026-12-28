"use client";
import Link from "next/link";
import { Form } from "@/components/forms/form";
import { api } from "@/lib/api";

export default function Verificar() {
  return (
    <Form
      title="Confirmar e-mail"
      action="Confirmar meu e-mail"
      onSubmit={async () => {
        const token = new URLSearchParams(location.hash.slice(1)).get("token") ?? "";
        await api("/auth/email/verify", { token });
        return "E-mail confirmado. Você já pode entrar.";
      }}
    >
      <Link href="/entrar" className="link">Ir para entrar</Link>
    </Form>
  );
}
