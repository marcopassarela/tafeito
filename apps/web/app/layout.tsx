import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = { title: "Tafeito", description: "Profissionais para o serviço que você precisa" };

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <head>
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,400;12..96,600;12..96,800&display=swap" />
      </head>
      <body className="min-h-dvh">
        <header className="mx-auto max-w-5xl px-5 py-5">
          <Link href="/" className="text-2xl font-extrabold tracking-tight">
            tafeito<span style={{ color: "#f2b705" }}>✓</span>
          </Link>
        </header>
        <main className="mx-auto max-w-5xl px-5 pb-16">{children}</main>
      </body>
    </html>
  );
}
