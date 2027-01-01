import Link from "next/link";
import Image from "next/image";
import { SiteNav } from "@/components/layout/site-nav";

export function SiteShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="site-shell">
      <header className="site-header">
        <div className="container header-inner">
          <Link href="/" className="brand" aria-label="Tafeito - página inicial">
            <Image src="/brand/logo-tafeito.png" alt="Tafeito" width={52} height={52} priority className="brand-image" />
          </Link>
          <SiteNav />
        </div>
      </header>
      <main className="container site-main">{children}</main>
      <footer className="site-footer">
        <div className="container footer-inner">
          <span className="footer-brand"><Image src="/brand/logo-tafeito.png" alt="Tafeito" width={38} height={38} className="footer-brand-image" /></span>
          <span>Conectando pessoas a bons profissionais.</span>
          <span>© {new Date().getFullYear()} Tafeito</span>
        </div>
      </footer>
    </div>
  );
}
