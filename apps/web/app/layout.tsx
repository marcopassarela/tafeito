import "./globals.css";
import { SiteShell } from "@/components/layout/site-shell";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Tafeito | Conectando pessoas a bons profissionais",
  description: "Encontre profissionais e conecte-se a bons serviços.",
  applicationName: "Tafeito",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: "/icon.png",
    apple: "/apple-icon.png",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="pt-BR">
      <body>
        <SiteShell>{children}</SiteShell>
      </body>
    </html>
  );
}
