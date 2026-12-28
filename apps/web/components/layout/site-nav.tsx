"use client";

import Link from "next/link";
import { useState } from "react";

const links = [
  { href: "/", label: "Início" },
  { href: "/entrar", label: "Entrar" },
  { href: "/cadastro", label: "Sou profissional" },
];

export function SiteNav() {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        className="menu-button"
        type="button"
        aria-expanded={open}
        aria-controls="site-nav"
        onClick={() => setOpen((value) => !value)}
      >
        <span />
        <span />
        <span />
        <span className="sr-only">Abrir menu</span>
      </button>

      <nav
        id="site-nav"
        className={`site-nav ${open ? "is-open" : ""}`}
        aria-label="Navegação principal"
      >
        {links.map((link) => (
          <Link
            key={link.href}
            href={link.href}
            className="nav-link"
            onClick={() => setOpen(false)}
          >
            {link.label}
          </Link>
        ))}

        <Link
          href="/cadastro"
          className="nav-cta"
          onClick={() => setOpen(false)}
        >
          Começar agora <span aria-hidden="true">→</span>
        </Link>
      </nav>
    </>
  );
}