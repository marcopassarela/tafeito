import Link from "next/link";

const categories = [
  ["⌂", "Casa e reforma", "Encanadores, pintores e pedreiros"],
  ["⚡", "Elétrica", "Eletricistas e instaladores"],
  ["⚙", "Automotivo", "Mecânicos e especialistas"],
  ["✦", "Tecnologia", "Técnicos de informática"],
  ["▦", "Marcenaria", "Móveis e acabamentos"],
  ["❋", "Jardinagem", "Cuidado e manutenção"],
  ["◇", "Limpeza", "Rotinas e manutenção"],
  ["+", "Ver categorias", "Encontre o profissional ideal"],
];

export default function Home() {
  return <>
    <section className="hero">
      <div>
        <span className="eyebrow">Serviços sem complicação</span>
        <h1>O profissional certo para deixar tudo <em>feito.</em></h1>
        <p className="hero-copy">Encontre quem entende do assunto ou apresente seu trabalho para novos clientes. No Tafeito, vocês combinam direto — com clareza, segurança e sem comissão sobre o serviço.</p>
        <div className="hero-actions">
          <Link href="/cadastro" className="btn-primary">Quero trabalhar no Tafeito <span aria-hidden="true">→</span></Link>
          <Link href="/entrar" className="btn-secondary">Já tenho uma conta</Link>
        </div>
      </div>
      <div className="hero-panel" aria-label="Prévia da plataforma Tafeito">
        <span className="eyebrow">Uma experiência mais simples</span>
        <div className="mock-window">
          <div className="mock-top"><i className="mock-dot" /><i className="mock-dot" /><i className="mock-dot" /></div>
          <div className="mock-body"><div className="mock-line short" /><div className="mock-line" /><div className="mock-cards"><div className="mock-card" /><div className="mock-card" /><div className="mock-card" /><div className="mock-card" /></div></div>
        </div>
      </div>
    </section>

    <section className="trust-strip" aria-label="Benefícios do Tafeito">
      <div className="trust-item"><strong>Contato direto</strong><span>Cliente e profissional conversam sem intermediários.</span></div>
      <div className="trust-item"><strong>Sem comissão</strong><span>Seu serviço continua sendo seu negócio.</span></div>
      <div className="trust-item"><strong>Mais confiança</strong><span>Perfis organizados para escolhas melhores.</span></div>
    </section>

    <section className="section">
      <div className="section-heading"><div><span className="eyebrow">Encontre por especialidade</span><h2>Para cada tarefa, uma boa solução.</h2></div><p>Estamos construindo uma rede de profissionais de várias áreas para tornar a contratação mais simples.</p></div>
      <div className="category-grid">{categories.map(([icon, title, description]) => <div className="category-card" key={title}><div className="category-icon" aria-hidden="true">{icon}</div><strong>{title}</strong><span>{description}</span></div>)}</div>
    </section>

    <section className="section" id="profissionais">
      <div className="section-heading"><div><span className="eyebrow">Para profissionais</span><h2>Seu trabalho merece ser encontrado.</h2></div><Link href="/cadastro" className="text-link">Criar perfil profissional →</Link></div>
      <p className="hero-copy">Organize sua presença, apresente suas especialidades e converse diretamente com pessoas que precisam do seu serviço. Comece gratuitamente e evolua com a plataforma.</p>
    </section>
  </>;
}
