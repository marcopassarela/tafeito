"use client";

import { useEffect, useState, type FormEvent } from "react";

const tabs = [
  "Visão geral",
  "Profissionais",
  "Clientes",
  "Financeiro",
  "Crescimento SaaS",
  "Relatórios",
];

type View = "checking" | "locked" | "credentials" | "authenticated";

type Dashboard = {
  totals: { clients: number; professionals: number };
  plans: {
    name: string;
    count: number;
    estimatedMonthlyCents: number;
  }[];
  registrations: {
    key: string;
    label: string;
    clients: number;
    professionals: number;
    requests: number;
  }[];
  professionalsList: {
    id: string;
    name: string;
    email: string;
    tradeName: string;
    category: string | null;
    plan: string;
    priceCents: number;
    published: boolean;
    subscriptionStatus: string;
    subscriptionCancelledAt: string | null;
    createdAt: string;
    city: string | null;
    state: string | null;
  }[];
  clientsList: {
    id: string;
    name: string;
    email: string;
    createdAt: string;
    serviceRequests: number;
    reviews: number;
  }[];
  operations: {
    requests: { status: string; count: number }[];
    interests: { status: string; count: number }[];
    requestsByMonth: { key: string; label: string; count: number }[];
    reviews: number;
    averageRating: number;
  };
  finance: {
    estimatedMonthlyCents: number;
    plans: {
      name: string;
      professionals: number;
      estimatedMonthlyCents: number;
    }[];
  };
  security: {
    activeSessions: number;
    pendingChallenges: number;
    audit: { event: string; createdAt: string }[];
  };
  generatedAt: string;
};

const planNames: Record<string, string> = {
  ESSENCIAL: "Essencial",
  PROFISSIONAL: "Profissional",
  PREMIUM: "Premium",
};

const number = (value: number) =>
  new Intl.NumberFormat("pt-BR").format(value);

export function CEOAccess() {
  const [view, setView] = useState<View>("checking");
  const [activeTab, setActiveTab] = useState("Visão geral");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [dashboard, setDashboard] = useState<Dashboard | null>(null);
  const [dashboardError, setDashboardError] = useState("");
  const [loadingDashboard, setLoadingDashboard] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [planDrafts, setPlanDrafts] = useState<Record<string, string>>({});
  const [actionBusyId, setActionBusyId] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  useEffect(() => {
    if (!mobileMenuOpen) return;

    const scrollY = window.scrollY;
    const body = document.body;
    const html = document.documentElement;

    const previous = {
      position: body.style.position,
      top: body.style.top,
      left: body.style.left,
      right: body.style.right,
      width: body.style.width,
      overflow: body.style.overflow,
      htmlOverflow: html.style.overflow,
    };

    body.style.position = "fixed";
    body.style.top = `-${scrollY}px`;
    body.style.left = "0";
    body.style.right = "0";
    body.style.width = "100%";
    body.style.overflow = "hidden";
    html.style.overflow = "hidden";

    return () => {
      body.style.position = previous.position;
      body.style.top = previous.top;
      body.style.left = previous.left;
      body.style.right = previous.right;
      body.style.width = previous.width;
      body.style.overflow = previous.overflow;
      html.style.overflow = previous.htmlOverflow;

      window.scrollTo(0, scrollY);
    };
  }, [mobileMenuOpen]);

  useEffect(() => {
    let active = true;

    async function initialize() {
      const token = new URLSearchParams(
        window.location.hash.slice(1)
      ).get("token");

      if (token) {
        window.history.replaceState(null, "", window.location.pathname);

        try {
          const response = await fetch("/internal/ceo/access/consume", {
            method: "POST",
            credentials: "same-origin",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ token }),
          });

          if (!response.ok) {
            if (active) {
              setMessage(
                "Link inválido, expirado ou já utilizado. Solicite outro acesso."
              );
              setView("locked");
            }
            return;
          }
        } catch {
          if (active) {
            setMessage("Não foi possível validar o acesso. Tente novamente.");
            setView("locked");
          }
          return;
        }
        if (active) setView("credentials");
        return;
      }

      try {
        const response = await fetch("/internal/ceo/me", {
          credentials: "same-origin",
          cache: "no-store",
        });

        if (active) {
          setView(response.ok ? "authenticated" : "locked");
        }
      } catch {
        if (active) setView("locked");
      }
    }

    void initialize();

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (view !== "authenticated") return;

    let lastActivity = Date.now();
    let timer: ReturnType<typeof setTimeout>;
    let expired = false;

    async function expireSession() {
      if (expired) return;
      expired = true;

      await fetch("/internal/ceo/logout", {
        method: "POST",
        credentials: "same-origin",
      }).catch(() => undefined);

      setDashboard(null);
      setView("locked");
      setMessage("Sessão encerrada automaticamente por inatividade.");
    }

    function scheduleExpiry() {
      clearTimeout(timer);
      const remaining = 5 * 60_000 - (Date.now() - lastActivity);

      if (remaining <= 0) {
        void expireSession();
        return;
      }

      timer = setTimeout(() => void expireSession(), remaining);
    }

    function recordActivity() {
      lastActivity = Date.now();
      scheduleExpiry();
    }

    const events = ["pointerdown", "keydown", "scroll", "touchstart", "mousemove"];
    events.forEach((event) =>
      window.addEventListener(event, recordActivity, { passive: true })
    );

    scheduleExpiry();

    const heartbeat = window.setInterval(async () => {
      if (Date.now() - lastActivity >= 5 * 60_000) {
        await expireSession();
        return;
      }

      try {
        const response = await fetch("/internal/ceo/me", {
          credentials: "same-origin",
          cache: "no-store",
        });

        if (response.status === 401) await expireSession();
      } catch {
        // Falhas transitórias de rede não renovam a sessão.
      }
    }, 60_000);

    return () => {
      clearTimeout(timer);
      window.clearInterval(heartbeat);
      events.forEach((event) =>
        window.removeEventListener(event, recordActivity)
      );
    };
  }, [view]);
  useEffect(() => {
    if (view !== "authenticated") return;

    const controller = new AbortController();

    async function loadDashboard() {
      setLoadingDashboard(true);
      setDashboardError("");

      try {
        const response = await fetch("/internal/ceo/dashboard", {
          credentials: "same-origin",
          cache: "no-store",
          signal: controller.signal,
        });

        if (response.status === 401) {
          setView("locked");
          setMessage("Sua sessão expirou. Solicite um novo link de acesso.");
          return;
        }

        if (!response.ok) {
          throw new Error("Não foi possível carregar os indicadores.");
        }

        const data = await response.json() as Dashboard;
        setDashboard(data);
      } catch (error) {
        if (!controller.signal.aborted) {
          setDashboardError(
            error instanceof Error
              ? error.message
              : "Erro ao carregar os dados."
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoadingDashboard(false);
        }
      }
    }

    void loadDashboard();

    return () => controller.abort();
  }, [view, activeTab]);

  async function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;

    setBusy(true);
    setMessage("");

    try {
      const response = await fetch("/internal/ceo/login", {
        method: "POST",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ username, password }),
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        setMessage(
          response.status === 401
            ? "Usuário ou senha inválidos, ou etapa de acesso expirada."
            : data.error ?? "Não foi possível autenticar."
        );
        return;
      }

      setPassword("");
      setMessage("");
      setDashboard(null);
      setView("authenticated");
    } catch {
      setMessage("Não foi possível conectar ao serviço.");
    } finally {
      setBusy(false);
    }
  }
  async function requestAccess() {
    setBusy(true);
    setMessage("");

    try {
      const response = await fetch("/internal/ceo/access/request", {
        method: "POST",
        credentials: "same-origin",
      });

      const data = await response.json().catch(() => ({}));

      setMessage(
        response.ok
          ? "Se a solicitação for válida, o link será enviado ao e-mail autorizado."
          : data.error ?? "Não foi possível solicitar o acesso."
      );
    } catch {
      setMessage("Não foi possível conectar ao serviço.");
    } finally {
      setBusy(false);
    }
  }

  async function logout() {
    setBusy(true);

    try {
      await fetch("/internal/ceo/logout", {
        method: "POST",
        credentials: "same-origin",
      });
    } finally {
      setDashboard(null);
      setView("locked");
      setActiveTab("Visão geral");
      setMobileMenuOpen(false);
      setMessage("Sessão encerrada.");
      setBusy(false);
    }
  }

  async function runProfessionalAction(
    id: string,
    url: string,
    method: "PATCH" | "POST" | "DELETE",
    confirmation: string,
    success: string,
    body?: Record<string, string>
  ) {
    if (actionBusyId) return;
    if (!window.confirm(confirmation)) return;

    setActionBusyId(id);
    setActionMessage("");

    try {
      const response = await fetch(url, {
        method,
        credentials: "same-origin",
        headers: body ? { "content-type": "application/json" } : undefined,
        body: body ? JSON.stringify(body) : undefined,
      });

      const result = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(
          result.error ?? "Não foi possível concluir a operação."
        );
      }

      const refresh = await fetch("/internal/ceo/dashboard", {
        credentials: "same-origin",
        cache: "no-store",
      });

      if (!refresh.ok) {
        throw new Error(
          "Operação concluída, mas a lista não pôde ser atualizada."
        );
      }

      setDashboard(await refresh.json() as Dashboard);
      setPlanDrafts({});
      setActionMessage(success);

    } catch (error) {
      setActionMessage(
        error instanceof Error
          ? error.message
          : "Erro ao executar a operação."
      );
    } finally {
      setActionBusyId(null);
    }
  }
  if (view === "checking") {
    return (
      <main className="ceo-loading">
        Validando acesso seguro...
      </main>
    );
  }

  if (view === "credentials") {
    return (
      <main className="ceo-login">
        <section className="ceo-login-card">
          <span className="ceo-eyebrow">TAFEITO · ÁREA RESTRITA</span>
          <h1>Confirmar identidade</h1>
          <p>Link validado. Informe suas credenciais para entrar no painel.</p>
          <form onSubmit={login}>
            <label htmlFor="ceo-username">Usuário</label>
            <input
              id="ceo-username"
              name="username"
              type="text"
              autoComplete="username"
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              required
              maxLength={64}
              disabled={busy}
            />
            <label htmlFor="ceo-password">Senha</label>
            <input
              id="ceo-password"
              name="password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
              maxLength={256}
              disabled={busy}
            />
            <button type="submit" disabled={busy || !username.trim() || !password}>
              {busy ? "Validando..." : "Entrar no painel"}
            </button>
          </form>
          {message && <p className="ceo-message" role="alert">{message}</p>}
        </section>
      </main>
    );
  }
  if (view === "locked") {
    return (
      <main className="ceo-login">
        <section className="ceo-login-card">
          <span className="ceo-eyebrow">TAFEITO · ÁREA RESTRITA</span>
          <h1>Painel executivo</h1>
          <p>Acesso exclusivo à administração da plataforma.</p>

          <button onClick={requestAccess} disabled={busy}>
            {busy
              ? "Solicitando..."
              : "Enviar link seguro para meu e-mail"}
          </button>

          {message && (
            <p className="ceo-message" role="status">{message}</p>
          )}
        </section>
      </main>
    );
  }

  const maxRegistrations = Math.max(
    1,
    ...(dashboard?.registrations.map(
      (item) => item.clients + item.professionals
    ) ?? [])
  );

  const totalPlans =
    dashboard?.plans.reduce((sum, plan) => sum + plan.count, 0) ?? 0;

  return (
    <main className="ceo-layout">
      {mobileMenuOpen && (
        <button
          type="button"
          className="ceo-menu-backdrop"
          aria-label="Fechar menu"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      <aside
        id="ceo-mobile-sidebar"
        className={`ceo-sidebar ${mobileMenuOpen ? "ceo-sidebar-open" : ""}`}
      >
        <div className="ceo-drawer-heading">
          <div className="ceo-brand">
            <span className="ceo-eyebrow">TAFEITO</span>
            <strong>Executive</strong>
          </div>
        </div>

        <nav aria-label="Navegação executiva">
          {tabs.map((tab) => (
            <button
              key={tab}
              className={activeTab === tab ? "active" : ""}
              onClick={() => {
                setActiveTab(tab);
                setMobileMenuOpen(false);
              }}
            >
              {tab}
            </button>
          ))}
        </nav>

        <button
          className="ceo-logout"
          onClick={() => {
            setMobileMenuOpen(false);
            logout();
          }}
          disabled={busy}
        >
          Sair
        </button>
      </aside>

      <section className="ceo-content">
        <header className="ceo-topbar">
          <div>
            <span className="ceo-eyebrow">CENTRAL DE GESTÃO</span>
            <h1>{activeTab}</h1>
          </div>
          <span className="ceo-secure">● Sessão protegida</span>
          <button
            type="button"
            className={`ceo-menu-toggle ${mobileMenuOpen ? "ceo-menu-toggle-open" : ""}`}
            aria-label={mobileMenuOpen ? "Fechar menu" : "Abrir menu"}
            aria-expanded={mobileMenuOpen}
            aria-controls="ceo-mobile-sidebar"
            onClick={() => setMobileMenuOpen((open) => !open)}
          >
            <span />
            <span />
            <span />
          </button>
        </header>

        {loadingDashboard && !dashboard ? (
          <div className="ceo-dashboard ceo-skeleton-page" role="status" aria-label="Carregando painel executivo" aria-busy="true">
            <div className="ceo-skeleton-welcome">
              <div className="ceo-skeleton-stack">
                <span className="ceo-skeleton-line ceo-skeleton-title" />
                <span className="ceo-skeleton-line ceo-skeleton-subtitle" />
              </div>
              <span className="ceo-skeleton-line ceo-skeleton-date" />
            </div>
            <div className="ceo-skeleton-metrics" aria-hidden="true">
              {Array.from({ length: 4 }, (_, i) => (
                <div className="ceo-skeleton-card" key={i}>
                  <span className="ceo-skeleton-line ceo-skeleton-label" />
                  <span className="ceo-skeleton-line ceo-skeleton-number" />
                  <span className="ceo-skeleton-line ceo-skeleton-caption" />
                </div>
              ))}
            </div>
            <div className="ceo-skeleton-panels" aria-hidden="true">
              <div className="ceo-skeleton-card ceo-skeleton-chart">
                <span className="ceo-skeleton-line ceo-skeleton-heading" />
                <div className="ceo-skeleton-chart-area">
                  {Array.from({ length: 8 }, (_, i) => (
                    <span key={i} style={{ height: `${30 + ((i * 17) % 60)}%` }} />
                  ))}
                </div>
              </div>
              <div className="ceo-skeleton-card ceo-skeleton-side">
                <span className="ceo-skeleton-line ceo-skeleton-heading" />
                {Array.from({ length: 4 }, (_, i) => (
                  <span className="ceo-skeleton-line ceo-skeleton-row" key={i} />
                ))}
              </div>
            </div>
            <div className="ceo-skeleton-card ceo-skeleton-table" aria-hidden="true">
              <span className="ceo-skeleton-line ceo-skeleton-heading" />
              {Array.from({ length: 5 }, (_, i) => (
                <span className="ceo-skeleton-line ceo-skeleton-table-row" key={i} />
              ))}
            </div>
          </div>
        ) : activeTab === "Visão geral" ? (
          <div className="ceo-dashboard">
            {dashboardError && (
              <div className="ceo-error" role="alert">
                {dashboardError}
              </div>
            )}

            {loadingDashboard && !dashboard ? (
              <div className="ceo-panel">Carregando indicadores...</div>
            ) : dashboard ? (
              <>
                <div className="ceo-welcome">
                  <div>
                    <h2>Visão do negócio</h2>
                    <p>Acompanhamento geral da operação Tafeito.</p>
                  </div>
                  <span>
                    Atualizado:{" "}
                    {new Date(dashboard.generatedAt).toLocaleString("pt-BR")}
                  </span>
                </div>

                <div className="ceo-metrics">
                  <article className="ceo-metric">
                    <span>Clientes cadastrados</span>
                    <strong>{number(dashboard.totals.clients)}</strong>
                    <small>Contas de clientes</small>
                  </article>

                  <article className="ceo-metric">
                    <span>Profissionais</span>
                    <strong>{number(dashboard.totals.professionals)}</strong>
                    <small>Perfis profissionais</small>
                  </article>

                  <article className="ceo-metric">
                    <span>Planos cadastrados</span>
                    <strong>{number(totalPlans)}</strong>
                    <small>Distribuição atual</small>
                  </article>

</div>

                <div className="ceo-panels">
                  <section className="ceo-panel">
                    <div className="ceo-panel-heading">
                      <div>
                        <h3>Crescimento de cadastros</h3>
                        <p>Últimos 12 meses</p>
                      </div>

                      <span className="ceo-legend">
                        <i className="client" /> Clientes
                        <i className="professional" /> Profissionais
                      </span>
                    </div>

                    {dashboard.totals.clients + dashboard.totals.professionals === 0 && (
                      <p className="ceo-empty">
                        O gráfico será preenchido automaticamente quando houver cadastros.
                      </p>
                    )}
                    <div className="ceo-chart">
                      {dashboard.registrations.map((item) => {
                        const clientHeight =
                          item.clients / maxRegistrations * 100;
                        const professionalHeight =
                          item.professionals / maxRegistrations * 100;

                        return (
                          <div className="ceo-chart-column" key={item.key}>
                            <div className="ceo-chart-bars">
                              <div
                                className="ceo-bar client"
                                style={{ height: `${clientHeight}%` }}
                                title={`${item.clients} clientes`}
                              />
                              <div
                                className="ceo-bar professional"
                                style={{ height: `${professionalHeight}%` }}
                                title={`${item.professionals} profissionais`}
                              />
                            </div>
                            <span>{item.label.replace(".", "")}</span>
                          </div>
                        );
                      })}
                    </div>
                  </section>

                  <section className="ceo-panel">
                    <div className="ceo-panel-heading">
                      <div>
                        <h3>Planos profissionais</h3>
                        <p>Distribuição dos perfis atuais</p>
                      </div>
                    </div>

                    {dashboard.plans.length ? (
                      <div className="ceo-plan-list">
                        {dashboard.plans.map((plan) => (
                          <div className="ceo-plan" key={plan.name}>
                            <div>
                              <strong>
                                {planNames[plan.name] ?? plan.name}
                              </strong>
                              <span>
                                {number(plan.count)} profissionais
                              </span>
                            </div>

                            <div className="ceo-plan-track">
                              <div
                                style={{
                                  width: `${
                                    totalPlans
                                      ? plan.count / totalPlans * 100
                                      : 0
                                  }%`,
                                }}
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="ceo-empty">
                        Ainda não há profissionais cadastrados.
                      </p>
                    )}
                  </section>
                </div>

</>
            ) : (
              <div className="ceo-panel">
                <p>Não foi possível obter os indicadores.</p>
              </div>
            )}
          </div>
        ) : dashboard ? (
          <div className="ceo-dashboard">
            {dashboardError && (
              <div className="ceo-error" role="alert">{dashboardError}</div>
            )}

            {activeTab === "Profissionais" && (
              <>
                <div className="ceo-metrics">
                  <article className="ceo-metric">
                    <span>Total de profissionais</span>
                    <strong>{number(dashboard.professionalsList.length)}</strong>
                    <small>Lista dos 100 mais recentes</small>
                  </article>
                  <article className="ceo-metric">
                    <span>Perfis publicados</span>
                    <strong>{number(dashboard.professionalsList.filter(p => p.published).length)}</strong>
                    <small>Entre os registros exibidos</small>
                  </article>
                  <article className="ceo-metric">
                    <span>Perfis não publicados</span>
                    <strong>{number(dashboard.professionalsList.filter(p => !p.published).length)}</strong>
                    <small>Entre os registros exibidos</small>
                  </article>
                </div>
                <section className="ceo-panel ceo-table-panel">
                  <div className="ceo-panel-heading">
                    <div>
                      <h3>Profissionais cadastrados</h3>
                      <p>Registros mais recentes</p>
                    </div>
                  </div>
                  <div className="ceo-table-wrap">
                    <table className="ceo-table">
                      <thead>
                        <tr>
                          <th>Profissional</th>
                          <th>Categoria</th>
                          <th>Plano</th>
                          <th>Localização</th>
                          <th>Cadastro</th>
                          <th>Perfil</th>
                          <th>Assinatura</th>
                          <th>Ações administrativas</th>
                        </tr>
                      </thead>
                      <tbody>
                        {dashboard.professionalsList.map(p => (
                          <tr key={p.id}>
                            <td>
                              <strong>{p.tradeName}</strong>
                              <small>{p.name} · {p.email}</small>
                            </td>
                            <td>{p.category || "Não informada"}</td>
                            <td>
                              <div className="ceo-professional-actions">
                                <select
                                  aria-label={`Plano de ${p.tradeName}`}
                                  value={planDrafts[p.id] ?? p.plan}
                                  disabled={actionBusyId === p.id}
                                  onChange={(event) => setPlanDrafts(current => ({
                                    ...current,
                                    [p.id]: event.target.value,
                                  }))}
                                >
                                  <option value="ESSENCIAL">Essencial</option>
                                  <option value="PROFISSIONAL">Profissional</option>
                                  <option value="PREMIUM">Premium</option>
                                </select>

                                <button
                                  type="button"
                                  disabled={
                                    actionBusyId === p.id ||
                                    (planDrafts[p.id] ?? p.plan) === p.plan
                                  }
                                  onClick={() => void runProfessionalAction(
                                    p.id,
                                    `/internal/ceo/professionals/${encodeURIComponent(p.id)}/plan`,
                                    "PATCH",
                                    `Alterar o plano de ${p.tradeName} para ${planNames[planDrafts[p.id] ?? p.plan]}?`,
                                    `Plano de ${p.tradeName} atualizado.`,
                                    { plan: planDrafts[p.id] ?? p.plan }
                                  )}
                                >
                                  Alterar
                                </button>
                              </div>

                              <small>
                                {(p.priceCents / 100).toLocaleString("pt-BR", {
                                  style: "currency",
                                  currency: "BRL",
                                })}/mês
                              </small>
                            </td>
                            <td>{[p.city, p.state].filter(Boolean).join(" / ") || "Não informada"}</td>
                            <td>{new Date(p.createdAt).toLocaleDateString("pt-BR")}</td>
                            <td>
                              <span className={`ceo-status ${p.published ? "published" : "unpublished"}`}>
                                {p.published ? "Publicado" : "Não publicado"}
                              </span>
                            </td>
                            <td>
                              <span className={`ceo-status ${
                                p.subscriptionStatus === "CANCELLED"
                                  ? "unpublished"
                                  : p.subscriptionStatus === "ACTIVE"
                                    ? "published"
                                    : ""
                              }`}>
                                {p.subscriptionStatus === "CANCELLED"
                                  ? "Cancelada (administrativa)"
                                  : p.subscriptionStatus === "ACTIVE"
                                    ? "Ativa (confirmada)"
                                    : "Não configurada"}
                              </span>

                              {p.subscriptionCancelledAt && (
                                <small>
                                  {new Date(p.subscriptionCancelledAt).toLocaleDateString("pt-BR")}
                                </small>
                              )}
                            </td>

                            <td>
                              <div className="ceo-professional-actions">
                                <button
                                  type="button"
                                  className="ceo-action-cancel"
                                  disabled={
                                    actionBusyId === p.id ||
                                    p.subscriptionStatus === "CANCELLED"
                                  }
                                  onClick={() => void runProfessionalAction(
                                    p.id,
                                    `/internal/ceo/professionals/${encodeURIComponent(p.id)}/cancel-subscription`,
                                    "POST",
                                    `Registrar o cancelamento administrativo de ${p.tradeName}? Isso não cancela cobranças externas.`,
                                    `Assinatura de ${p.tradeName} marcada como cancelada administrativamente.`
                                  )}
                                >
                                  Cancelar assinatura
                                </button>

                                <button
                                  type="button"
                                  className="ceo-action-delete"
                                  disabled={actionBusyId === p.id}
                                  onClick={() => void runProfessionalAction(
                                    p.id,
                                    `/internal/ceo/professionals/${encodeURIComponent(p.id)}`,
                                    "DELETE",
                                    `ATENÇÃO: excluir permanentemente a conta de ${p.tradeName}? Os dados associados serão removidos. Esta ação não pode ser desfeita.`,
                                    `Conta de ${p.tradeName} excluída.`
                                  )}
                                >
                                  Excluir conta
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {!dashboard.professionalsList.length && (
                    <p className="ceo-empty">Nenhum profissional cadastrado.</p>
                  )}
                </section>
              </>
            )}

            {activeTab === "Clientes" && (
              <>
                <div className="ceo-metrics">
                  <article className="ceo-metric">
                    <span>Total de clientes</span>
                    <strong>{number(dashboard.totals.clients)}</strong>
                    <small>Contas cadastradas</small>
                  </article>
                  <article className="ceo-metric">
                    <span>Clientes na lista</span>
                    <strong>{number(dashboard.clientsList.length)}</strong>
                    <small>Até 100 registros recentes</small>
                  </article>
                  <article className="ceo-metric">
                    <span>Solicitações realizadas</span>
                    <strong>{number(dashboard.clientsList.reduce((sum, c) => sum + c.serviceRequests, 0))}</strong>
                    <small>Somente clientes exibidos</small>
                  </article>
                </div>
                <section className="ceo-panel ceo-table-panel">
                  <div className="ceo-panel-heading">
                    <div>
                      <h3>Base de clientes</h3>
                      <p>Atividade registrada por conta</p>
                    </div>
                  </div>
                  <div className="ceo-table-wrap">
                    <table className="ceo-table">
                      <thead>
                        <tr>
                          <th>Cliente</th>
                          <th>Cadastro</th>
                          <th>Solicitações</th>
                          <th>Avaliações</th>
                        </tr>
                      </thead>
                      <tbody>
                        {dashboard.clientsList.map(c => (
                          <tr key={c.id}>
                            <td>
                              <strong>{c.name}</strong>
                              <small>{c.email}</small>
                            </td>
                            <td>{new Date(c.createdAt).toLocaleDateString("pt-BR")}</td>
                            <td>{number(c.serviceRequests)}</td>
                            <td>{number(c.reviews)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {!dashboard.clientsList.length && (
                    <p className="ceo-empty">Nenhum cliente cadastrado.</p>
                  )}
                </section>
              </>
            )}

            {activeTab === "Financeiro" && (
              <>
                <div className="ceo-metrics">
                  <article className="ceo-metric ceo-metric-highlight">
                    <span>Receita mensal estimada</span>
                    <strong>
                      {(dashboard.finance.estimatedMonthlyCents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}
                    </strong>
                    <small>Baseada nos preços atuais dos planos</small>
                  </article>
                  <article className="ceo-metric">
                    <span>Projeção anual estimada</span>
                    <strong>
                      {(dashboard.finance.estimatedMonthlyCents * 12 / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}
                    </strong>
                    <small>Projeção simples, sem garantia de recebimento</small>
                  </article>
                  <article className="ceo-metric">
                    <span>Profissionais considerados</span>
                    <strong>{number(dashboard.totals.professionals)}</strong>
                    <small>Planos atualmente cadastrados</small>
                  </article>
                </div>
                <section className="ceo-panel">
                  <h3>Composição estimada por plano</h3>
                  <div className="ceo-table-wrap">
                    <table className="ceo-table">
                      <thead>
                        <tr>
                          <th>Plano</th>
                          <th>Profissionais</th>
                          <th>Valor mensal estimado</th>
                        </tr>
                      </thead>
                      <tbody>
                        {dashboard.finance.plans.map(p => (
                          <tr key={p.name}>
                            <td><strong>{planNames[p.name] ?? p.name}</strong></td>
                            <td>{number(p.professionals)}</td>
                            <td>{(p.estimatedMonthlyCents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <p className="ceo-disclaimer">
                    Estes valores são estimativas calculadas pelos preços registrados nos planos.
                    Não representam pagamentos confirmados, receita recebida, inadimplência ou lucro.
                  </p>
                </section>
              </>
            )}

            {activeTab === "Crescimento SaaS" && (
              <>
                <div className="ceo-metrics">
                  <article className="ceo-metric">
                    <span>Clientes</span>
                    <strong>{number(dashboard.totals.clients)}</strong>
                    <small>Cadastros totais</small>
                  </article>
                  <article className="ceo-metric">
                    <span>Profissionais</span>
                    <strong>{number(dashboard.totals.professionals)}</strong>
                    <small>Cadastros totais</small>
                  </article>
                  <article className="ceo-metric">
                    <span>Solicitações</span>
                    <strong>{number(dashboard.operations.requests.reduce((sum, r) => sum + r.count, 0))}</strong>
                    <small>Todos os status</small>
                  </article>
                  <article className="ceo-metric">
                    <span>Interesses</span>
                    <strong>{number(dashboard.operations.interests.reduce((sum, r) => sum + r.count, 0))}</strong>
                    <small>Manifestações de profissionais</small>
                  </article>
                </div>
                <div className="ceo-panels">
                  <section className="ceo-panel">
                    <h3>Evolução das solicitações</h3>
                    <div className="ceo-growth-list">
                      {dashboard.operations.requestsByMonth.map(m => (
                        <div className="ceo-growth-row" key={m.key}>
                          <span>{m.label}</span>
                          <strong>{number(m.count)}</strong>
                          <div className="ceo-growth-track">
                            <div style={{
                              width: `${Math.min(100, m.count / Math.max(1, ...dashboard.operations.requestsByMonth.map(x => x.count)) * 100)}%`
                            }} />
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>
                  <section className="ceo-panel">
                    <h3>Status das solicitações</h3>
                    <div className="ceo-plan-list">
                      {dashboard.operations.requests.map(r => (
                        <div className="ceo-plan" key={r.status}>
                          <div>
                            <strong>{({
                              OPEN: "Abertas",
                              IN_PROGRESS: "Em andamento",
                              COMPLETED: "Concluídas",
                              CANCELLED: "Canceladas",
                            } as Record<string, string>)[r.status] ?? r.status}</strong>
                            <span>{number(r.count)}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                    <p className="ceo-disclaimer">
                      Os indicadores mostram volume operacional. Não representam conversão comercial ou retenção de assinantes.
                    </p>
                  </section>
                </div>
              </>
            )}

            {activeTab === "Relatórios" && (
              <>
                <div className="ceo-metrics">
                  <article className="ceo-metric">
                    <span>Clientes</span>
                    <strong>{number(dashboard.totals.clients)}</strong>
                  </article>
                  <article className="ceo-metric">
                    <span>Profissionais</span>
                    <strong>{number(dashboard.totals.professionals)}</strong>
                  </article>
                  <article className="ceo-metric">
                    <span>Avaliações</span>
                    <strong>{number(dashboard.operations.reviews)}</strong>
                  </article>
                  <article className="ceo-metric">
                    <span>Média das avaliações</span>
                    <strong>{dashboard.operations.averageRating.toLocaleString("pt-BR", { maximumFractionDigits: 2 })} / 5</strong>
                  </article>
                </div>
                <div className="ceo-panels">
                  <section className="ceo-panel">
                    <h3>Cadastros por mês</h3>
                    <div className="ceo-table-wrap">
                      <table className="ceo-table">
                        <thead>
                          <tr>
                            <th>Período</th>
                            <th>Clientes</th>
                            <th>Profissionais</th>
                            <th>Solicitações</th>
                          </tr>
                        </thead>
                        <tbody>
                          {dashboard.registrations.map(m => (
                            <tr key={m.key}>
                              <td>{m.label}</td>
                              <td>{number(m.clients)}</td>
                              <td>{number(m.professionals)}</td>
                              <td>{number(m.requests)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </section>
                  <section className="ceo-panel">
                    <h3>Distribuição dos planos</h3>
                    <div className="ceo-plan-list">
                      {dashboard.plans.map(p => (
                        <div className="ceo-plan" key={p.name}>
                          <div>
                            <strong>{planNames[p.name] ?? p.name}</strong>
                            <span>{number(p.count)} profissionais</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>
                </div>
              </>
            )}
          </div>
        ) : (
          <div className="ceo-panel ceo-dashboard">
            {dashboardError ? dashboardError : "Carregando indicadores executivos..."}
          </div>
        )}
      </section>
    </main>
  );
}
