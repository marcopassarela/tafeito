"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useBodyScrollLock } from "@/lib/use-body-scroll-lock";
import { api } from "@/lib/api";

type CurrentUser = {
  id: string;
  name: string;
  role: string;
};

const publicLinks = [
  { href: "/", label: "Início" },
  { href: "/precos", label: "Preços" },
  { href: "/cadastro", label: "Sou profissional" },
  { href: "/profissionais", label: "Procurar profissionais" },
  { href: "/entrar", label: "Login" },
];

const professionalLinks = [
  { href: "/", label: "Início" },
  { href: "/maodeobra", label: "Mão de obra" },
  { href: "/meus-atendimentos", label: "Meus atendimentos" },
  { href: "/painel/perfil", label: "Meu perfil profissional" },
];
const clientLinks = [
  { href: "/", label: "Início" },
  { href: "/profissionais", label: "Procurar profissionais" },
  { href: "/meus-servicos", label: "Meus serviços" },
];

export function SiteNav() {
  const router = useRouter();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [currentUser, setCurrentUser] = useState<CurrentUser | null>(null);
  const [logoutBusy, setLogoutBusy] = useState(false);
  const locationAttemptRef = useRef("");

  useBodyScrollLock(open);

  useEffect(() => {
    let active = true;

    async function loadCurrentUser() {
      try {
        const user = await api<CurrentUser>("/auth/me");
        let displayName = user.name;

        if (user.role === "PROFESSIONAL") {
          try {
            const data = await api<{
              profile?: { tradeName?: string | null } | null;
            }>("/professional/profile");

            displayName = data.profile?.tradeName?.trim() || user.name;
          } catch {
            displayName = user.name;
          }
        }

        if (active) setCurrentUser({ ...user, name: displayName });
      } catch {
        if (active) setCurrentUser(null);
      }
    }

    void loadCurrentUser();

    const refreshProfile = () => {
      void loadCurrentUser();
    };

    window.addEventListener("tafeito:profile-updated", refreshProfile);

    return () => {
      active = false;
      window.removeEventListener("tafeito:profile-updated", refreshProfile);
    };
  }, [pathname]);
  useEffect(() => {
    if (!currentUser || !["CLIENT", "PROFESSIONAL"].includes(currentUser.role)) {
      return;
    }

    const storageKey = `tafeito-location-attempt-${currentUser.id}`;
    if (
      locationAttemptRef.current === currentUser.id ||
      sessionStorage.getItem(storageKey)
    ) {
      return;
    }

    locationAttemptRef.current = currentUser.id;
    sessionStorage.setItem(storageKey, "1");

    let active = true;

    async function captureLocation() {
      try {
        if (!navigator.geolocation) return;

        if (navigator.permissions?.query) {
          try {
            const permission = await navigator.permissions.query({
              name: "geolocation",
            });
            if (!active || permission.state === "denied") return;
          } catch {
            // Se a consulta não for suportada, tenta solicitar a localização normalmente.
          }
        }

        navigator.geolocation.getCurrentPosition(
          async (position) => {
            if (!active) return;

            try {
              await api("/me/location", {
                latitude: position.coords.latitude,
                longitude: position.coords.longitude,
              });

              if (active) {
                window.dispatchEvent(new Event("tafeito:location-updated"));
              }
            } catch {
              // A plataforma continua funcionando sem salvar a localização.
            }
          },
          () => {
            // A pessoa pode negar a permissão ou não disponibilizar o GPS.
          },
          {
            enableHighAccuracy: false,
            timeout: 12000,
            maximumAge: 300000,
          }
        );
      } catch {
        // Navegadores sem suporte à consulta de permissões continuam funcionando.
      }
    }

    void captureLocation();

    return () => {
      active = false;
    };
  }, [currentUser]);

  useEffect(() => {
    if (!open) return;

    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };

    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [open]);

  async function logout() {
    if (logoutBusy) return;
    setLogoutBusy(true);

    let timeoutId: number | undefined;

    try {
      await Promise.race([
        api("/auth/logout", {}, "POST"),
        new Promise<never>((_, reject) => {
          timeoutId = window.setTimeout(
            () => reject(new Error("Tempo limite ao sair.")),
            8000
          );
        }),
      ]);
      setCurrentUser(null);
      setOpen(false);
      router.replace("/entrar");
      router.refresh();
    } catch {
      setCurrentUser(null);
      setOpen(false);
      router.replace("/entrar");
      router.refresh();
    } finally {
      if (timeoutId !== undefined) window.clearTimeout(timeoutId);
      setLogoutBusy(false);
    }
  }

  const isProfessional = currentUser?.role === "PROFESSIONAL";
  const links = isProfessional ? professionalLinks : currentUser?.role === "CLIENT" ? clientLinks : publicLinks;
  const visibleLinks = currentUser
    ? links.filter((link) => link.href !== "/entrar")
    : links;

  const roleLabel =
    currentUser?.role === "PROFESSIONAL"
      ? "Profissional"
      : currentUser?.role === "ADMIN"
        ? "Administrador"
        : "Cliente";

  return (
    <>
      <button
        className={`menu-button ${open ? "menu-button-open" : ""}`}
        type="button"
        aria-expanded={open}
        aria-controls="site-nav"
        aria-label={open ? "Fechar menu" : "Abrir menu"}
        onClick={() => setOpen((value) => !value)}
      >
        <span /><span /><span />
      </button>

      {open && (
        <button
          className="menu-backdrop"
          aria-label="Fechar menu"
          onClick={() => setOpen(false)}
        />
      )}

      <nav
        id="site-nav"
        className={`site-nav ${open ? "is-open" : ""}`}
        aria-label="Navegação principal"
      >
        <div className="drawer-heading">
          <Link href="/" className="brand drawer-brand" onClick={() => setOpen(false)}>
            <Image src="/brand/logo-tafeito.png" alt="Tafeito" width={48} height={48} className="brand-image" />
          </Link>
          <button
            className="drawer-close"
            onClick={() => setOpen(false)}
            aria-label="Fechar menu"
          >
            ×
          </button>
        </div>

        <p className="drawer-label">NAVEGAÇÃO</p>

        {visibleLinks.map((link) => (
          <Link
            key={link.href}
            href={link.href}
            className="nav-link"
            onClick={() => setOpen(false)}
          >
            {link.label}<span aria-hidden="true">→</span>
          </Link>
        ))}

        {currentUser && (
          <div className="nav-account">
            <div className="nav-account-info">
              <span className="nav-account-name" title={currentUser.name}>
                {currentUser.name}
              </span>
              <span className="nav-account-role">{roleLabel}</span>
            </div>
            <button
              type="button"
              className="nav-logout"
              onClick={logout}
              disabled={logoutBusy}
            >
              {logoutBusy ? "Saindo..." : "Sair"}
            </button>
          </div>
        )}

        <div className="drawer-footer">
          Conectando pessoas a bons profissionais.
        </div>
      </nav>
    </>
  );
}
