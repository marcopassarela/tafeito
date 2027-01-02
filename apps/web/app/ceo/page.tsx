import { CEOAccess } from "@/components/ceo/ceo-access";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Solicitar acesso executivo | Tafeito",
  robots: { index: false, follow: false },
};

export default function CEOPublicPage() {
  return <CEOAccess />;
}