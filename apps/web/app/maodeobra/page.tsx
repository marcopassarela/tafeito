"use client";

import { useEffect, useState } from "react";
import { useBodyScrollLock } from "@/lib/use-body-scroll-lock";
import { ApiError, api } from "@/lib/api";
import { ServiceChat } from "@/components/service-chat";

type ServiceRequest = {
  id: string;
  description: string;
  category: string;
  propertyType: "HOUSE" | "BUILDING";
  urgency: "LOW" | "MEDIUM" | "HIGH" | "EMERGENCY";
  status: "OPEN" | "IN_PROGRESS" | "COMPLETED" | "CANCELLED";
  selectedProfessionalId: string | null;
  createdAt: string;
  interestCount: number;
  hasInterest: boolean;
};

type ServiceDetails = {
  id: string;
  description: string;
  contactPhone: string | null;
  contactEmail: string | null;
  category: string;
  propertyType: "HOUSE" | "BUILDING";
  urgency: "LOW" | "MEDIUM" | "HIGH" | "EMERGENCY";
  status: "IN_PROGRESS" | "COMPLETED" | "CANCELLED";
  selectedAt: string | null;
  createdAt: string;
  client: { name: string };
};

const urgencyLabels: Record<ServiceRequest["urgency"], string> = {
  LOW: "Baixa",
  MEDIUM: "Normal",
  HIGH: "Alta",
  EMERGENCY: "Emergência",
};

const propertyLabels: Record<ServiceRequest["propertyType"], string> = {
  HOUSE: "Casa",
  BUILDING: "Prédio / edifício",
};

const statusLabels: Record<ServiceRequest["status"], string> = {
  OPEN: "Aberto",
  IN_PROGRESS: "Em atendimento",
  COMPLETED: "Concluído",
  CANCELLED: "Cancelado",
};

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

export default function MaoDeObra() {
  const [requests, setRequests] = useState<ServiceRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState("");

  const [selectedRequest, setSelectedRequest] = useState<ServiceRequest | null>(null);
  const [details, setDetails] = useState<ServiceDetails | null>(null);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [detailsError, setDetailsError] = useState("");

  useBodyScrollLock(Boolean(selectedRequest));

  useEffect(() => {
    let active = true;
    let requestVersion = 0;

    async function loadRequests() {
      const currentVersion = ++requestVersion;

      try {
        const data = await api<ServiceRequest[]>("/service-requests");

        if (!active || currentVersion !== requestVersion) return;

        setRequests(data.filter((request) => request.status === "OPEN"));
        setError("");
      } catch (err) {
        if (!active || currentVersion !== requestVersion) return;

        setRequests([]);
        setError(
          err instanceof ApiError
            ? err.message
            : "Não foi possível carregar as solicitações."
        );
      } finally {
        if (active && currentVersion === requestVersion) {
          setLoading(false);
        }
      }
    }

    function refreshWhenVisible() {
      if (document.visibilityState !== "visible") return;

      setRequests([]);
      setLoading(true);
      void loadRequests();
    }

    void loadRequests();

    window.addEventListener("focus", refreshWhenVisible);
    document.addEventListener("visibilitychange", refreshWhenVisible);

    return () => {
      active = false;
      window.removeEventListener("focus", refreshWhenVisible);
      document.removeEventListener("visibilitychange", refreshWhenVisible);
    };
  }, []);
  async function showInterest(request: ServiceRequest) {
    if (busyId || request.hasInterest || request.status !== "OPEN") return;

    setBusyId(request.id);
    setNotice("");
    setError("");

    try {
      const result = await api<{ ok: boolean; message: string }>(
        `/service-requests/${request.id}/interests`,
        {},
        "POST"
      );

      setRequests((current) =>
        current.map((item) =>
          item.id === request.id
            ? {
                ...item,
                hasInterest: true,
                interestCount: item.interestCount + 1,
              }
            : item
        )
      );
      setNotice(result.message || "Interesse registrado com sucesso.");
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Não foi possível registrar seu interesse."
      );
    } finally {
      setBusyId(null);
    }
  }

  async function openRequest(request: ServiceRequest) {
    setSelectedRequest(request);
    setDetails(null);
    setDetailsError("");
    setNotice("");

    if (request.status === "OPEN") return;

    setDetailsLoading(true);
    try {
      const result = await api<ServiceDetails>(
        `/service-requests/${request.id}/details`
      );
      setDetails(result);
    } catch (err) {
      setDetailsError(
        err instanceof Error
          ? err.message
          : "Não foi possível carregar os detalhes do serviço."
      );
    } finally {
      setDetailsLoading(false);
    }
  }

  async function completeRequest() {
    if (
      !selectedRequest ||
      selectedRequest.status !== "IN_PROGRESS" ||
      selectedRequest.selectedProfessionalId === null ||
      busyId
    ) {
      return;
    }

    setBusyId(selectedRequest.id);
    setError("");
    setNotice("");

    try {
      const result = await api<{ ok: boolean; message: string }>(
        `/service-requests/${selectedRequest.id}/status`,
        { status: "COMPLETED" },
        "PATCH"
      );

      setRequests((current) =>
        current.map((item) =>
          item.id === selectedRequest.id
            ? { ...item, status: "COMPLETED" }
            : item
        )
      );

      setSelectedRequest((current) =>
        current ? { ...current, status: "COMPLETED" } : current
      );
      setDetails((current) =>
        current ? { ...current, status: "COMPLETED" } : current
      );
      setNotice(result.message || "Serviço marcado como concluído.");
    } catch (err) {
      setDetailsError(
        err instanceof Error
          ? err.message
          : "Não foi possível concluir o serviço."
      );
    } finally {
      setBusyId(null);
    }
  }

  function closeDetails() {
    if (busyId) return;
    setSelectedRequest(null);
    setDetails(null);
    setDetailsError("");
  }

  return (
    <section className="section service-board">
      <div className="section-heading">
        <div>
          <span className="eyebrow">Oportunidades de serviço</span>
          <h1>Mão de obra</h1>
          <p>
            Consulte as solicitações, abra os detalhes e acompanhe os serviços
            que foram atribuídos a você.
          </p>
        </div>
      </div>

      {error && (
        <div className="dashboard-card" role="alert">
          <p>{error}</p>
        </div>
      )}

      {notice && !selectedRequest && (
        <div className="service-request-success" role="status">
          {notice}
        </div>
      )}

      {loading ? (
        <div className="dashboard-card">
          <p>Carregando solicitações...</p>
        </div>
      ) : requests.length === 0 ? (
        <div className="dashboard-card">
          <h2>Nenhuma solicitação publicada</h2>
          <p>
            Assim que os clientes cadastrarem novos serviços,
            eles aparecerão nesta área.
          </p>
        </div>
      ) : (
        <>
          <p className="service-board-count">
            {requests.length}{" "}
            {requests.length === 1
              ? "serviço disponível"
              : "serviços disponíveis"}
          </p>

          <div className="service-request-grid">
            {requests.map((request) => (
              <article
                className="dashboard-card service-request-card"
                key={request.id}
                onClick={() => void openRequest(request)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    void openRequest(request);
                  }
                }}
                role="button"
                tabIndex={0}
                aria-label={`Abrir serviço: ${request.category}`}
              >
                <div className="service-request-card-heading">
                  <span className="service-request-category">
                    {request.category}
                  </span>
                  <span
                    className={`service-request-urgency urgency-${request.urgency.toLowerCase()}`}
                  >
                    {urgencyLabels[request.urgency]}
                  </span>
                </div>

                <p className="service-request-description">
                  {request.description}
                </p>

                <div className="service-request-meta">
                  <span>{propertyLabels[request.propertyType]}</span>
                  <span>
                    Publicado em{" "}
                    {new Date(request.createdAt).toLocaleDateString("pt-BR")}
                  </span>
                </div>

                <div className="service-request-meta">
                  <span>{statusLabels[request.status]}</span>
                  <span>
                    {request.interestCount}{" "}
                    {request.interestCount === 1
                      ? "profissional interessado"
                      : "profissionais interessados"}
                  </span>
                </div>

                <div
                  className="service-request-actions"
                  onClick={(event) => event.stopPropagation()}
                  onKeyDown={(event) => event.stopPropagation()}
                >
                  <button
                    type="button"
                    onClick={() => void openRequest(request)}
                  >
                    Ver detalhes
                  </button>

                  {request.status === "OPEN" && (
                    <button
                      className="service-request-interest"
                      type="button"
                      onClick={() => void showInterest(request)}
                      disabled={request.hasInterest || busyId !== null}
                    >
                      {request.hasInterest
                        ? "Interesse enviado"
                        : busyId === request.id
                          ? "Enviando..."
                          : "Tenho interesse"}
                    </button>
                  )}
                </div>
              </article>
            ))}
          </div>
        </>
      )}

      {selectedRequest && (
        <div
          className="service-modal-backdrop"
          onClick={closeDetails}
        >
          <section
            className="service-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="professional-service-title"
            onClick={(event) => event.stopPropagation()}
          >
            <button
              type="button"
              className="service-modal-close"
              aria-label="Fechar detalhes"
              disabled={Boolean(busyId)}
              onClick={closeDetails}
            >
              &times;
            </button>

            <span className="eyebrow">Detalhes da solicitação</span>
            <h2 id="professional-service-title">
              {selectedRequest.category}
            </h2>

            <p>{selectedRequest.description}</p>

            <div className="service-request-meta">
              <span>
                {propertyLabels[selectedRequest.propertyType]}
              </span>
              <span>
                Urgência: {urgencyLabels[selectedRequest.urgency]}
              </span>
            </div>

            <p>
              <strong>Status:</strong>{" "}
              {statusLabels[selectedRequest.status]}
            </p>

            {detailsLoading && <p>Carregando dados do serviço...</p>}

            {detailsError && (
              <p role="alert">{detailsError}</p>
            )}

            {details && (
              <div className="service-confirm-professional">
                <div>
                  <strong>Cliente: {details.client.name}</strong>
                  {details.contactPhone && (
                    <p>Telefone: {formatPhone(details.contactPhone)}</p>
                  )}
                  {details.contactEmail && (
                    <p>E-mail: {details.contactEmail}</p>
                  )}
                </div>
              </div>
            )}
            {selectedRequest.status !== "OPEN" &&
              selectedRequest.selectedProfessionalId && (
                <div className="service-modal-actions service-modal-actions-start">
                  <ServiceChat
                    requestId={selectedRequest.id}
                    title="Conversa do serviço"
                  />

                  {selectedRequest.status === "IN_PROGRESS" && (
                    <button
                      type="button"
                      className="btn-primary"
                      disabled={Boolean(busyId) || detailsLoading}
                      onClick={() => void completeRequest()}
                    >
                      {busyId === selectedRequest.id
                        ? "Concluindo..."
                        : "Concluir serviço"}
                    </button>
                  )}
                </div>
              )}            {selectedRequest.status === "COMPLETED" && (
              <p className="service-request-success" role="status">
                Este serviço já foi concluído.
              </p>
            )}
          </section>
        </div>
      )}
    </section>
  );
}