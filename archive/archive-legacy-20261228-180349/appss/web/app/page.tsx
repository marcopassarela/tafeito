import Link from "next/link";

export default function Home() {
  return (
    <section className="max-w-2xl py-10 sm:py-20">
      <h1 className="text-5xl sm:text-7xl font-extrabold leading-none tracking-tight">Seu serviço, combinado direto.</h1>
      <p className="muted mt-6 text-lg">Cadastre seu trabalho como profissional. O Tafeito não cobra comissão sobre os serviços.</p>
      <div className="mt-8 flex flex-wrap items-center gap-5">
        <Link href="/cadastro" className="btn">Criar minha conta</Link>
        <Link href="/entrar" className="link">Entrar</Link>
      </div>
    </section>
  );
}
