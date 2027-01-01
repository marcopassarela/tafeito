import Link from "next/link";
import Image from "next/image";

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
          <div className="demo-nav">
            <Image src="/brand/logo-tafeito.png" alt="Tafeito" width={44} height={44} className="demo-nav-logo" />
            <div className="demo-nav-links"><span>Início</span><span>Profissionais</span><span>Como funciona</span></div>
            <span className="demo-login">Entrar</span>
          </div>
          <div className="demo-content">
            <div className="demo-heading">
              <div><strong>Profissionais perto de você</strong><span>Encontre quem pode ajudar.</span></div>
              <small>EXEMPLO VISUAL</small>
            </div>
            <div className="demo-professionals">
              <article className="demo-professional">
                <img src="/demo-profissionais/rafael.jpg" alt="Foto ilustrativa de Rafael Mendes" />
                <div className="demo-info"><strong>Rafael Mendes</strong><span>Eletricista</span><small>Criciúma, SC</small></div>
                <div className="demo-rating"><b>★ 4,9</b><small>(28)</small></div>
              </article>
              <article className="demo-professional">
                <img src="/demo-profissionais/ana.jpg" alt="Foto ilustrativa de Ana Clara Souza" />
                <div className="demo-info"><strong>Ana Clara Souza</strong><span>Limpeza residencial</span><small>Tubarão, SC</small></div>
                <div className="demo-rating"><b>★ 5,0</b><small>(19)</small></div>
              </article>
              <article className="demo-professional">
                <img src="/demo-profissionais/lucas.jpg" alt="Foto ilustrativa de Lucas Ferreira" />
                <div className="demo-info"><strong>Lucas Ferreira</strong><span>Encanador</span><small>Içara, SC</small></div>
                <div className="demo-rating"><b>★ 4,8</b><small>(16)</small></div>
              </article>
              <article className="demo-professional">
                <img src="/demo-profissionais/mariana.jpg" alt="Foto ilustrativa de Mariana Costa" />
                <div className="demo-info"><strong>Mariana Costa</strong><span>Pintura residencial</span><small>Araranguá, SC</small></div>
                <div className="demo-rating"><b>★ 4,9</b><small>(32)</small></div>
              </article>
            </div>
          </div>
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
