"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { api, ApiError } from "@/lib/api";

declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize: (options: {
            client_id: string;
            callback: (response: { credential: string }) => void;
          }) => void;
          renderButton: (element: HTMLElement, options: Record<string, unknown>) => void;
          prompt: () => void;
        };
      };
    };
  }
}

type LoginMode = "professional" | "client";

function formatIdentifier(value: string) {
  if (/[a-z@]/i.test(value)) return value;

  const digits = value.replace(/\D/g, "").slice(0, 14);

  if (digits.length <= 11) {
    return digits
      .replace(/^(\d{3})(\d)/, "$1.$2")
      .replace(/^(\d{3})\.(\d{3})(\d)/, "$1.$2.$3")
      .replace(/^(\d{3})\.(\d{3})\.(\d{3})(\d{1,2})$/, "$1.$2.$3-$4");
  }

  return digits
    .replace(/^(\d{2})(\d)/, "$1.$2")
    .replace(/^(\d{2})\.(\d{3})(\d)/, "$1.$2.$3")
    .replace(/^(\d{2})\.(\d{3})\.(\d{3})(\d)/, "$1.$2.$3/$4")
    .replace(/(\d{4})(\d)/, "$1-$2");
}
function getSafeNextPath(fallback: string) {
  const value = new URLSearchParams(window.location.search).get("next");

  return value &&
    value.startsWith("/") &&
    !value.startsWith("//") &&
    !value.includes("\\")
    ? value
    : fallback;
}

export default function Entrar() {
  const router = useRouter();
  const googleButton = useRef<HTMLDivElement>(null);
  const googleInitialized = useRef(false);
  const [googleReady, setGoogleReady] = useState(false);

  const [mode, setMode] = useState<LoginMode>("professional");
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [unverified, setUnverified] = useState("");
  const [notice, setNotice] = useState("");
  useEffect(() => {
    const next = new URLSearchParams(window.location.search).get("next") ?? "";

    if (next.startsWith("/profissionais?professional=")) {
      setMode("client");
    }
  }, []);

  useEffect(() => {
    const clientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;

    if (!clientId) {
      setError("Configuração do Google não encontrada. Reinicie o frontend.");
      return;
    }

    let active = true;

    const initialize = () => {
      if (!active || !window.google || googleInitialized.current) return;

      window.google.accounts.id.initialize({
        client_id: clientId,
        callback: async (response) => {
          setBusy(true);
          setError("");

          try {
            await api("/auth/client/google", {
              credential: response.credential,
            });

            router.replace(getSafeNextPath("/"));
            router.refresh();
          } catch (err) {
            setError(err instanceof Error ? err.message : "Não foi possível entrar com Google.");
          } finally {
            setBusy(false);
          }
        },
      });

      googleInitialized.current = true;
      setGoogleReady(true);
    };

    const handleError = () => {
      if (active) setError("Não foi possível carregar o acesso Google.");
    };

    if (window.google) {
      initialize();
    } else {
      let script = document.getElementById("google-identity") as HTMLScriptElement | null;

      if (!script) {
        script = document.createElement("script");
        script.id = "google-identity";
        script.src = "https://accounts.google.com/gsi/client";
        script.async = true;
        script.defer = true;
      }

      script.addEventListener("load", initialize);
      script.addEventListener("error", handleError);

      if (!script.parentNode) {
        document.head.appendChild(script);
      }
    }

    return () => {
      active = false;
    };
  }, [router]);

  useEffect(() => {
    if (mode !== "client" || !googleReady || !window.google || !googleButton.current) return;

    googleButton.current.innerHTML = "";

    window.google.accounts.id.renderButton(googleButton.current, {
      type: "standard",
      theme: "outline",
      size: "large",
      text: "continue_with",
      shape: "rectangular",
      width: 320,
      locale: "pt-BR",
    });
  }, [mode, googleReady]);

  async function submitProfessional(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    setUnverified("");

    try {
      await api("/auth/professional/login", { identifier, password });
      router.replace(getSafeNextPath("/painel/perfil"));
      router.refresh();
    } catch (err) {
      if (err instanceof ApiError && err.status === 403 && identifier.includes("@")) {
        setUnverified(identifier);
      }

      setError(err instanceof Error ? err.message : "Não foi possível entrar.");
    } finally {
      setBusy(false);
    }
  }

  async function resendVerification() {
    setNotice("");

    try {
      await api("/auth/email/resend", { email: unverified });
      setNotice("Enviamos um novo link de confirmação.");
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Não foi possível reenviar.");
    }
  }

  return (
    <div className="auth-page">
      <aside className="auth-aside">
        <span className="eyebrow">Tafeito</span>
        <h2>Uma rede feita para bons serviços.</h2>
        <p>Conecte-se à plataforma e continue de onde parou.</p>
        <ul className="auth-list">
          <li>Cadastro seguro</li>
          <li>Contato direto com profissionais</li>
          <li>Uma experiência simples e organizada</li>
        </ul>
      </aside>

      <section className="auth-card" style={{ textAlign: "center" }}>
        <h1>Bem-vindo de volta</h1>
        <p className="form-intro">Escolha como deseja acessar sua conta.</p>

        <div className="login-choices">
  <button
    type="button"
    className={`login-choice-card ${mode === "professional" ? "is-selected" : ""}`}
    aria-pressed={mode === "professional"}
    onClick={() => {
      setMode("professional");
      setError("");
    }}
  >
    <span className="login-choice-copy">
      <strong>Login Profissional</strong>
      <span>Entre com seu CPF, CNPJ ou e-mail e sua senha.</span>
      <b>Acessar como profissional <span aria-hidden="true">→</span></b>
    </span>
    <span className="login-choice-indicator" aria-hidden="true">
      {mode === "professional" ? "✓" : "›"}
    </span>
  </button>

  <button
    type="button"
    className={`login-choice-card ${mode === "client" ? "is-selected" : ""}`}
    aria-pressed={mode === "client"}
    onClick={() => {
      setMode("client");
      setError("");
    }}
  >
    <span className="login-choice-copy">
      <strong>Login Cliente</strong>
      <span>Entre de forma rápida e segura com sua conta Google.</span>
      <b>Continuar com Google <span aria-hidden="true">→</span></b>
    </span>
    <span className="login-choice-indicator" aria-hidden="true">
      {mode === "client" ? "✓" : "›"}
    </span>
  </button>
</div>
{mode === "professional" ? (
          <form onSubmit={submitProfessional} className="form-stack">
            <label className="field-label" style={{ textAlign: "left", width: "100%" }}>
              CPF, CNPJ ou e-mail
              <input
                className="input"
                type="text"
                autoComplete="username"
                placeholder="Digite seu CPF, CNPJ ou e-mail"
                value={identifier}
                onChange={(event) => setIdentifier(formatIdentifier(event.target.value))}
                required
              />
            </label>

            <label className="field-label" style={{ textAlign: "left", width: "100%" }}>
              Senha
              <input
                className="input"
                type="password"
                autoComplete="current-password"
                placeholder="Digite sua senha"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
              />
            </label>

            {error && <p role="alert" className="form-error">{error}</p>}

            {unverified && (
              <button type="button" className="text-link" onClick={resendVerification}>
                Reenviar e-mail de confirmação
              </button>
            )}

            {notice && <p className="muted" role="status">{notice}</p>}

            <div className="form-actions">
              <button className="btn-primary" disabled={busy}>
                {busy ? "Processando..." : "Entrar"}
              </button>
            </div>

            <Link href="/esqueci-senha" className="text-link">
              Esqueci minha senha
            </Link>
          </form>
        ) : (
          <div className="form-stack" style={{ alignItems: "center", textAlign: "center" }}>
            <p className="muted">
              Entre como cliente utilizando sua conta Google.
            </p>

            <div ref={googleButton} style={{ display: "flex", justifyContent: "center", width: "100%" }} />

            {busy && <p className="muted">Conectando...</p>}
            {error && <p role="alert" className="form-error">{error}</p>}
          </div>
        )}

        <div className="form-footer">
          <Link href="/cadastro" className="text-link">
            Quero criar um perfil profissional
          </Link>
        </div>
      </section>
    </div>
  );
}