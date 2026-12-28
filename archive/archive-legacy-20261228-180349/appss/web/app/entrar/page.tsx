"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Form } from "@/components/form";
import { api, ApiError } from "@/lib/api";

export default function Entrar() {
  const router = useRouter();
  const [unverified, setUnverified] = useState("");
  const [notice, setNotice] = useState("");

  return (
    <Form
      title="Entrar"
      action="Entrar"
      fields={[
        { name: "email", label: "E-mail", type: "email", autoComplete: "email" },
        { name: "password", label: "Senha", type: "password", autoComplete: "current-password" },
      ]}
      onSubmit={async (v) => {
        try {
          await api("/auth/professional/login", v);
          router.push("/painel");
        } catch (e) {
          if (e instanceof ApiError && e.status === 403) setUnverified(v.email ?? "");
          throw e;
        }
      }}
    >
      {unverified && (
        <button
          className="link text-left"
          onClick={() =>
            api("/auth/email/resend", { email: unverified })
              .then(() => setNotice("Enviamos um novo link de confirmação."))
              .catch((e: Error) => setNotice(e.message))
          }
        >
          Reenviar e-mail de confirmação
        </button>
      )}
      {notice && <p role="status">{notice}</p>}
      <Link href="/esqueci-senha" className="link">Esqueci minha senha</Link>
      <Link href="/cadastro" className="link">Criar conta</Link>
    </Form>
  );
}
