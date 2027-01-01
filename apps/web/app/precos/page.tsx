import Link from "next/link";

const plans = [
  {
    name: "Essencial",
    id: "ESSENCIAL",
    description: "Para começar a divulgar seu trabalho.",
    price: "49,90",
    features: [
      "1 serviço cadastrado e divulgado",
      "Até 3 fotos no perfil profissional",
      "Até 3 clientes por mês",
      "Perfil profissional na plataforma",
      "Informações de contato e área de atendimento",
    ],
  },
  {
    name: "Profissional",
    id: "PROFISSIONAL",
    description: "Para quem deseja ampliar sua presença.",
    price: "79,90",
    featured: true,
    features: [
      "Até 10 serviços cadastrados e divulgados",
      "Até 7 fotos no perfil profissional",
      "Até 15 clientes por mês",
      "Calendário com os dias disponíveis",
      "Mais visibilidade para o seu perfil profissional",
      "Todos os recursos do plano Essencial",
    ],
  },
  {
    name: "Premium",
    id: "PREMIUM",
    description: "Para profissionais que querem ir além.",
    price: "119,90",
    features: [
      "Até 30 serviços cadastrados e divulgados",
      "Até 20 fotos no perfil profissional",
      "Clientes ilimitados por mês",
      "Calendário completo com dias e horários disponíveis",
      "Selo azul de profissional verificado após aprovação",
      "Relatórios mensais em PDF",
      "Compartilhar relatórios pelo WhatsApp ou imprimir",
      "Gerar orçamentos em PDF dentro do chat com o cliente",
      "Orçamentos com validade de 24 horas",
      "Todos os recursos do plano Profissional",
    ],
  },
];

export default function PricingPage() {
  return (
    <div className="pricing-page">
      <section className="pricing-hero">
        <span className="eyebrow">Planos Tafeito</span>
        <h1>Seu trabalho merece <em>mais visibilidade.</em></h1>
        <p>
          Uma plataforma para apresentar seus serviços, conquistar novos
          clientes e facilitar o contato direto com quem precisa do seu trabalho.
        </p>
        <div className="pricing-benefits">
          <span>✓ Perfil profissional</span>
          <span>✓ Contato direto</span>
          <span>✓ Sem comissão sobre serviços</span>
        </div>
      </section>

      <section className="pricing-intro">
        <span className="eyebrow">Escolha seu plano</span>
        <h2>Uma opção para cada etapa do seu negócio.</h2>
        <p>
          Comece a divulgar seu trabalho e escolha os recursos que fazem
          sentido para o momento do seu negócio.
        </p>
      </section>

      <section className="pricing-grid" aria-label="Planos mensais">
        {plans.map((plan) => (
          <article
            className={`pricing-card ${plan.featured ? "pricing-card-featured" : ""}`}
            key={plan.name}
          >
            {plan.featured && (
              <span className="pricing-popular">Mais escolhido</span>
            )}

            <div className="pricing-card-heading">
              <h3>{plan.name}</h3>
              <p>{plan.description}</p>
            </div>

            <div className="pricing-value">
              <span>R$</span>
              <strong>{plan.price}</strong>
              <small>/ mês</small>
            </div>

            <Link
              href={`/cadastro?plano=${plan.id}`}
              className={plan.featured ? "btn-primary pricing-button" : "btn-secondary pricing-button"}
            >
              Assinar mensal
              <span aria-hidden="true">→</span>
            </Link>

            <div className="pricing-divider" />
            <strong className="pricing-includes">O que está incluído</strong>

            <ul>
              {plan.features.map((feature) => (
                <li key={feature}>
                  <span aria-hidden="true">✓</span>
                  {feature}
                </li>
              ))}
            </ul>
          </article>
        ))}
      </section>

      <section className="pricing-final">
        <div>
          <span className="eyebrow">Comece hoje</span>
          <h2>Apresente seu trabalho para mais pessoas.</h2>
          <p>
            Crie seu perfil profissional e prepare sua presença no Tafeito.
          </p>
        </div>
        <Link href="/cadastro" className="btn-primary">
          Criar perfil profissional →
        </Link>
      </section>

      <p className="pricing-disclaimer">
        Planos com valores e limites definidos conforme cada modalidade.
        A contratação e a cobrança mensal ainda não estão habilitadas.
      </p>
    </div>
  );
}