import Link from "next/link";
import { SiteNav } from "@/components/layout/site-nav";

export function SiteShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="site-shell">
      <header className="site-header">
        <div className="container header-inner">
          <Link href="/" className="brand" aria-label="Tafeito - página inicial">
            <span>tafeito</span><b aria-hidden="true">✓</b>
          </Link>
          <SiteNav />
        </div>
      </header>
      <main className="container site-main">{children}</main>
      <footer className="site-footer">
        <div className="container footer-inner">
          <span className="footer-brand">tafeito<span>✓</span></span>
          <span>Conectando pessoas a bons profissionais.</span>
          <span>© {new Date().getFullYear()} Tafeito</span>
        </div>
      </footer>
    </div>
  );
}
