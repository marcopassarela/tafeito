import Link from "next/link";

export default function NotFound() {
  return (
    <section className="auth-page">
      <div className="auth-aside">
        <span className="eyebrow">Tafeito</span>
        <h2>Nem todo caminho leva ao destino.</h2>
        <p>A página que você procura não foi encontrada ou não está mais disponível.</p>
      </div>

      <div className="auth-card">
        <span className="eyebrow">Erro 404</span>
        <h1>Página não encontrada</h1>
        <p className="form-intro">
          Confira o endereço ou volte para a página inicial.
        </p>
        <Link href="/" className="btn-primary">
          Voltar ao início
        </Link>
      </div>
    </section>
  );
}
