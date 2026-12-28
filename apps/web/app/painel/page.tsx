"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api, ApiError } from "@/lib/api";

export default function Painel() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    api<{ name: string }>("/auth/me")
      .then((u) => setName(u.name))
      .catch((e: ApiError) => (e.status === 401 ? router.replace("/entrar") : setError(e.message)));
  }, [router]);

  if (error) return <p role="alert">{error}</p>;
  if (!name) return <p className="muted">Carregando…</p>;
  return (
    <section className="py-6">
      <h1 className="text-3xl font-extrabold">Olá, {name}</h1>
      <p className="muted mt-3 max-w-md">Sua conta está ativa. O perfil profissional é a próxima etapa do Tafeito.</p>
      <button
        className="btn mt-8"
        onClick={() =>
          api("/auth/logout", undefined, "POST")
            .then(() => router.replace("/entrar"))
            .catch((e: Error) => setError(e.message))
        }
      >
        Sair
      </button>
    </section>
  );
}
