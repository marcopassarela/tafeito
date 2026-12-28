"use client";

import { useState } from "react";

export type Field = { name: string; label: string; type?: string; autoComplete?: string; minLength?: number; placeholder?: string; hint?: string };

type Props = { title: string; description?: string; fields?: Field[]; action: string; onSubmit: (values: Record<string, string>) => Promise<string | void>; children?: React.ReactNode };

export function Form({ title, description, fields = [], action, onSubmit, children }: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true); setError(""); setDone("");
    try {
      const values = Object.fromEntries(new FormData(event.currentTarget)) as Record<string, string>;
      setDone((await onSubmit(values)) ?? "");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível concluir. Tente novamente.");
    } finally { setBusy(false); }
  }

  return <div className="auth-page"><aside className="auth-aside"><span className="eyebrow">Tafeito</span><h2>Uma rede feita para bons serviços.</h2><p>Tenha um espaço profissional para apresentar seu trabalho e construir relações melhores com seus clientes.</p><ul className="auth-list"><li>Cadastro seguro e verificação de e-mail</li><li>Contato direto com quem procura seu serviço</li><li>Sem comissão sobre o serviço realizado</li></ul></aside><section className="auth-card"><h1>{title}</h1>{description && <p className="form-intro">{description}</p>}{done ? <div className="form-success" role="status">{done}</div> : <form onSubmit={submit} className="form-stack">{fields.map(({ label, hint, ...field }) => <label key={field.name} className="field-label">{label}<input {...field} type={field.type ?? "text"} required className="input" />{hint && <small className="muted">{hint}</small>}</label>)}{error && <p role="alert" className="form-error">{error}</p>}<div className="form-actions"><button className="btn-primary" disabled={busy}>{busy ? "Processando…" : action} {!busy && <span aria-hidden="true">→</span>}</button></div></form>}<div className="form-footer">{children}</div></section></div>;
}
