"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useBodyScrollLock } from "@/lib/use-body-scroll-lock";
import { ApiError, api } from "@/lib/api";
import { useRouter } from "next/navigation";


type Professional = {
  userId: string;
  tradeName: string;
  category: string | null;
  serviceRegion: string | null;
  serviceRadius: number;
  description: string | null;
  avatarData: string | null;
  city: string | null;
  state: string | null;
  distanceKm?: number | null;
  searchRadiusKm?: number | null;
  rating: number;
  reviewCount: number;
  selectedPlan: "ESSENCIAL" | "PROFISSIONAL" | "PREMIUM";
};

type AvailabilityDateInterval = {
  id: string;
  startTime: string;
  endTime: string;
};

type AvailabilityDateOverride = {
  id: string;
  date: string;
  isAvailable: boolean;
  intervals: AvailabilityDateInterval[];
};
type Review = {
  rating: number;
  comment: string | null;
  createdAt: string;
  client: { name: string };
};

type GalleryPhoto = {
  id: string;
  data: string;
  createdAt: string;
};

type ProfessionalDetail = Professional & {
  reviews: Review[];
  photos: GalleryPhoto[];
  availabilityDates?: AvailabilityDateOverride[];
};

function localDateString() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

function formatAvailabilityDate(value: string) {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day).toLocaleDateString("pt-BR", {
    weekday: "long",
    day: "2-digit",
    month: "long",
  });
}
function formatAvailabilityDateShort(value: string) {
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(year, month - 1, day);
  const weekdays = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

  return `${String(day).padStart(2, "0")}/${String(month).padStart(2, "0")} ${weekdays[date.getDay()]}`;
}

function Stars({ value }: { value: number }) {
  return (
    <span className="catalog-stars" aria-label={`${value.toFixed(1)} de 5 estrelas`}>
      {Array.from({ length: 5 }, (_, index) => {
        const fill = Math.max(0, Math.min(1, value - index)) * 100;
        return (
          <span
            className="catalog-star"
            key={index}
            style={{
              background: `linear-gradient(90deg,#e9a817 ${fill}%,#d9e0df ${fill}%)`,
              WebkitBackgroundClip: "text",
              color: "transparent",
            }}
          >★</span>
        );
      })}
    </span>
  );
}


function InteractiveStars({
  value,
  onChange,
}: {
  value: number;
  onChange: (value: number) => void;
}) {
  const [hoverValue, setHoverValue] = useState<number | null>(null);
  const displayValue = hoverValue ?? value;

  return (
    <div
      className="catalog-rating-input"
      role="radiogroup"
      aria-label="Escolha sua avaliação"
      onMouseLeave={() => setHoverValue(null)}
    >
      {Array.from({ length: 5 }, (_, index) => {
        const fill = Math.max(0, Math.min(1, displayValue - index));

        return (
          <span className="catalog-rating-star" key={index}>
            <span
              className="catalog-rating-star-symbol"
              style={{
                background: `linear-gradient(90deg, #e9a817 ${fill * 100}%, #d9e0df ${fill * 100}%)`,
              }}
            >
              ★
            </span>
            <button
              type="button"
              className="catalog-rating-hit catalog-rating-hit-left"
              aria-label={`${index + 0.5} estrelas`}
              aria-checked={value === index + 0.5}
              role="radio"
              onMouseEnter={() => setHoverValue(index + 0.5)}
              onFocus={() => setHoverValue(index + 0.5)}
              onBlur={() => setHoverValue(null)}
              onClick={() => onChange(index + 0.5)}
            />
            <button
              type="button"
              className="catalog-rating-hit catalog-rating-hit-right"
              aria-label={`${index + 1} estrelas`}
              aria-checked={value === index + 1}
              role="radio"
              onMouseEnter={() => setHoverValue(index + 1)}
              onFocus={() => setHoverValue(index + 1)}
              onBlur={() => setHoverValue(null)}
              onClick={() => onChange(index + 1)}
            />
          </span>
        );
      })}
      <span className="catalog-rating-value">{displayValue.toFixed(1)}</span>
    </div>
  );
}
export default function ProcurarProfissionais() {
  const router = useRouter();
  const [professionals, setProfessionals] = useState<Professional[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<ProfessionalDetail | null>(null);
  const [selectedAvailabilityDate, setSelectedAvailabilityDate] = useState<string | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [rating, setRating] = useState("5");
  const [comment, setComment] = useState("");
  const [reviewError, setReviewError] = useState("");
  const [reviewSaving, setReviewSaving] = useState(false);
  const [userRole, setUserRole] = useState<string | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const autoOpenedRef = useRef(false);
  const [requestOpen, setRequestOpen] = useState(false);
  const [requestDescription, setRequestDescription] = useState("");
  const [requestContactPhone, setRequestContactPhone] = useState("");
  const [requestContactEmail, setRequestContactEmail] = useState("");
  const [requestCategory, setRequestCategory] = useState("ELÉTRICA");
  const [requestProperty, setRequestProperty] = useState("HOUSE");
  const [requestUrgency, setRequestUrgency] = useState("MEDIUM");
  const [requestSaving, setRequestSaving] = useState(false);
  const [requestError, setRequestError] = useState("");
  const [requestSuccess, setRequestSuccess] = useState("");

  useBodyScrollLock(Boolean(detailLoading || selected || requestOpen));


  async function loadProfessionals() {
    setLoading(true);
    try {
      const data = await api<Professional[]>("/professionals");
      setProfessionals(data);
    } catch {
      setProfessionals([]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadProfessionals();

    const refreshLocation = () => {
      void loadProfessionals();
    };

    window.addEventListener("tafeito:location-updated", refreshLocation);

    return () => {
      window.removeEventListener("tafeito:location-updated", refreshLocation);
    };
  }, []);
  useEffect(() => {
    let active = true;

    api<{ role: string }>("/auth/me")
      .then((user) => {
        if (active) setUserRole(user.role);
      })
      .catch(() => {
        if (active) setUserRole(null);
      })
      .finally(() => {
        if (active) setAuthChecked(true);
      });

    return () => {
      active = false;
    };
  }, []);




  useEffect(() => {
    if (!detailLoading && !selected) return;

    function handleEscape(event: KeyboardEvent) {
      if (event.key === "Escape") setSelected(null);
    }

    window.addEventListener("keydown", handleEscape);
    return () => window.removeEventListener("keydown", handleEscape);
  }, [detailLoading, selected]);
  const filtered = useMemo(() => {
    const term = search.trim().toLocaleLowerCase("pt-BR");
    if (!term) return professionals;
    return professionals.filter((item) =>
      [item.tradeName, item.category, item.serviceRegion, item.city, item.state]
        .some((value) => value?.toLocaleLowerCase("pt-BR").includes(term))
    );
  }, [professionals, search]);
  async function openProfessional(item: Professional) {
    let role = userRole;

    if (!authChecked) {
      try {
        const currentUser = await api<{ role: string }>("/auth/me");
        role = currentUser.role;
        setUserRole(role);
      } catch {
        role = null;
      }
      setAuthChecked(true);
    }

    if (role !== "CLIENT" && role !== "PROFESSIONAL") {
      router.push(
        `/entrar?next=${encodeURIComponent(`/profissionais?professional=${item.userId}`)}`
      );
      return;
    }

    setSelected(null);
    setDetailLoading(true);
    setReviewError("");
    try {
      const detail = await api<ProfessionalDetail>(`/professionals/${item.userId}`);
      const dates = (detail.availabilityDates ?? [])
        .filter((date) => date.date >= localDateString())
        .sort((a, b) => a.date.localeCompare(b.date));

      const firstDate = dates.find((date) => date.isAvailable) ?? dates[0];

      setSelectedAvailabilityDate(firstDate?.date ?? null);
      setSelected(detail);
    } catch {
      setReviewError("Não foi possível carregar os detalhes deste profissional.");
    } finally {
      setDetailLoading(false);
    }
  }


  useEffect(() => {
    if (!authChecked || loading || autoOpenedRef.current) return;

    const targetId = new URLSearchParams(window.location.search).get("professional");
    if (!targetId) return;

    const target = professionals.find((item) => item.userId === targetId);
    if (!target) return;

    if (userRole !== "CLIENT" && userRole !== "PROFESSIONAL") {
      autoOpenedRef.current = true;
      router.replace(
        `/entrar?next=${encodeURIComponent(`/profissionais?professional=${targetId}`)}`
      );
      return;
    }

    autoOpenedRef.current = true;
    router.replace("/profissionais");
    void openProfessional(target);
  }, [authChecked, loading, professionals, userRole, router]);
  async function submitReview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected) return;
    setReviewSaving(true);
    setReviewError("");
    try {
      await api(`/professionals/${selected.userId}/reviews`, {
        rating: Number(rating),
        comment,
      });
      const updated = await api<ProfessionalDetail>(`/professionals/${selected.userId}`);
      setSelected(updated);
      setComment("");
      await loadProfessionals();
    } catch (error) {
      setReviewError(error instanceof ApiError
        ? error.message
        : "Não foi possível enviar sua avaliação.");
    } finally {
      setReviewSaving(false);
    }
  }

  async function submitServiceRequest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setRequestError("");
    setRequestSuccess("");

    const phoneDigits = requestContactPhone.replace(/\D/g, "");
    const email = requestContactEmail.trim();

    if (!phoneDigits && !email) {
      setRequestError("Informe um telefone ou um e-mail para contato.");
      return;
    }

    if (phoneDigits && phoneDigits.length < 10) {
      setRequestError("Informe um telefone válido com DDD.");
      return;
    }

    setRequestSaving(true);

    try {
      await api("/service-requests", {
        description: requestDescription.trim(),
        contactPhone: requestContactPhone.trim(),
        contactEmail: email,
        category: requestCategory,
        propertyType: requestProperty,
        urgency: requestUrgency,
      });

      setRequestSuccess("Sua solicitação foi publicada com sucesso. Os profissionais já podem visualizá-la.");
      setRequestDescription("");
      setRequestContactPhone("");
      setRequestContactEmail("");
      setRequestCategory("ELÉTRICA");
      setRequestProperty("HOUSE");
      setRequestUrgency("MEDIUM");
    } catch (error) {
      setRequestError(
        error instanceof ApiError
          ? error.message
          : "Não foi possível publicar sua solicitação. Tente novamente."
      );
    } finally {
      setRequestSaving(false);
    }
  }
  return (
    <section className="section catalog-page">
<div className="catalog-search-row">
        <div className="catalog-search">
          <label htmlFor="professional-search">Buscar profissional</label>
          <input
            id="professional-search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Nome, serviço ou região..."
          />
        </div>
        {userRole === "CLIENT" && (
          <button
            type="button"
            className="btn-primary catalog-request-button"
            onClick={() => {
              setRequestError("");
              setRequestSuccess("");
              setRequestOpen(true);
            }}
          >
            Cadastrar serviço
          </button>
        )}
      </div>

      {loading ? (
        <div className="dashboard-card"><p>Carregando profissionais...</p></div>
      ) : filtered.length === 0 ? (
        <div className="dashboard-card catalog-empty">
          <h2>{professionals.length ? "Nenhum resultado encontrado" : "Ainda não há profissionais publicados"}</h2>
          <p>
            {professionals.length
              ? "Tente pesquisar por outro nome, especialidade ou região."
              : "Os profissionais aparecerão aqui assim que completarem e publicarem seus perfis."}
          </p>
        </div>
      ) : (
        <div className="catalog-grid">
          {filtered.map((item) => (
            <button
              type="button"
              className="catalog-card"
              key={item.userId}
              onClick={() => void openProfessional(item)}
            >
              <span className="catalog-card-avatar">
                {item.avatarData
                  ? <img src={item.avatarData} alt="" />
                  : <span>{item.tradeName.slice(0, 1).toUpperCase()}</span>}
              </span>
              <span className="catalog-card-content">
                <strong>{item.tradeName}</strong>
                <span className="catalog-category">{item.category || "Profissional"}</span>
                <span className="catalog-region">{item.serviceRegion}</span>
                <span className="catalog-radius">Raio de {item.serviceRadius} km</span>
                {item.distanceKm != null && (
                  <span className="catalog-radius">
                    A aproximadamente {item.distanceKm.toLocaleString("pt-BR", {
                      maximumFractionDigits: 1,
                    })} km de você
                  </span>
                )}

                <span className="catalog-rating">
                  {item.reviewCount > 0
                    ? <><Stars value={item.rating} /> <small>{item.rating.toFixed(1)} ({item.reviewCount})</small></>
                    : <small> ainda sem avaliações</small>}
                </span>
                <span className="catalog-card-link">Ver perfil <span aria-hidden="true">→</span></span>
              </span>
            </button>
          ))}
        </div>
      )}

      {requestOpen && (
        <div
          className="catalog-overlay service-request-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !requestSaving) {
              setRequestOpen(false);
            }
          }}
        >
          <section
            className="service-request-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="service-request-title"
          >
            <button
              className="catalog-close"
              type="button"
              onClick={() => setRequestOpen(false)}
              aria-label="Fechar"
              disabled={requestSaving}
            >
              ×
            </button>

            <div className="service-request-content">
              <span className="eyebrow">Encontre quem pode ajudar</span>
              <h2 id="service-request-title">Cadastrar serviço</h2>
              <p>Descreva o que precisa. Sua solicitação ficará disponível para os profissionais cadastrados.</p>

              <form className="service-request-form" onSubmit={submitServiceRequest}>
                <label htmlFor="request-description">Descrição do serviço</label>
                <textarea
                  id="request-description"
                  required
                  minLength={20}
                  maxLength={2000}
                  value={requestDescription}
                  onChange={(event) => setRequestDescription(event.target.value)}
                  placeholder="Conte o que precisa ser feito, os detalhes do problema e outras informações importantes..."
                />
                <small>{requestDescription.length}/2000 caracteres (mínimo de 20).</small>

                <label htmlFor="request-contact-phone">Telefone para contato</label>
                <input
                  id="request-contact-phone"
                  type="tel"
                  maxLength={30}
                  value={requestContactPhone}
                  onChange={(event) => setRequestContactPhone(event.target.value)}
                  placeholder="(00) 00000-0000"
                />

                <label htmlFor="request-contact-email">E-mail para contato</label>
                <input
                  id="request-contact-email"
                  type="email"
                  maxLength={254}
                  value={requestContactEmail}
                  onChange={(event) => setRequestContactEmail(event.target.value)}
                  placeholder="seuemail@exemplo.com"
                />
                <small>Informe pelo menos um dos contatos acima.</small>

                <label htmlFor="request-category">Categoria do serviço</label>
                <select
                  id="request-category"
                  value={requestCategory}
                  onChange={(event) => setRequestCategory(event.target.value)}
                  required
                >
                  <option value="ELÉTRICA">Elétrica</option>
                  <option value="ENCANAMENTO">Encanamento</option>
                  <option value="PINTURA">Pintura</option>
                  <option value="PEDREIRO">Pedreiro</option>
                  <option value="MARCENARIA">Marcenaria</option>
                  <option value="LIMPEZA">Limpeza</option>
                  <option value="AR-CONDICIONADO">Ar-condicionado</option>
                  <option value="OUTROS">Outros</option>
                </select>

                <label htmlFor="request-property">Tipo de imóvel</label>
                <select
                  id="request-property"
                  value={requestProperty}
                  onChange={(event) => setRequestProperty(event.target.value)}
                  required
                >
                  <option value="HOUSE">Casa</option>
                  <option value="BUILDING">Prédio / edifício</option>
                </select>

                <label htmlFor="request-urgency">Nível de urgência</label>
                <select
                  id="request-urgency"
                  value={requestUrgency}
                  onChange={(event) => setRequestUrgency(event.target.value)}
                  required
                >
                  <option value="LOW">Baixa - pode aguardar</option>
                  <option value="MEDIUM">Normal</option>
                  <option value="HIGH">Alta - preciso em breve</option>
                  <option value="EMERGENCY">Emergência - urgente</option>
                </select>

                {requestError && <p className="catalog-error">{requestError}</p>}
                {requestSuccess && <p className="service-request-success">{requestSuccess}</p>}

                <div className="service-request-actions">
                  <button
                    className="btn-secondary"
                    type="button"
                    disabled={requestSaving}
                    onClick={() => setRequestOpen(false)}
                  >
                    Fechar
                  </button>
                  <button
                    className="btn-primary"
                    type="submit"
                    disabled={
                      requestSaving ||
                      requestDescription.trim().length < 20 ||
                      (!requestContactPhone.trim() && !requestContactEmail.trim())
                    }
                  >
                    {requestSaving ? "Publicando..." : "Publicar solicitação"}
                  </button>
                </div>

                <small>Seus contatos serão exibidos somente ao profissional que você escolher.</small>
              </form>
            </div>
          </section>
        </div>
      )}
      {(detailLoading || selected) && (
        <div className="catalog-overlay" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setSelected(null);
        }}>
          <section className="catalog-detail" role="dialog" aria-modal="true" aria-label="Perfil profissional">
            <button className="catalog-close" type="button" onClick={() => setSelected(null)} aria-label="Fechar">×</button>
            <div className="catalog-detail-scroll">
            {detailLoading || !selected ? (
              <p>Carregando perfil...</p>
            ) : (
              <>
                <div className="catalog-detail-header">
                  <div className="catalog-detail-avatar">
                    {selected.avatarData
                      ? <img src={selected.avatarData} alt="" />
                      : selected.tradeName.slice(0, 1).toUpperCase()}
                  </div>
                  <div>
                    <span className="eyebrow">Perfil profissional</span>
                    <h2>{selected.tradeName}</h2>
                    <p>{selected.category}</p>
                    {selected.reviewCount > 0 ? (
                      <div className="catalog-rating"><Stars value={selected.rating} />
                        <small>{selected.rating.toFixed(1)} de 5 · {selected.reviewCount} avaliações</small>
                      </div>
                    ) : <small>Ainda sem avaliações</small>}
                  </div>
                </div>

                <div className="catalog-detail-section">
                  <h3>Sobre o profissional</h3>
                  <p>{selected.description || "Descrição não informada."}</p>
                </div>
                <div className="catalog-detail-section">
                  <h3>Área de atendimento</h3>
                  <p>{selected.serviceRegion || "Região não informada."}</p>
                  <p className="catalog-radius">Raio de atendimento: {selected.serviceRadius} km</p>
                  {(selected.city || selected.state) && <p>{[selected.city, selected.state].filter(Boolean).join(" - ")}</p>}
                </div>
                <div className="catalog-detail-section catalog-availability">
                  <h3>Disponibilidade para atendimento</h3>
                  <p>Selecione uma data para consultar a disponibilidade deste profissional.</p>

                  {(() => {
                    const dates = (selected.availabilityDates ?? [])
                      .filter((item) => item.date >= localDateString())
                      .sort((a, b) => a.date.localeCompare(b.date));

                    const chosen = dates.find(
                      (item) => item.date === selectedAvailabilityDate
                    );

                    return (
                      <>
                        {dates.length > 0 ? (
                          <div className="catalog-date-picker-list">
                            {dates.map((item) => (
                              <button
                                type="button"
                                key={item.id}
                                className={`catalog-date-choice${selectedAvailabilityDate === item.date ? " is-selected" : ""}${!item.isAvailable ? " is-unavailable" : ""}`}
                                aria-pressed={selectedAvailabilityDate === item.date}
                                onClick={() => setSelectedAvailabilityDate(item.date)}
                              >
                                <strong>{formatAvailabilityDateShort(item.date)}</strong>
                                <small>
                                  {item.isAvailable ? "Disponível" : "Indisponível"}
                                </small>
                              </button>
                            ))}
                          </div>
                        ) : (
                          <p>Este profissional ainda não cadastrou datas no calendário.</p>
                        )}

                        {chosen && (
                          <div className="catalog-date-selected">
                            <strong>{formatAvailabilityDate(chosen.date)}</strong>

                            <span className={chosen.isAvailable ? "catalog-date-available" : "catalog-date-unavailable"}>
                              {chosen.isAvailable
                                ? "Disponível para atendimento"
                                : "Indisponível nesta data"}
                            </span>

                            {chosen.isAvailable && selected.selectedPlan === "PREMIUM" && (
                              chosen.intervals?.length > 0 ? (
                                <div className="catalog-date-time-list">
                                  <strong>Horários disponíveis</strong>
                                  {chosen.intervals.map((interval) => (
                                    <span key={interval.id}>
                                      {interval.startTime} às {interval.endTime}
                                    </span>
                                  ))}
                                </div>
                              ) : (
                                <p>Horários ainda não informados.</p>
                              )
                            )}

                            {chosen.isAvailable && selected.selectedPlan === "PROFISSIONAL" && (
                              <p>
                                Entre em contato com o profissional para combinar o horário.
                              </p>
                            )}
                          </div>
                        )}
                      </>
                    );
                  })()}
                </div>                {selected.photos?.length > 0 && (
                  <div className="catalog-detail-section">
                    <h3>Fotos dos trabalhos</h3>
                    <div className="catalog-professional-gallery">
                      {selected.photos.map((photo) => (
                        <img
                          key={photo.id}
                          src={photo.data}
                          alt={`Trabalho realizado por ${selected.tradeName}`}
                          loading="lazy"
                        />
                      ))}
                    </div>
                  </div>
                )}

                <div className="catalog-contact">
                  <p>O contato será disponibilizado após a contratação pelo fluxo de solicitação de serviço.</p>
                </div>

                <div className="catalog-detail-section">
                  <h3>Avaliações de clientes</h3>
                  {selected.reviews.length ? selected.reviews.map((review, index) => (
                    <article className="catalog-review" key={`${review.createdAt}-${index}`}>
                      <strong>{review.client.name}</strong>
                      <Stars value={review.rating} />
                      <p>{review.comment || "Sem comentário."}</p>
                      <small>{new Date(review.createdAt).toLocaleDateString("pt-BR")}</small>
                    </article>
                  )) : <p>Este profissional ainda não recebeu avaliações.</p>}
                </div>

                {userRole === "CLIENT" ? (
<form className="catalog-review-form" onSubmit={submitReview}>
                  <h3>Avaliar profissional</h3>
                  <label>Sua nota</label>
                  <InteractiveStars
                    value={Number(rating)}
                    onChange={(value) => setRating(String(value))}
                  />
                  <label htmlFor="review-comment">Comentário (opcional)</label>
                  <textarea id="review-comment" maxLength={250} value={comment}
                    onChange={(event) => setComment(event.target.value)}
                    placeholder="Conte como foi sua experiência..." />
                  {reviewError && <p className="catalog-error">{reviewError}</p>}
                  <button className="btn-primary" type="submit" disabled={reviewSaving}>
                    {reviewSaving ? "Enviando..." : "Enviar avaliação"}
                  </button>
                  <small>É necessário entrar com uma conta de cliente para avaliar. Você pode atualizar sua avaliação depois.</small>
                </form>
) : (
  <p className="muted">
    Somente clientes autenticados podem avaliar profissionais.
  </p>
)}
              </>
            )}
            </div>
          </section>
        </div>
      )}
    </section>
  );
}
