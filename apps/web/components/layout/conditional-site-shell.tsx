"use client";

import { usePathname } from "next/navigation";
import { SiteShell } from "@/components/layout/site-shell";

export function ConditionalSiteShell({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const isCEO = pathname === "/ceo" || pathname.startsWith("/ceo/");

  if (isCEO) {
    return <>{children}</>;
  }

  return <SiteShell>{children}</SiteShell>;
}