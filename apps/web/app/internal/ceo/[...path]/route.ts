import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const allowedRoutes: Record<string, string[]> = {
  "access/request": ["POST"],
  "access/consume": ["POST"],
  "login": ["POST"],
  "me": ["GET"],
  "logout": ["POST"],
  "dashboard": ["GET"],
};

async function proxy(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> }
) {
  const { path } = await context.params;
  const route = path.join("/");
  const methods =
    allowedRoutes[route] ??
    (/^professionals\/[A-Za-z0-9_-]+\/plan$/.test(route) ? ["PATCH"] :
    /^professionals\/[A-Za-z0-9_-]+\/cancel-subscription$/.test(route) ? ["POST"] :
    /^professionals\/[A-Za-z0-9_-]+$/.test(route) ? ["DELETE"] : undefined);

  if (!methods?.includes(request.method)) {
    return NextResponse.json(
      { error: "Recurso nao encontrado" },
      { status: 404 }
    );
  }

  const apiUrl = process.env.API_URL?.replace(/\/+$/, "");
  const panelKey = process.env.CEO_PANEL_KEY;

  if (!apiUrl || !panelKey || panelKey.length < 32) {
    return NextResponse.json(
      { error: "Servico indisponivel" },
      { status: 503 }
    );
  }

  const headers = new Headers({
    "x-ceo-panel-key": panelKey,
    "cache-control": "no-store",
  });

  if (request.method !== "GET") {
    headers.set(
      "origin",
      process.env.WEB_ORIGIN ?? "https://usetafeito.vercel.app"
    );
  }

  const cookies = [
    request.cookies.get("ceo_sid")?.value
      ? `ceo_sid=${request.cookies.get("ceo_sid")!.value}`
      : null,
    request.cookies.get("ceo_pre_auth")?.value
      ? `ceo_pre_auth=${request.cookies.get("ceo_pre_auth")!.value}`
      : null,
  ].filter((value): value is string => Boolean(value));

  if (cookies.length) {
    headers.set("cookie", cookies.join("; "));
  }

  let body: string | undefined;

  if (request.method !== "GET") {
    body = await request.text();
    headers.set("content-type", "application/json");
  }

  try {
    const upstream = await fetch(`${apiUrl}/ceo/${route}`, {
      method: request.method,
      headers,
      body,
      cache: "no-store",
      redirect: "manual",
    });

    const responseHeaders = new Headers({
      "cache-control": "no-store",
      "content-type":
        upstream.headers.get("content-type") ?? "application/json",
    });

    const upstreamHeaders = upstream.headers as Headers & {
      getSetCookie?: () => string[];
    };

    const cookiesToSet = upstreamHeaders.getSetCookie
      ? upstreamHeaders.getSetCookie()
      : upstream.headers.get("set-cookie")
        ? [upstream.headers.get("set-cookie")!]
        : [];

    for (const cookie of cookiesToSet) {
      responseHeaders.append("set-cookie", cookie);
    }

    return new NextResponse(await upstream.text(), {
      status: upstream.status,
      headers: responseHeaders,
    });
  } catch {
    return NextResponse.json(
      { error: "Nao foi possivel conectar ao servico CEO" },
      { status: 502 }
    );
  }
}

export const GET = proxy;
export const POST = proxy;

export const PATCH = proxy;
export const DELETE = proxy;