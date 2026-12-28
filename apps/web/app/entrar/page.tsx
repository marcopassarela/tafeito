"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Form } from "@/components/forms/form";
import { api, ApiError } from "@/lib/api";

export default function Entrar() {
  const router = useRouter(); const [unverified, setUnverified] = useState(""); const [notice, setNotice] = useState("");
  return <Form title="Bem-vindo de volta" description="Entre para acompanhar seu perfil e continuar de onde parou." action="Entrar" fields={[{ name: "email", label: "E-mail", type: "email", autoComplete: "email", placeholder: "voce@exemplo.com" }, { name: "password", label: "Senha", type: "password", autoComplete: "current-password", placeholder: "Digite sua senha" }]} onSubmit={async (values) => { try { await api("/auth/professional/login", values); router.push("/painel"); } catch (error) { if (error instanceof ApiError && error.status === 403) setUnverified(values.email ?? ""); throw error; } }}>
    {unverified && <button type="button" className="text-link" onClick={() => api("/auth/email/resend", { email: unverified }).then(() => setNotice("Enviamos um novo link de confirmação.")).catch((error: Error) => setNotice(error.message))}>Reenviar e-mail de confirmação</button>}
    {notice && <span className="muted" role="status">{notice}</span>}
    <Link href="/esqueci-senha" className="text-link">Esqueci minha senha</Link><Link href="/cadastro" className="text-link">Ainda não tenho conta</Link>
  </Form>;
}
