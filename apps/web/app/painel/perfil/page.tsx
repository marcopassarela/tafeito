"use client";

import { useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import { useBodyScrollLock } from "@/lib/use-body-scroll-lock";
import { useRouter } from "next/navigation";
import { api, apiUpload, ApiError } from "@/lib/api";

type Profile = {
  tradeName: string;
  phone: string;
  professionalEmail: string | null;
  category: string | null;
  serviceRegion: string | null;
  street: string;
  postalCode: string;
  neighborhood: string;
  addressNumber: string;
  referencePoint: string;
  serviceRadius: number;
  description: string | null;
  avatarUrl: string | null;
  selectedPlan: "ESSENCIAL" | "PROFISSIONAL" | "PREMIUM";
  selectedPlanPriceCents: number;
};

type GalleryPhoto = {
  id: string;
  url: string;
  createdAt: string;
};

type DateInterval = {
  id: string;
  startTime: string;
  endTime: string;
};

type AvailabilityDate = {
  id: string;
  date: string;
  isAvailable: boolean;
  intervals: DateInterval[];
};

type GalleryResponse = {
  photos: GalleryPhoto[];
  limit: number;
};

type ProfileResponse = {
  name: string;
  email: string;
  profile: Partial<Profile>;
};

type Notice = {
  type: "success" | "error";
  title: string;
  message: string;
  fields?: string[];
};

const emptyProfile: Profile = {
  tradeName: "",
  phone: "",
  professionalEmail: "",
  category: "",
  serviceRegion: "",
  street: "",
  postalCode: "",
  neighborhood: "",
  addressNumber: "",
  referencePoint: "",
  serviceRadius: 50,
  description: "",
  avatarUrl: null,
  selectedPlan: "ESSENCIAL",
  selectedPlanPriceCents: 4990,
};

function digits(value: string) {
  return value.replace(/\D/g, "");
}

function formatPhone(value: string) {
  const d = digits(value).slice(0, 11);
  if (d.length <= 10) {
    return d
      .replace(/^(\d{2})(\d)/, "($1) $2")
      .replace(/(\d{4})(\d{1,4})$/, "$1-$2");
  }
  return d
    .replace(/^(\d{2})(\d)/, "($1) $2")
    .replace(/(\d{5})(\d{1,4})$/, "$1-$2");
}

function formatCep(value: string) {
  const d = digits(value).slice(0, 8);
  return d.length > 5 ? `${d.slice(0, 5)}-${d.slice(5)}` : d;
}

function characterCount(value: string) {
  return value.length;
}

async function compressProfessionalImage(
  file: File,
  variant: "avatar" | "gallery",
): Promise<Blob> {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
    throw new Error("Escolha uma imagem JPG, PNG ou WEBP.");
  }
  if (file.size > 12 * 1024 * 1024) {
    throw new Error("A imagem original deve ter no máximo 12 MB.");
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = objectUrl;
    await image.decode();

    const maxDimension = variant === "avatar" ? 900 : 1400;
    const scale = Math.min(1, maxDimension / Math.max(image.naturalWidth, image.naturalHeight));
    let width = Math.round(image.naturalWidth * scale);
    let height = Math.round(image.naturalHeight * scale);

    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Não foi possível processar a imagem.");

    for (let resize = 0; resize < 5; resize++) {
      canvas.width = width;
      canvas.height = height;
      context.clearRect(0, 0, width, height);
      context.drawImage(image, 0, 0, width, height);

      for (const quality of [0.84, 0.78, 0.70, 0.62, 0.54]) {
        const blob = await new Promise<Blob | null>((resolve) =>
          canvas.toBlob(resolve, "image/webp", quality),
        );
        if (blob && blob.size <= 1_400_000) return blob;
      }

      width = Math.round(width * 0.78);
      height = Math.round(height * 0.78);
    }

    throw new Error("Não foi possível reduzir a imagem. Escolha outra foto.");
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function isComplete(profile: Profile) {
  return Boolean(
    profile.tradeName.trim() &&
    digits(profile.phone).length >= 10 &&
    profile.professionalEmail?.trim() &&
    profile.category?.trim() &&
    profile.serviceRegion?.trim() &&
    (profile.street ?? "").trim() &&
    (profile.neighborhood ?? "").trim() &&
    digits(profile.postalCode ?? "").length === 8 &&
    (profile.referencePoint ?? "").trim() &&
    profile.serviceRadius >= 1 &&
    profile.description?.trim() &&
    profile.avatarUrl
  ) && characterCount(profile.description ?? "") <= 200;
}

export default function PerfilProfissional() {
  const router = useRouter();
  const [profile, setProfile] = useState<Profile>(emptyProfile);
  const [photos, setPhotos] = useState<GalleryPhoto[]>([]);
  const [dateExceptions, setDateExceptions] = useState<AvailabilityDate[]>([]);
  const [dateDraft, setDateDraft] = useState("");
  const [dateAvailable, setDateAvailable] = useState(true);
  const [dateIntervals, setDateIntervals] = useState<DateInterval[]>([]);
  const [dateSaving, setDateSaving] = useState(false);
  const [dateError, setDateError] = useState("");
  const [dateSuccess, setDateSuccess] = useState("");
  const [dateDeleting, setDateDeleting] = useState<string | null>(null);
  const [photoLimit, setPhotoLimit] = useState(3);
  const [photosLoading, setPhotosLoading] = useState(true);
  const [photoUploading, setPhotoUploading] = useState(false);
  const [photoDeletingId, setPhotoDeletingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [cepLoading, setCepLoading] = useState(false);
  const [accountName, setAccountName] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState<Notice | null>(null);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deleteIdentifier, setDeleteIdentifier] = useState("");
  const [deletePassword, setDeletePassword] = useState("");
  const [deleteError, setDeleteError] = useState("");
  const [deletingAccount, setDeletingAccount] = useState(false);

  useBodyScrollLock(deleteModalOpen);

  useEffect(() => {
    api<ProfileResponse>("/professional/profile")
      .then((data) => {
        setAccountName(data.name);
        setProfile({
          ...emptyProfile,
          ...data.profile,
          tradeName: data.profile.tradeName ?? "",
          phone: data.profile.phone ?? "",
          professionalEmail: data.profile.professionalEmail ?? "",
          category: data.profile.category ?? "",
          serviceRegion: data.profile.serviceRegion ?? "",
          street: data.profile.street ?? "",
          neighborhood: data.profile.neighborhood ?? "",
          postalCode: formatCep(data.profile.postalCode ?? ""),
          addressNumber: data.profile.addressNumber ?? "",
          referencePoint: data.profile.referencePoint ?? "",
          serviceRadius: data.profile.serviceRadius ?? 50,
          description: data.profile.description ?? "",
          avatarUrl: data.profile.avatarUrl ?? null,
          selectedPlan: data.profile.selectedPlan ?? "ESSENCIAL",
          selectedPlanPriceCents: data.profile.selectedPlanPriceCents ?? 4990,
        });
      })
      .catch((err: ApiError) => {
        if (err.status === 401) router.replace("/entrar");
        else setError(err.message);
      })
      .finally(() => setLoading(false));
  }, [router]);

  useEffect(() => {
    if (loading) return;

    api<GalleryResponse>("/professional/photos")
      .then((data) => {
        setPhotos(data.photos);
        setPhotoLimit(data.limit);
      })
      .catch((err: ApiError) => {
        if (err.status === 401) router.replace("/entrar");
        else setNotice({
          type: "error",
          title: "Galeria indisponível",
          message: err.message,
        });
      })
      .finally(() => setPhotosLoading(false));
  }, [loading, router]);

  useEffect(() => {
    if (loading || profile.selectedPlan === "ESSENCIAL") return;

    api<{ availabilityDates: AvailabilityDate[] }>("/professional/availability-dates")
      .then((data) => setDateExceptions(data.availabilityDates ?? []))
      .catch((err: ApiError) => {
        if (err.status === 401) router.replace("/entrar");
        else setDateError(err.message);
      });
  }, [loading, profile.selectedPlan, router]);

  function editDateException(item: AvailabilityDate) {
    setDateDraft(item.date);
    setDateAvailable(item.isAvailable);
    setDateIntervals(item.intervals?.length
      ? item.intervals.map((interval) => ({ ...interval }))
      : []);
    setDateError("");
    setDateSuccess("");
  }

  function addDateInterval() {
    setDateIntervals((current) => [
      ...current,
      {
        id: crypto.randomUUID(),
        startTime: "08:00",
        endTime: "12:00",
      },
    ]);
  }

  function updateDateInterval(
    id: string,
    field: "startTime" | "endTime",
    value: string,
  ) {
    setDateIntervals((current) =>
      current.map((item) => item.id === id ? { ...item, [field]: value } : item),
    );
  }

  async function saveDateException() {
    setDateError("");
    setDateSuccess("");

    if (!dateDraft) {
      setDateError("Selecione uma data.");
      return;
    }

    const intervals = profile.selectedPlan === "PREMIUM" && dateAvailable
      ? dateIntervals.map(({ startTime, endTime }) => ({ startTime, endTime }))
      : [];

    if (profile.selectedPlan === "PREMIUM" && dateAvailable && !intervals.length) {
      setDateError("Adicione pelo menos um horário para essa data.");
      return;
    }

    setDateSaving(true);

    try {
      const result = await api<{ availabilityDate: AvailabilityDate }>(
        "/professional/availability-dates",
        { date: dateDraft, isAvailable: dateAvailable, intervals },
        "PUT",
      );

      setDateExceptions((current) => [
        ...current.filter((item) => item.date !== dateDraft),
        result.availabilityDate,
      ].sort((a, b) => a.date.localeCompare(b.date)));

      setDateSuccess("Data salva no calendário.");
    } catch (err) {
      setDateError(err instanceof Error ? err.message : "Não foi possível salvar a data.");
    } finally {
      setDateSaving(false);
    }
  }

  async function removeDateException(date: string) {
    setDateDeleting(date);
    setDateError("");
    setDateSuccess("");

    try {
      await api(`/professional/availability-dates/${date}`, undefined, "DELETE");
      setDateExceptions((current) => current.filter((item) => item.date !== date));
      if (dateDraft === date) {
        setDateDraft("");
        setDateIntervals([]);
        setDateAvailable(true);
      }
      setDateSuccess("Data removida do calendário.");
    } catch (err) {
      setDateError(err instanceof Error ? err.message : "Não foi possível remover a exceção.");
    } finally {
      setDateDeleting(null);
    }
  }

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 2000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  function update(field: keyof Profile, value: string | number | null) {
    setProfile((current) => ({ ...current, [field]: value }));
    setError("");
  }

  async function handleCepChange(value: string) {
    const formatted = formatCep(value);
    update("postalCode", formatted);

    const cep = digits(formatted);
    if (cep.length !== 8) return;

    setCepLoading(true);
    try {
      const response = await fetch(`https://viacep.com.br/ws/${cep}/json/`);
      if (!response.ok) throw new Error("Não foi possível consultar o CEP.");

      const data = await response.json();
      if (data.erro) {
        setNotice({
          type: "error",
          title: "CEP não encontrado",
          message: "Confira o CEP digitado ou preencha o endereço manualmente.",
        });
        return;
      }

      setProfile((current) => ({
        ...current,
        street: data.logradouro || current.street,
        neighborhood: data.bairro || current.neighborhood,
      }));
    } catch {
      setNotice({
        type: "error",
        title: "Consulta indisponível",
        message: "Não foi possível buscar o CEP. Você pode preencher rua e bairro manualmente.",
      });
    } finally {
      setCepLoading(false);
    }
  }

  async function selectAvatar(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    try {
      const image = await compressProfessionalImage(file, "avatar");
      const result = await apiUpload<{ avatarUrl: string }>(
        "/professional/avatar",
        image,
        "PUT",
      );

      setProfile((current) => ({ ...current, avatarUrl: result.avatarUrl }));
      window.dispatchEvent(new Event("tafeito:profile-updated"));

      setNotice({
        type: "success",
        title: "Foto atualizada",
        message: "Sua foto profissional foi armazenada com segurança.",
      });
    } catch (err) {
      setNotice({
        type: "error",
        title: "Não foi possível atualizar",
        message: err instanceof Error ? err.message : "Tente novamente.",
      });
    }
  }

  function missingFields() {
    const missing: string[] = [];
    if (profile.tradeName.trim().length < 2) missing.push("Nome comercial");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(profile.professionalEmail ?? "")) missing.push("E-mail profissional válido");
    if (![10, 11].includes(digits(profile.phone).length)) missing.push("Telefone comercial válido");
    if (!profile.category?.trim()) missing.push("Categoria de atendimento");
    if (!profile.serviceRegion?.trim()) missing.push("Região de atendimento");
    if (!profile.street.trim()) missing.push("Rua");
    if (digits(profile.postalCode).length !== 8) missing.push("CEP válido");
    if (!profile.neighborhood.trim()) missing.push("Bairro");
    if (!profile.referencePoint.trim()) missing.push("Ponto de referência");
    if (!profile.description?.trim()) missing.push("Descrição do trabalho");
    if (characterCount(profile.description ?? "") > 200) missing.push("Descrição com até 200 caracteres");
    if (!profile.avatarUrl) missing.push("Foto profissional");
    if (!Number.isInteger(profile.serviceRadius) || profile.serviceRadius < 1 || profile.serviceRadius > 100) {
      missing.push("Raio de atendimento entre 1 e 100 km");
    }
    return missing;
  }

  async function uploadGalleryPhoto(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    if (photos.length >= photoLimit) {
      setNotice({
        type: "error",
        title: "Limite atingido",
        message: `Seu plano permite até ${photoLimit} fotos.`,
      });
      return;
    }

    setPhotoUploading(true);
    try {
      const data = await compressProfessionalImage(file, "gallery");
      const result = await apiUpload<{ photo: GalleryPhoto; limit: number }>(
        "/professional/photos",
        data
      );

      setPhotos((current) => [...current, result.photo]);
      setPhotoLimit(result.limit);
      setNotice({
        type: "success",
        title: "Foto adicionada",
        message: "A imagem já está na sua galeria profissional.",
      });
    } catch (err) {
      setNotice({
        type: "error",
        title: "Não foi possível adicionar",
        message: err instanceof ApiError || err instanceof Error
          ? err.message
          : "Tente novamente.",
      });
    } finally {
      setPhotoUploading(false);
    }
  }

  async function deleteGalleryPhoto(id: string) {
    setPhotoDeletingId(id);
    try {
      await api(`/professional/photos/${id}`, undefined, "DELETE");
      setPhotos((current) => current.filter((photo) => photo.id !== id));
      setNotice({
        type: "success",
        title: "Foto removida",
        message: "A imagem foi retirada da sua galeria.",
      });
    } catch (err) {
      setNotice({
        type: "error",
        title: "Não foi possível remover",
        message: err instanceof ApiError || err instanceof Error
          ? err.message
          : "Tente novamente.",
      });
    } finally {
      setPhotoDeletingId(null);
    }
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    const missing = missingFields();
    if (missing.length) {
      setNotice({
        type: "error",
        title: "Confira os campos obrigatórios",
        message: "Preencha ou corrija os seguintes campos:",
        fields: missing,
      });
      return;
    }

    setSaving(true);
    try {
      await api("/professional/profile", {
        tradeName: profile.tradeName,
        phone: digits(profile.phone),
        professionalEmail: profile.professionalEmail,
        category: profile.category,
        serviceRegion: profile.serviceRegion,
        street: profile.street,
        postalCode: digits(profile.postalCode),
        neighborhood: profile.neighborhood,
        addressNumber: profile.addressNumber,
        referencePoint: profile.referencePoint,
        serviceRadius: profile.serviceRadius,
        description: profile.description,
      }, "PUT");
      window.dispatchEvent(new Event("tafeito:profile-updated"));

      setNotice({
        type: "success",
        title: "Perfil atualizado!",
        message: "Suas informações foram salvas com sucesso.",
      });
    } catch (err) {
      setNotice({
        type: "error",
        title: "Não foi possível salvar",
        message: err instanceof Error ? err.message : "Tente novamente.",
      });
    } finally {
      setSaving(false);
    }
  }

  function closeDeleteModal() {
    if (deletingAccount) return;
    setDeleteModalOpen(false);
    setDeleteIdentifier("");
    setDeletePassword("");
    setDeleteError("");
  }

  async function deleteAccount(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setDeleteError("");

    if (!deleteIdentifier.trim() || !deletePassword) {
      setDeleteError("Informe seu CPF, CNPJ ou e-mail e sua senha.");
      return;
    }

    setDeletingAccount(true);
    try {
      await api("/professional/account/delete", {
        identifier: deleteIdentifier.trim(),
        password: deletePassword,
      });

      setDeleteModalOpen(false);
      setDeleteIdentifier("");
      setDeletePassword("");
      router.replace("/entrar");
      router.refresh();
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : "Não foi possível excluir a conta. Tente novamente.");
    } finally {
      setDeletingAccount(false);
    }
  }

  if (loading) {
    return <div className="dashboard-card"><p>Carregando perfil...</p></div>;
  }

  const complete = isComplete(profile);

  return (
    <section className="profile-page">
      {deleteModalOpen && (
        <div className="account-delete-backdrop">
          <section
            className="account-delete-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="account-delete-title"
          >
            <button
              type="button"
              className="account-delete-close"
              onClick={closeDeleteModal}
              disabled={deletingAccount}
              aria-label="Fechar"
            >
              ×
            </button>

            <span className="eyebrow">Ação permanente</span>
            <h2 id="account-delete-title">Excluir conta profissional</h2>
            <p>
              Para confirmar, informe o CPF, CNPJ ou e-mail cadastrado e sua senha.
            </p>

            <div className="account-delete-warning">
              <strong>Atenção: esta ação não pode ser desfeita.</strong>
              <p>
                Seu perfil profissional, foto, avaliações, dados vinculados e acesso
                à conta serão excluídos permanentemente.
              </p>
              <p>
                A cobrança mensal ainda não está habilitada. Portanto, esta ação
                exclui sua conta, mas não cancela pagamentos em serviços externos.
              </p>
            </div>

            <form onSubmit={deleteAccount}>
              <label htmlFor="delete-identifier">CPF, CNPJ ou e-mail cadastrado</label>
              <input
                id="delete-identifier"
                type="text"
                autoComplete="username"
                value={deleteIdentifier}
                onChange={(event) => setDeleteIdentifier(event.target.value)}
                placeholder="Informe seu documento ou e-mail"
                required
                disabled={deletingAccount}
              />

              <label htmlFor="delete-password">Senha da conta</label>
              <input
                id="delete-password"
                type="password"
                autoComplete="current-password"
                value={deletePassword}
                onChange={(event) => setDeletePassword(event.target.value)}
                placeholder="Digite sua senha"
                required
                disabled={deletingAccount}
              />

              {deleteError && (
                <p className="account-delete-error" role="alert">{deleteError}</p>
              )}

              <div className="account-delete-actions">
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={closeDeleteModal}
                  disabled={deletingAccount}
                >
                  Voltar
                </button>
                <button
                  type="submit"
                  className="account-delete-confirm"
                  disabled={deletingAccount}
                >
                  {deletingAccount ? "Excluindo..." : "Excluir definitivamente"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
      {notice && (
        <div className="profile-notice-backdrop" role="presentation">
          <div className={`profile-notice ${notice.type}`} role="alert" aria-live="assertive">
            <strong>{notice.title}</strong>
            <p>{notice.message}</p>
            {notice.fields && (
              <ul>
                {notice.fields.map((field) => <li key={field}>{field}</li>)}
              </ul>
            )}
          </div>
        </div>
      )}

      <div className="profile-page-heading">
        <div>
          <span className="eyebrow">Área profissional</span>
          <h1>Meu perfil profissional</h1>
          <p>Olá, {profile.tradeName || accountName}. Apresente seu trabalho e ajude clientes a conhecer seus serviços.</p>
        </div>
      </div>

      <section className="dashboard-card" aria-label="Minha assinatura" style={{ marginBottom: "24px" }}>
        <div className="profile-page-heading">
          <div>
            <span className="eyebrow">Minha assinatura</span>
            <h2>
              {profile.selectedPlan === "ESSENCIAL"
                ? "Plano Essencial"
                : profile.selectedPlan === "PROFISSIONAL"
                  ? "Plano Profissional"
                  : "Plano Premium"}
            </h2>
            <p>
              {new Intl.NumberFormat("pt-BR", {
                style: "currency",
                currency: "BRL",
              }).format(profile.selectedPlanPriceCents / 100)}
              {" / mês"}
            </p>
          </div>
          <span className="status-dot complete" />
        </div>
        <p className="muted">
          Plano selecionado no cadastro. A cobrança mensal ainda não está
          habilitada e nenhuma assinatura paga está ativa.
        </p>
        <div className="subscription-actions">
          <a href="/precos" className="btn-secondary">
            Consultar planos
          </a>
          <button
            type="button"
            className="account-delete-open"
            onClick={() => {
              setDeleteError("");
              setDeleteModalOpen(true);
            }}
          >
            Cancelar assinatura e excluir conta
          </button>
        </div>
      </section>
      <div className="profile-status">
        <span className={complete ? "status-dot complete" : "status-dot"} />
        <div>
          <strong>{complete ? "Perfil completo" : "Perfil em preenchimento"}</strong>
          <p>{complete
             ? "Suas informações estão preenchidas."
            : "Preencha os campos obrigatórios e adicione sua foto."}</p>
        </div>
      </div>

      <form className="profile-form dashboard-card" onSubmit={save} noValidate>
        <div className="avatar-editor">
          <div className="avatar-preview">
            {profile.avatarUrl
              ? <img src={profile.avatarUrl} alt="Foto do profissional" />
              : <span>Foto</span>}
          </div>
          <div>
            <strong>Foto profissional</strong>
            <p>Escolha uma imagem JPG, PNG ou WEBP de até 2 MB.</p>
            <label className="btn-secondary avatar-upload">
              Escolher foto
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={selectAvatar}
              />
            </label>
          </div>
        </div>

        <section className="professional-gallery">
          <div className="professional-gallery-heading">
            <div>
              <h3>Galeria de trabalhos</h3>
              <p>Mostre fotos dos seus serviços já realizados.</p>
            </div>
            <strong>{photos.length}/{photoLimit}</strong>
          </div>

          <div className="professional-gallery-upload">
            <label className={`btn-secondary avatar-upload ${photoUploading || photosLoading || photos.length >= photoLimit ? "is-disabled" : ""}`}>
              {photoUploading ? "Enviando foto..." : "Adicionar foto"}
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={uploadGalleryPhoto}
                disabled={photoUploading || photosLoading || photos.length >= photoLimit}
              />
            </label>
            <small>
              {photosLoading
                ? "Carregando galeria..."
                : photos.length >= photoLimit
                  ? "Limite do seu plano atingido."
                  : `Você ainda pode adicionar ${photoLimit - photos.length} foto(s). JPG, PNG ou WEBP.`}
            </small>
          </div>

          {photos.length > 0 && (
            <div className="professional-gallery-grid">
              {photos.map((photo) => (
                <div className="professional-gallery-item" key={photo.id}>
                  <img src={photo.url} alt="Trabalho realizado pelo profissional" loading="lazy" />
                  <button
                    type="button"
                    className="professional-gallery-remove"
                    onClick={() => void deleteGalleryPhoto(photo.id)}
                    disabled={photoDeletingId === photo.id}
                    aria-label="Remover foto"
                  >
                    {photoDeletingId === photo.id ? "..." : "Remover"}
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="profile-availability profile-full">
          <div className="profile-availability-heading">
            <div>
              <span className="eyebrow">Agenda de atendimento</span>
              <h3>Calendário de disponibilidade</h3>
              <p>Cadastre individualmente as datas em que poderá ou não atender.</p>
            </div>
            <span className="profile-availability-plan">
              {profile.selectedPlan === "PREMIUM"
                ? "Premium"
                : profile.selectedPlan === "PROFISSIONAL"
                  ? "Profissional"
                  : "Essencial"}
            </span>
          </div>

          {profile.selectedPlan === "ESSENCIAL" ? (
            <div className="profile-availability-locked">
              <strong>Calendário disponível nos planos superiores</strong>
              <p>
                No Profissional você cadastra datas disponíveis.
                No Premium também informa os horários de atendimento.
              </p>
              <a className="btn-secondary" href="/precos">
                Conhecer os planos
              </a>
            </div>
          ) : (
            <><div className="profile-date-exceptions">
                <div>
                  <h4>Exceções para datas específicas</h4>
                  <p>
                    Altere sua disponibilidade em uma data sem modificar os dias da semana.
                    Quando não houver exceção, vale sua disponibilidade semanal.
                  </p>
                </div>

                <label className="field-label">
                  Data
                  <input
                    className="input"
                    type="date"
                    value={dateDraft}
                    min={new Date().toLocaleDateString("en-CA")}
                    onChange={(event) => {
                      setDateDraft(event.target.value);
                      setDateError("");
                      setDateSuccess("");
                      const existing = dateExceptions.find(
                        (item) => item.date === event.target.value,
                      );
                      setDateAvailable(existing?.isAvailable ?? true);
                      setDateIntervals(existing?.intervals?.map((item) => ({ ...item })) ?? []);
                    }}
                  />
                </label>

                <div className="profile-date-status">
                  <button
                    type="button"
                    className={dateAvailable ? "is-selected" : ""}
                    aria-pressed={dateAvailable}
                    onClick={() => setDateAvailable(true)}
                  >
                    Disponível
                  </button>
                  <button
                    type="button"
                    className={!dateAvailable ? "is-selected" : ""}
                    aria-pressed={!dateAvailable}
                    onClick={() => {
                      setDateAvailable(false);
                      setDateIntervals([]);
                    }}
                  >
                    Indisponível
                  </button>
                </div>

                {profile.selectedPlan === "PREMIUM" && dateAvailable && (
                  <div className="profile-availability-times">
                    <strong>Horários desta data</strong>
                    {dateIntervals.map((interval) => (
                      <div className="profile-availability-time-row" key={interval.id}>
                        <label>
                          <span>Das</span>
                          <input
                            type="time"
                            value={interval.startTime}
                            onChange={(event) => updateDateInterval(interval.id, "startTime", event.target.value)}
                          />
                        </label>
                        <label>
                          <span>Às</span>
                          <input
                            type="time"
                            value={interval.endTime}
                            onChange={(event) => updateDateInterval(interval.id, "endTime", event.target.value)}
                          />
                        </label>
                        <button
                          type="button"
                          className="profile-availability-remove"
                          onClick={() => setDateIntervals((current) => current.filter((item) => item.id !== interval.id))}
                        >
                          Remover
                        </button>
                      </div>
                    ))}
                    <button type="button" className="profile-availability-add" onClick={addDateInterval}>
                      + Adicionar horário
                    </button>
                  </div>
                )}

                {profile.selectedPlan === "PROFISSIONAL" && (
                  <p className="profile-availability-hint">
                    No plano Profissional, a exceção indica apenas se você estará disponível ou indisponível nessa data.
                  </p>
                )}

                {dateError && <p className="form-error" role="alert">{dateError}</p>}
                {dateSuccess && <p className="profile-availability-success" role="status">{dateSuccess}</p>}

                <button
                  type="button"
                  className="btn-primary"
                  disabled={dateSaving || !dateDraft}
                  onClick={() => void saveDateException()}
                >
                  {dateSaving ? "Salvando..." : "Salvar data"}
                </button>

                {dateExceptions.length > 0 && (
                  <div className="profile-date-list">
                    <strong>Datas configuradas</strong>
                    {dateExceptions.map((item) => (
                      <div className="profile-date-item" key={item.id}>
                        <div>
                          <strong>{new Date(`${item.date}T12:00:00`).toLocaleDateString("pt-BR")}</strong>
                          <span>{item.isAvailable ? "Disponível" : "Indisponível"}</span>
                          {item.isAvailable && item.intervals?.length > 0 && (
                            <small>{item.intervals.map((interval) => `${interval.startTime} às ${interval.endTime}`).join(" · ")}</small>
                          )}
                        </div>
                        <div>
                          <button type="button" onClick={() => editDateException(item)}>
                            Editar
                          </button>
                          <button
                            type="button"
                            disabled={dateDeleting === item.date}
                            onClick={() => void removeDateException(item.date)}
                          >
                            {dateDeleting === item.date ? "Removendo..." : "Remover data"}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </section>

        <div className="profile-fields">
          <label className="field-label">
            Nome comercial
            <input className="input" required minLength={2} maxLength={120}
              value={profile.tradeName}
              onChange={(e) => update("tradeName", e.target.value)} />
          </label>

          <label className="field-label">
            E-mail profissional
            <input className="input" type="email" required maxLength={160}
              value={profile.professionalEmail ?? ""}
              onChange={(e) => update("professionalEmail", e.target.value)} />
          </label>

          <label className="field-label">
            Telefone comercial
            <input className="input" type="tel" required
              placeholder="(00) 00000-0000" maxLength={15}
              value={formatPhone(profile.phone)}
              onChange={(e) => update("phone", formatPhone(e.target.value))} />
          </label>

          <label className="field-label">
            Categoria de atendimento
            <input className="input" required maxLength={80}
              placeholder="Ex.: Eletricista, encanador, pintor..."
              value={profile.category ?? ""}
              onChange={(e) => update("category", e.target.value)} />
          </label>

          <label className="field-label profile-full">
             Região de atendimento
            <input className="input" required maxLength={160}
               placeholder="Ex.: Tubarão, Capivari de Baixo e região"
              value={profile.serviceRegion ?? ""}
              onChange={(e) => update("serviceRegion", e.target.value)} />
          </label>

          <div className="field-label profile-full profile-radius">
            <label htmlFor="service-radius">Raio de atendimento: {profile.serviceRadius} km</label>
            <input id="service-radius" className="profile-radius-slider"
              type="range" min={1} max={100} step={1}
              value={profile.serviceRadius}
              onChange={(e) => update("serviceRadius", Number(e.target.value))} />
             <span className="muted">Defina a distância máxima em que você atende.</span>
          </div>

          <div className="profile-full profile-address-heading">
            <strong>Endereço para cadastro</strong>
             <p>Essas informações são privadas e não aparecem no catálogo público.</p>
          </div>

          <label className="field-label">
            CEP
            <input className="input" required inputMode="numeric"
              placeholder="00000-000" maxLength={9}
              value={profile.postalCode}
              onChange={(e) => void handleCepChange(e.target.value)} />
            {cepLoading && <span className="muted">Consultando CEP...</span>}
          </label>

          <label className="field-label">
            Rua
            <input className="input" required maxLength={160}
              placeholder="Nome da rua"
              value={profile.street}
              onChange={(e) => update("street", e.target.value)} />
          </label>

          <label className="field-label">
            Bairro
            <input className="input" required maxLength={100}
              placeholder="Nome do bairro"
              value={profile.neighborhood}
              onChange={(e) => update("neighborhood", e.target.value)} />
          </label>

          <label className="field-label">
            Número (opcional)
            <input className="input" maxLength={20}
              placeholder="Número"
              value={profile.addressNumber}
              onChange={(e) => update("addressNumber", e.target.value)} />
          </label>

          <label className="field-label profile-full">
            Ponto de referência
            <input className="input" required maxLength={200}
              placeholder="Ex.: Próximo à praça, em frente ao mercado..."
              value={profile.referencePoint}
              onChange={(e) => update("referencePoint", e.target.value)} />
          </label>

          <label className="field-label profile-full">
            Sobre seu trabalho
            <textarea className="input profile-description" required
              maxLength={200} rows={6}
              placeholder="Conte um pouco sobre sua experiência, seus serviços e diferenciais..."
              value={profile.description ?? ""}
              onChange={(e) => update("description", e.target.value)} />
            <span className="word-counter">
              {characterCount(profile.description ?? "")}/200 caracteres
            </span>
          </label>
        </div>

        {error && <div className="form-error" role="alert">{error}</div>}

        <div className="profile-form-footer">
           <span className="muted">Suas alterações só serão aplicadas após salvar.</span>
          <button className="btn-primary" type="submit" disabled={saving || cepLoading}>
            {saving ? "Salvando..." : "Salvar perfil"}
          </button>
        </div>
      </form>
    </section>
  );
}