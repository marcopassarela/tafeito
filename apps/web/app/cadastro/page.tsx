"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Form } from "@/components/forms/form";
import { api } from "@/lib/api";

type PlanKey = "ESSENCIAL" | "PROFISSIONAL" | "PREMIUM";

const planOptions = [
  { value: "ESSENCIAL", label: "Essencial — R$ 49,90/mês" },
  { value: "PROFISSIONAL", label: "Profissional — R$ 79,90/mês" },
  { value: "PREMIUM", label: "Premium — R$ 119,90/mês" },
];

const validPlans = ["ESSENCIAL", "PROFISSIONAL", "PREMIUM"];

export default function Cadastro() {
  const [selectedPlan, setSelectedPlan] = useState<PlanKey | null>(null);

  useEffect(() => {
    const requested = new URLSearchParams(window.location.search).get("plano");

    if (requested && validPlans.includes(requested)) {
      setSelectedPlan(requested as PlanKey);
    }
  }, []);

  return (
    <Form
      key={selectedPlan ?? "sem-plano"}
      title="Crie seu perfil profissional"
      description="Preencha seus dados e escolha o plano para começar a divulgar seus serviços."
      action="Criar minha conta"
      initialValues={{ plan: selectedPlan ?? "" }}
      fields={[
        {
          name: "plan",
          label: "Plano profissional",
          type: "select",
          options: planOptions,
        },
        {
          name: "name",
          label: "Nome completo ou razão social",
          autoComplete: "name",
          placeholder: "Como devemos chamar você?",
        },
        {
          name: "tradeName",
          label: "Nome comercial",
          placeholder: "Ex.: Elétrica Silva",
        },
        {
          name: "document",
          label: "CPF ou CNPJ",
          placeholder: "Somente números ou formato tradicional",
        },
        {
          name: "phone",
          label: "Telefone com DDD",
          type: "tel",
          autoComplete: "tel",
          placeholder: "(00) 00000-0000",
        },
        {
          name: "email",
          label: "E-mail profissional",
          type: "email",
          autoComplete: "email",
          placeholder: "voce@empresa.com",
        },
        {
          name: "password",
          label: "Senha",
          type: "password",
          autoComplete: "new-password",
          minLength: 6,
          placeholder: "Mínimo de 6 caracteres",
          hint: "Use uma combinação única de letras, números e símbolos.",
        },
      ]}
      onSubmit={async (values) => {
        if (!validPlans.includes(values.plan)) {
          throw new Error("Selecione um plano profissional para continuar.");
        }

        await api("/auth/professional/register", {
          ...values,
          plan: values.plan,
        });

        return "Conta criada. Abra o link enviado ao seu e-mail para confirmar seu cadastro.";
      }}
    >
      <Link href="/entrar" className="text-link">
        Já tenho uma conta
      </Link>
    </Form>
  );
}