"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api, ApiError } from "@/lib/api";

export default function Painel() {
  const router = useRouter(); const [user, setUser] = useState<{ name: string; role: string } | null>(null); const [error, setError] = useState(""); const [busy, setBusy] = useState(false);
  useEffect(() => { api<{ name: string; role: string }>("/auth/me").then(setUser).catch((error: ApiError) => error.status === 401 ? router.replace("/entrar") : setError(error.message)); }, [router]);
  async function logout() { setBusy(true); try { await api("/auth/logout", undefined, "POST"); router.replace("/entrar"); } catch (error) { setError(error instanceof Error ? error.message : "Não foi possível sair."); setBusy(false); } }
  if (error) return <div className="dashboard-card" role="alert"><h2>Não foi possível carregar seu painel</h2><p>{error}</p></div>;
  if (!user) return <div className="dashboard-card"><p className="muted">Carregando seu painel…</p></div>;
  return <section><div className="dashboard-head"><div><span className="eyebrow">Painel profissional</span><h1>Olá, {user.name.split(" ")[0]}.</h1><p>Organize sua presença e prepare seu perfil para receber novos clientes.</p></div><button className="btn-secondary" onClick={() => void logout()} disabled={busy}>{busy ? "Saindo…" : "Sair"}</button></div><div className="dashboard-grid"><div className="stat-card"><span>Status da conta</span><strong>Ativa</strong></div><div className="stat-card"><span>Tipo de perfil</span><strong>{user.role === "PROFESSIONAL" ? "Profissional" : "Cliente"}</strong></div><div className="stat-card"><span>Próximo passo</span><strong>Completar perfil</strong></div></div><div className="dashboard-card"><h2>Prepare seu perfil</h2><p>Em breve você poderá publicar especialidades, região de atendimento, horários e formas de contato em um único espaço.</p><ul className="checklist"><li>Confirmar seu e-mail</li><li>Adicionar descrição profissional</li><li>Escolher categorias e especialidades</li><li>Definir cidade e região de atendimento</li></ul></div></section>;
}
