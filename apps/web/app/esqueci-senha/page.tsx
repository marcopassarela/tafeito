"use client";
import Link from "next/link";
import { Form } from "@/components/forms/form";
import { api } from "@/lib/api";

export default function Esqueci() {
  return (
    <Form
      title="Recuperar senha"
      action="Enviar link"
      fields={[{ name: "email", label: "E-mail", type: "email", autoComplete: "email" }]}
      onSubmit={async (v) => {
        await api("/auth/password/forgot", v);
        return "Se houver uma conta com esse e-mail, o link chegará em instantes. Ele vale por 30 minutos.";
      }}
    >
      <Link href="/entrar" className="link">Voltar para entrar</Link>
    </Form>
  );
}
