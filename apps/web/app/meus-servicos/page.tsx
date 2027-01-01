"use client";

import { useCallback, useEffect, useState } from "react";
import { useBodyScrollLock } from "@/lib/use-body-scroll-lock";
import { useRouter } from "next/navigation";
import { api, ApiError } from "@/lib/api";
import { ServiceChat } from "@/components/service-chat";

type RequestStatus = "OPEN" | "IN_PROGRESS" | "COMPLETED" | "CANCELLED";
type InterestStatus = "PENDING" | "SELECTED" | "NOT_SELECTED";

type Review = {
  rating: number;
  comment: string | null;
  createdAt: string;
};

type Professional = {
  userId: string;
  tradeName: string;
  category: string | null;
  description: string | null;
  avatarData: string | null;
  city: string | null;
  state: string | null;
  averageRating: number | null;
  reviewCount: number;
  reviews: Review[];
  user: { name: string };
};

type Interest = {
  id: string;
  status: InterestStatus;
  createdAt: string;
  professional: Professional;
};

type SelectedProfessional = {
  userId: string;
  tradeName: string;
  category: string | null;
  phone: string;
  professionalEmail: string | null;
  user: { name: string };
};

type ServiceRequest = {
  id: string;
  description: string;
  contactPhone: string | null;
  contactEmail: string | null;
  category: string;
  propertyType: "HOUSE" | "BUILDING";
  urgency: "LOW" | "MEDIUM" | "HIGH" | "EMERGENCY";
  status: RequestStatus;
  createdAt: string;
  selectedAt: string | null;
  selectedProfessionalId: string | null;
  interests: Interest[];
  selectedProfessional: SelectedProfessional | null;
};

const statusLabels: Record<RequestStatus, string> = {
  OPEN: "Aguardando profissional",
  IN_PROGRESS: "Em atendimento",
  COMPLETED: "Concluído",
  CANCELLED: "Cancelado",
};

const urgencyLabels = {
  LOW: "Baixa",
  MEDIUM: "Normal",
  HIGH: "Alta",
  EMERGENCY: "Emergencial",
};

function formatDate(value: string) {
  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
  }).format(new Date(value));
}

function formatPhone(value: string) {
  const digits = value.replace(/\D/g, "");
  if (digits.length === 11) {
    return digits.replace(/^(\d{2})(\d{5})(\d{4})$/, "($1) $2-$3");
  }
  if (digits.length === 10) {
    return digits.replace(/^(\d{2})(\d{4})(\d{4})$/, "($1) $2-$3");
  }
  return value;
}

function initials(name: string) {
  return name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase();
}

export default function MeusServicos() {
  const router = useRouter();
  const [requests, setRequests] = useState<ServiceRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busyAction, setBusyAction] = useState("");
  const [profileProfessional, setProfileProfessional] = useState<Professional | null>(null);
  const [professionalToConfirm, setProfessionalToConfirm] = useState<{
    request: ServiceRequest;
    professional: Professional;
  } | null>(null);

  useBodyScrollLock(Boolean(profileProfessional || professionalToConfirm));

  const loadRequests = useCallback(async () => {
    try {
      const data = await api<ServiceRequest[]>("/service-requests/mine");
      setRequests(data);
      setError("");
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        router.replace("/entrar");
        return;
      }
      setError(err instanceof Error ? err.message : "Não foi possível carregar seus serviços.");
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    void loadRequests();
  }, [loadRequests]);

  async function selectProfessional(request: ServiceRequest, professional: Professional) {
    const key = `${request.id}:${professional.userId}`;
    if (busyAction) return;

    setBusyAction(key);
    setNotice("");
    setError("");

    try {
      await api(`/service-requests/${request.id}/select`, {
        professionalId: professional.userId,
      }, "POST");

      setProfessionalToConfirm(null);
      setNotice("Profissional escolhido com sucesso! Os envolvidos foram notificados.");
      await loadRequests();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível escolher o profissional.");
    } finally {
      setBusyAction("");
    }
  }

  function requestProfessionalSelection(request: ServiceRequest, professional: Professional) {
    if (busyAction) return;
    setProfessionalToConfirm({ request, professional });
  }
  async function cancelRequest(request: ServiceRequest) {
    if (busyAction || request.status !== "IN_PROGRESS") return;
    if (!window.confirm("Deseja cancelar este atendimento?")) return;

    setBusyAction(request.id);
    setError("");
    setNotice("");

    try {
      const result = await api<{ ok: boolean; message: string }>(
        `/service-requests/${request.id}/cancel`,
        {},
        "PATCH"
      );
      setRequests((current) =>
        current.map((item) =>
          item.id === request.id ? { ...item, status: "CANCELLED" } : item
        )
      );
      setNotice(result.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Nao foi possivel cancelar o atendimento.");
    } finally {
      setBusyAction("");
    }
  }
  async function deleteRequest(request: ServiceRequest) {
    if (busyAction) return;
    if (!window.confirm("Excluir esta solicitação? Essa ação não poderá ser desfeita.")) return;

    setBusyAction(request.id);
    setNotice("");
    try {
      await api(`/service-requests/${request.id}`, undefined, "DELETE");
      setRequests((current) => current.filter((item) => item.id !== request.id));
      setNotice("Solicitação excluída.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível excluir a solicitação.");
    } finally {
      setBusyAction("");
    }
  }

  if (loading) {
    return <section className="dashboard-card"><p>Carregando seus serviços...</p></section>;
  }

  return (
    <section className="my-services-page">
      <div className="profile-page-heading">
        <div>
          <span className="eyebrow">Área do cliente</span>
          <h1>Meus serviços</h1>
          <p>Acompanhe suas solicitações, compare profissionais e gerencie os serviços contratados.</p>
        </div>
        <a href="/profissionais" className="btn-primary my-services-new">
          + Cadastrar serviço
        </a>
      </div>

      {notice && <div className="service-board-notice success" role="status">{notice}</div>}
      {error && <div className="service-board-notice error" role="alert">{error}</div>}

      {requests.length === 0 ? (
        <div className="dashboard-card my-services-empty">
          <h2>Você ainda não publicou serviços</h2>
          <p>Cadastre o que precisa e receba manifestações de interesse de profissionais.</p>
          <a href="/profissionais" className="btn-primary">Encontrar profissionais</a>
        </div>
      ) : (
        <div className="my-services-list">
          {requests.map((request) => {
            const selected = request.selectedProfessional;
return (
              <article className="dashboard-card my-service-card" key={request.id}>
                <div className="my-service-heading">
                  <div>
                    <span className="eyebrow">{request.category}</span>
                    <h2>{request.propertyType === "HOUSE" ? "Residência" : "Condomínio / edifício"}</h2>
                  </div>
                  <span className={`my-service-status status-${request.status.toLowerCase()}`}>
                    {statusLabels[request.status]}
                  </span>
                </div>

                <p className="service-request-description">{request.description}</p>

                <div className="service-request-meta">
                  <span>Urgência: {urgencyLabels[request.urgency]}</span>
                  <span>Publicado em {formatDate(request.createdAt)}</span>
                  <span>{request.interests.length} interessado(s)</span>
                </div>

                {request.status === "OPEN" && (
                  <section className="my-service-interests">
                    <h3>Profissionais interessados</h3>
                    {request.interests.length === 0 ? (
                      <p className="muted">Ainda não há profissionais interessados. Avisaremos quando alguém demonstrar interesse.</p>
                    ) : (
                      <div className="my-professional-list">
                        {request.interests.map((interest) => {
                          const professional = interest.professional;
                          return (
                            <div
                              className="my-professional-card"
                              key={interest.id}
                              role="group"
                              tabIndex={0}
                              aria-label={`Ver perfil de ${professional.tradeName || professional.user.name}`}
                              onClick={() => setProfileProfessional(professional)}
                              onKeyDown={(event) => {
                                if (event.key === "Enter" || event.key === " ") {
                                  event.preventDefault();
                                  setProfileProfessional(professional);
                                }
                              }}
                            >
                              <div className="my-professional-main">
                                <div className="my-professional-avatar">
                                  {professional.avatarData
                                    ? <img src={professional.avatarData} alt={`Foto de ${professional.tradeName}`} />
                                    : <span>{initials(professional.tradeName || professional.user.name)}</span>}
                                </div>
                                <div className="my-professional-info">
                                  <strong>{professional.tradeName || professional.user.name}</strong>
                                  <span>{professional.category || "Profissional"}</span>
                                  {(professional.city || professional.state) && (
                                    <span>{[professional.city, professional.state].filter(Boolean).join(" - ")}</span>
                                  )}
                                  <span className="my-professional-rating">
                                    {professional.averageRating !== null
                                      ? `★ ${professional.averageRating.toFixed(1)} · ${professional.reviewCount} avaliação(ões)`
                                      : "Ainda sem avaliações"}
                                  </span>
                                </div>
                              </div>

                              {professional.description && (
                                <p className="my-professional-description">{professional.description}</p>
                              )}

                              {professional.reviews.length > 0 && (
                                <div className="my-professional-reviews">
                                  {professional.reviews.slice(0, 2).map((review, index) => (
                                    <p key={`${interest.id}-review-${index}`}>
                                      <strong>{"★".repeat(review.rating)}</strong>
                                      {review.comment ? ` ${review.comment}` : " Avaliação sem comentário."}
                                    </p>
                                  ))}
                                </div>
                              )}

                              <div className="my-professional-actions" onClick={(event) => event.stopPropagation()}>
                                <button
                                  type="button"
                                  className="btn-secondary"
                                  onClick={() => setProfileProfessional(professional)}
                                >
                                  Ver perfil completo
                                </button>
                                {interest.status === "PENDING" ? (
                                  <button
                                    type="button"
                                    className="btn-primary"
                                    disabled={Boolean(busyAction)}
                                    onClick={() => requestProfessionalSelection(request, professional)}
                                  >
                                    {busyAction === `${request.id}:${professional.userId}`
                                      ? "Selecionando..."
                                      : "Escolher profissional"}
                                  </button>
                                ) : (
                                  <span className="my-interest-label">Interesse registrado</span>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
<div className="my-service-actions">
                      <button
                        type="button"
                        className="btn-secondary"
                        disabled={Boolean(busyAction)}
                        onClick={() => void deleteRequest(request)}
                      >
                        Excluir solicitação
                      </button>
                    </div>
                  </section>
                )}

{["IN_PROGRESS", "COMPLETED", "CANCELLED"].includes(request.status) && selected && (
                  <section className="my-service-selected">
                    <h3>Profissional escolhido</h3>
                    <div className="my-selected-professional">
                      <strong>{selected.tradeName || selected.user.name}</strong>
                      {selected.category && <span>{selected.category}</span>}
                      {selected.phone && (
                        <a href={`tel:${selected.phone.replace(/\D/g, "")}`}>
                          Telefone: {formatPhone(selected.phone)}
                        </a>
                      )}
                      {selected.professionalEmail && (
                        <a href={`mailto:${selected.professionalEmail}`}>
                          E-mail: {selected.professionalEmail}
                        </a>
                      )}
                    </div>
                    <p className="muted">Os contatos são exibidos somente após a escolha do profissional.</p>
                    <ServiceChat
                      requestId={request.id}
                      title="Conversa do serviço"
                    />
                    {request.status === "IN_PROGRESS" && (
                      <button
                        type="button"
                        className="btn-secondary"
                        disabled={Boolean(busyAction)}
                        onClick={() => void cancelRequest(request)}
                      >
                        {busyAction === request.id ? "Cancelando..." : "Cancelar atendimento"}
                      </button>
                    )}
                  </section>
                )}

                {request.status === "COMPLETED" && (
                  <div className="my-service-final">
                    <strong>Serviço concluído</strong>
                    {selected && <span>Profissional: {selected.tradeName || selected.user.name}</span>}
                  </div>
                )}

                {request.status === "CANCELLED" && (
                  <div className="my-service-final cancelled">
                    <strong>Solicitação cancelada</strong>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {profileProfessional && (
        <div
          className="service-modal-backdrop"
          onClick={() => setProfileProfessional(null)}
        >
          <section
            className="service-modal service-profile-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="professional-profile-title"
            onClick={(event) => event.stopPropagation()}
          >
            <button
              type="button"
              className="service-modal-close"
              aria-label="Fechar perfil"
              onClick={() => setProfileProfessional(null)}
            >
              ×
            </button>

            <div className="service-profile-header">
              <div className="my-professional-avatar service-profile-avatar">
                {profileProfessional.avatarData ? (
                  <img
                    src={profileProfessional.avatarData}
                    alt={`Foto de ${profileProfessional.tradeName || profileProfessional.user.name}`}
                  />
                ) : (
                  <span>{initials(profileProfessional.tradeName || profileProfessional.user.name)}</span>
                )}
              </div>
              <div>
                <span className="eyebrow">Perfil profissional</span>
                <h2 id="professional-profile-title">
                  {profileProfessional.tradeName || profileProfessional.user.name}
                </h2>
                <p>{profileProfessional.category || "Profissional"}</p>
                {(profileProfessional.city || profileProfessional.state) && (
                  <p>
                    {[profileProfessional.city, profileProfessional.state].filter(Boolean).join(" - ")}
                  </p>
                )}
              </div>
            </div>

            <div className="service-profile-content">
              <div>
                <h3>Sobre o profissional</h3>
                <p>
                  {profileProfessional.description || "Este profissional ainda não adicionou uma apresentação."}
                </p>
              </div>

              <div>
                <h3>Avaliações</h3>
                <p className="service-profile-rating">
                  {profileProfessional.averageRating !== null
                    ? `★ ${profileProfessional.averageRating.toFixed(1)} de 5 · ${profileProfessional.reviewCount} avaliação(ões)`
                    : "Este profissional ainda não recebeu avaliações."}
                </p>

                {profileProfessional.reviews.length > 0 ? (
                  <div className="service-profile-reviews">
                    {profileProfessional.reviews.map((review, index) => (
                      <article key={`${profileProfessional.userId}-profile-review-${index}`}>
                        <strong>{"★".repeat(review.rating)}</strong>
                        <p>{review.comment || "Avaliação sem comentário."}</p>
                        <span>{formatDate(review.createdAt)}</span>
                      </article>
                    ))}
                  </div>
                ) : (
                  <p className="muted">As avaliações aparecerão aqui quando estiverem disponíveis.</p>
                )}
              </div>
            </div>

            <div className="service-modal-actions">
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setProfileProfessional(null)}
              >
                Fechar perfil
              </button>
              {requests.some((request) =>
                request.status === "OPEN" &&
                request.interests.some((interest) =>
                  interest.professional.userId === profileProfessional.userId &&
                  interest.status === "PENDING"
                )
              ) && (
                <button
                  type="button"
                  className="btn-primary"
                  onClick={() => {
                    const request = requests.find((item) =>
                      item.status === "OPEN" &&
                      item.interests.some((interest) =>
                        interest.professional.userId === profileProfessional.userId &&
                        interest.status === "PENDING"
                      )
                    );
                    if (request) {
                      setProfileProfessional(null);
                      requestProfessionalSelection(request, profileProfessional);
                    }
                  }}
                >
                  Escolher profissional
                </button>
              )}
            </div>
          </section>
        </div>
      )}

      {professionalToConfirm && (
        <div
          className="service-modal-backdrop"
          onClick={() => {
            if (!busyAction) setProfessionalToConfirm(null);
          }}
        >
          <section
            className="service-modal service-confirm-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="confirm-professional-title"
            onClick={(event) => event.stopPropagation()}
          >
            <button
              type="button"
              className="service-modal-close"
              aria-label="Fechar confirmação"
              disabled={Boolean(busyAction)}
              onClick={() => setProfessionalToConfirm(null)}
            >
              ×
            </button>

            <span className="eyebrow">Confirmação</span>
            <h2 id="confirm-professional-title">Escolher este profissional?</h2>

            <div className="service-confirm-professional">
              <div className="my-professional-avatar">
                {professionalToConfirm.professional.avatarData ? (
                  <img
                    src={professionalToConfirm.professional.avatarData}
                    alt=""
                  />
                ) : (
                  <span>
                    {initials(
                      professionalToConfirm.professional.tradeName ||
                      professionalToConfirm.professional.user.name
                    )}
                  </span>
                )}
              </div>
              <div>
                <strong>
                  {professionalToConfirm.professional.tradeName ||
                    professionalToConfirm.professional.user.name}
                </strong>
                <span>{professionalToConfirm.professional.category || "Profissional"}</span>
              </div>
            </div>

            <p>
              Ao confirmar, este profissional será escolhido para o serviço.
              Os dados de contato serão liberados para ele e os demais interessados
              serão avisados de que a solicitação foi encerrada.
            </p>

            <div className="service-modal-actions">
              <button
                type="button"
                className="btn-secondary"
                disabled={Boolean(busyAction)}
                onClick={() => setProfessionalToConfirm(null)}
              >
                Voltar
              </button>
              <button
                type="button"
                className="btn-primary"
                disabled={Boolean(busyAction)}
                onClick={() => void selectProfessional(
                  professionalToConfirm.request,
                  professionalToConfirm.professional
                )}
              >
                {busyAction
                  ? "Confirmando..."
                  : "Confirmar escolha"}
              </button>
            </div>
          </section>
        </div>
      )}    </section>
  );
}
