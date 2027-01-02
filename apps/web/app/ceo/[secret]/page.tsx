import { notFound } from "next/navigation";
import { CEOAccess } from "@/components/ceo/ceo-access";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Painel executivo | Tafeito",
  robots: { index: false, follow: false },
};

export default async function CEOPage({
  params,
}: {
  params: Promise<{ secret: string }>;
}) {
  const { secret } = await params;
  const expectedPath = process.env.CEO_PANEL_PATH;

  if (!expectedPath || secret !== expectedPath) notFound();

  return <CEOAccess />;
}