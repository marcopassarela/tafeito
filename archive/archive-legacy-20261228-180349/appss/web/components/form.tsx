"use client";
import { useState } from "react";

export type Field = { name: string; label: string; type?: string; autoComplete?: string; minLength?: number };

type Props = {
  title: string;
  fields?: Field[];
  action: string;
  onSubmit: (values: Record<string, string>) => Promise<string | void>;
  children?: React.ReactNode;
};

export function Form({ title, fields = [], action, onSubmit, children }: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const values = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
      setDone((await onSubmit(values)) ?? "");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Algo deu errado");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="mx-auto max-w-md py-6">
      <h1 className="text-3xl font-extrabold mb-6">{title}</h1>
      {done ? (
        <p role="status" className="mb-6">{done}</p>
      ) : (
        <form onSubmit={submit} method="post" className="space-y-4">
          {fields.map(({ label, ...f }) => (
            <label key={f.name} className="block font-semibold">
              {label}
              <input {...f} type={f.type ?? "text"} required className="input mt-1 font-normal" />
            </label>
          ))}
          {error && <p role="alert" className="font-semibold text-red-600">{error}</p>}
          <button className="btn w-full" disabled={busy}>{busy ? "Aguarde…" : action}</button>
        </form>
      )}
      <div className="mt-6 flex flex-col gap-3">{children}</div>
    </section>
  );
}
