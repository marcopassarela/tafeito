"use client";

import { useState } from "react";

export type Field = {
  name: string;
  label: string;
  type?: string;
  autoComplete?: string;
  minLength?: number;
  placeholder?: string;
  hint?: string;
  options?: { value: string; label: string }[];
};

type Props = {
  title: string;
  description?: string;
  fields?: Field[];
  action: string;
  onSubmit: (values: Record<string, string>) => Promise<string | void>;
  children?: React.ReactNode;
  initialValues?: Record<string, string>;
};

function formatField(name: string, value: string) {
  if (name === "phone") {
    const d = value.replace(/\D/g, "").slice(0, 11);
    if (d.length <= 2) return d ? `(${d}` : "";
    if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
    if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
    return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
  }

  if (name === "document") {
    const d = value.replace(/[^0-9a-z]/gi, "").toUpperCase().slice(0, 14);

    if (/^\d*$/.test(d) && d.length <= 11) {
      if (d.length <= 3) return d;
      if (d.length <= 6) return `${d.slice(0, 3)}.${d.slice(3)}`;
      if (d.length <= 9) return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6)}`;
      return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`;
    }

    if (d.length <= 2) return d;
    if (d.length <= 5) return `${d.slice(0, 2)}.${d.slice(2)}`;
    if (d.length <= 8) return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5)}`;
    if (d.length <= 12) return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8)}`;
    return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-${d.slice(12)}`;
  }

  return value;
}

export function Form({
  title,
  description,
  fields = [],
  action,
  onSubmit,
  children,
  initialValues = {},
}: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  const [values, setValues] = useState<Record<string, string>>(initialValues);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setDone("");

    try {
      const formValues = Object.fromEntries(
        new FormData(event.currentTarget)
      ) as Record<string, string>;

      setDone((await onSubmit(formValues)) ?? "");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível concluir. Tente novamente.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-page">
      <aside className="auth-aside">
        <span className="eyebrow">Tafeito</span>
        <h2>Uma rede feita para bons serviços.</h2>
        <p>Tenha um espaço profissional para apresentar seu trabalho e construir relações melhores com seus clientes.</p>
        <ul className="auth-list">
          <li>Cadastro seguro e verificação de e-mail</li>
          <li>Contato direto com quem procura seu serviço</li>
          <li>Sem comissão sobre o serviço realizado</li>
        </ul>
      </aside>

      <section className="auth-card">
        <h1>{title}</h1>
        {description && <p className="form-intro">{description}</p>}

        {done ? (
          <div className="form-success" role="status">{done}</div>
        ) : (
          <form onSubmit={submit} className="form-stack">
            {fields.map(({ label, hint, options, ...field }) => (
              <label key={field.name} className="field-label">
                {label}
                {field.type === "select" ? (
                  <select
                    name={field.name}
                    value={values[field.name] ?? ""}
                    onChange={(event) =>
                      setValues((current) => ({
                        ...current,
                        [field.name]: event.target.value,
                      }))
                    }
                    required
                    className="input"
                  >
                    <option value="">Selecione uma opção</option>
                    {(options ?? []).map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    {...field}
                    type={field.type ?? "text"}
                    value={values[field.name] ?? ""}
                    onChange={(event) =>
                      setValues((current) => ({
                        ...current,
                        [field.name]: formatField(field.name, event.target.value),
                      }))
                    }
                    maxLength={
                      field.name === "document" ? 18 :
                      field.name === "phone" ? 15 : undefined
                    }
                    minLength={field.name === "password" ? 6 : field.minLength}
                    inputMode={field.name === "phone" ? "tel" : undefined}
                    required
                    className="input"
                  />
                )}
                {hint && <small className="muted">{hint}</small>}
              </label>
            ))}

            {error && <p role="alert" className="form-error">{error}</p>}

            <div className="form-actions">
              <button className="btn-primary" disabled={busy}>
                {busy ? "Processando…" : action}
                {!busy && <span aria-hidden="true"> →</span>}
              </button>
            </div>
          </form>
        )}

        <div className="form-footer">{children}</div>
      </section>
    </div>
  );
}