import "server-only";
import { NextRequest, NextResponse } from "next/server";
import { renewSessionToken } from "@/lib/session-token";

const SESSION_COOKIE = "kyb_session";

function securityHeaders(response: NextResponse, nonce: string): NextResponse {
  response.headers.set(
    "Content-Security-Policy",
    `default-src 'self'; script-src 'self' 'nonce-${nonce}' 'strict-dynamic'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'`
  );
  response.headers.set("X-Frame-Options", "DENY");
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("Referrer-Policy", "no-referrer");
  response.headers.set(
    "Permissions-Policy",
    "accelerometer=(), camera=(), clipboard-read=(), clipboard-write=(), geolocation=(), gyroscope=(), magnetometer=(), microphone=(), midi=(), payment=(), screen-wake-lock=(), usb=()"
  );
  response.headers.set("X-Robots-Tag", "noindex, nofollow");
  return response;
}

export async function proxy(request: NextRequest) {
  const port = process.env.KYB_PORT ?? "8080";
  const allowedHosts = new Set([`localhost:${port}`, `127.0.0.1:${port}`]);
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  const csp = `default-src 'self'; script-src 'self' 'nonce-${nonce}' 'strict-dynamic'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'`;
  requestHeaders.set("Content-Security-Policy", csp);

  if (!allowedHosts.has(request.headers.get("host") ?? "")) {
    return securityHeaders(new NextResponse("Bad Request", { status: 400 }), nonce);
  }

  const pathname = request.nextUrl.pathname;
  const publicRoute = pathname === "/login"
    || pathname === "/api/health"
    || pathname === "/robots.txt"
    || pathname.startsWith("/_next/")
    || pathname === "/favicon.ico";

  let renewedToken: string | null = null;
  if (!publicRoute) {
    const token = request.cookies.get(SESSION_COOKIE)?.value;
    const secret = process.env.SESSION_SECRET;
    let valid = false;
    if (token && secret && /^[a-f0-9]{64}$/i.test(secret)) {
      try {
        renewedToken = await renewSessionToken(token, Buffer.from(secret, "hex"));
        valid = renewedToken !== null;
      } catch {
        valid = false;
      }
    }
    if (!valid) {
      const loginUrl = new URL("/login", request.url);
      if (pathname.startsWith("/api/")) {
        return securityHeaders(NextResponse.json({ error: "Unauthorized" }, { status: 401 }), nonce);
      }
      return securityHeaders(NextResponse.redirect(loginUrl), nonce);
    }
  }

  const response = NextResponse.next({ request: { headers: requestHeaders } });
  if (renewedToken) {
    response.cookies.set(SESSION_COOKIE, renewedToken, {
      httpOnly: true,
      sameSite: "strict",
      secure: false,
      path: "/",
      maxAge: 60 * 60 * 24 * 30
    });
  }
  return securityHeaders(response, nonce);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image).*)"]
};
