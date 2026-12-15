import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { handleAdmin } from "@/features/admin/demo";
import { handleOperations } from "@/features/operations/demo";
import { handleOwner } from "@/features/owner/demo";
import { handleCore } from "@/lib/demo/core";
import { audit, fail, getDemoStore, ok, type DemoContext } from "@/lib/demo/store";
import type { Envelope, Profile } from "@/lib/models";
import {
  browserProfile, demoMode, isWebUser, passwordEnabled, readDemoUser, sessionCookie, sessionSeconds, upstreamUrl,
} from "@/lib/server-api";

const privateCache = "no-store, private";
const authRequest = "auth/request-otp";
const authVerify = "auth/verify-otp";
const authPassword = "auth/login-internal";
const authLogout = "auth/logout";
const demoOtpCookie = "midland_demo_otp";

function setSession(response: NextResponse, req: NextRequest, token: string) {
  response.cookies.set(sessionCookie, token, {
    httpOnly: true, secure: req.nextUrl.protocol === "https:" || process.env.MCPRO_WEB_ORIGIN?.startsWith("https://"), sameSite: "lax", path: "/", maxAge: token ? sessionSeconds : 0,
  });
  return response;
}

async function jsonObject(request: NextRequest) {
  try {
    const data: unknown = await request.json();
    return data && typeof data === "object" && !Array.isArray(data) ? data as Record<string, unknown> : {};
  } catch {
    return {};
  }
}

async function demoAuth(request: NextRequest, route: string) {
  const store = getDemoStore();
  const body = await jsonObject(request);
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const user = store.users.find((entry) => entry.email === email);
  if (!isWebUser(user)) return fail("Akun demo tim internal tidak ditemukan.", 403);
  if (route === authPassword) return fail("Login kata sandi memerlukan REST API.", 501);
  const now = Date.now();
  const challengeId = request.cookies.get(demoOtpCookie)?.value ?? "";
  const challenge = store.otp.get(challengeId);
  if (route === authRequest) {
    if (challenge && challenge.requestedAt > now - 3000) return fail("Tunggu beberapa detik sebelum mengirim ulang OTP.", 429);
    for (const [id, entry] of store.otp) if (entry.expiresAt <= now) store.otp.delete(id);
    if (challengeId) store.otp.delete(challengeId);
    const next = randomUUID();
    store.otp.set(next, { email, requestedAt: now, expiresAt: now + 300000, attempts: 0 });
    const response = NextResponse.json({
      success: true, toastType: "success", message: "Kode OTP demo siap digunakan.", data: { otpHint: "123456" },
    });
    response.cookies.set(demoOtpCookie, next, { httpOnly: true, sameSite: "lax", path: "/api/v1/auth", maxAge: 300,
      secure: request.nextUrl.protocol === "https:" });
    return response;
  }
  if (!challenge || challenge.email !== email || challenge.expiresAt < now || challenge.attempts >= 5) {
    return fail("Minta kode OTP yang baru.", 400);
  }
  challenge.attempts++;
  if (body.otpCode !== "123456") return fail("Kode OTP tidak sesuai.", 400);
  store.otp.delete(challengeId);
  const token = randomUUID();
  const prior = request.cookies.get(sessionCookie)?.value;
  if (prior) store.sessions.delete(prior);
  store.sessions.set(token, { userId: user.id, expiresAt: now + sessionSeconds * 1000 });
  return setSession(NextResponse.json({
    success: true, toastType: "success", message: "Selamat datang di Midland Build Tracker.", data: { user: browserProfile(user) },
  }), request, token);
}

async function runDemo(request: NextRequest, path: string[], token: string, publicAuth: boolean) {
  if (publicAuth) return demoAuth(request, path.join("/"));
  const user = readDemoUser(token);
  if (!user) return setSession(NextResponse.json({ success: false, toastType: "warning", message: "Sesi Anda berakhir.", data: null },
    { status: 401 }), request, "");
  const ctx: DemoContext = {
    method: request.method, path, user, query: request.nextUrl.searchParams, store: getDemoStore(),
    json: () => jsonObject(request), form: () => request.formData(),
  };
  if (path.join("/") === "users/me" && ctx.method === "PUT") {
    const { phone } = await ctx.json();
    if (typeof phone !== "string" || !/^\+?[0-9 ()-]{7,22}$/.test(phone.trim())) return fail("Periksa kembali nomor HP.");
    user.phone = phone.trim();
    audit(ctx, "Memperbarui nomor HP", "user", user.id);
    return ok(browserProfile(user), "Nomor HP berhasil disimpan.");
  }
  return handleCore(ctx) ?? await handleAdmin(ctx) ?? await handleOperations(ctx) ?? await handleOwner(ctx) ??
    fail("Layanan tidak ditemukan.", 404);
}

async function proxy(request: NextRequest, path: string[], token: string, isLogin: boolean) {
  const headers = new Headers();
  for (const key of ["accept", "content-type", "range"]) {
    const value = request.headers.get(key);
    if (value) headers.set(key, value);
  }
  if (token) headers.set("Authorization", `Bearer ${token}`);
  headers.set("X-Forwarded-Proto", "https");
  const init: RequestInit & { duplex?: "half" } = {
    method: request.method, headers, cache: "no-store", redirect: "error", signal: AbortSignal.timeout(16000),
  };
  if (request.body && request.method !== "GET") {
    init.body = request.body;
    init.duplex = "half";
  }
  const response = await fetch(upstreamUrl(path, request.nextUrl.search), init);
  if (response.ok && isLogin) {
    const envelope: Envelope<{ user: Profile; token: string }> = await response.json();
    if (!envelope.success) return NextResponse.json({ ...envelope, data: null });
    if (!isWebUser(envelope.data?.user)) return fail("Akun tidak memiliki akses ke dashboard web.", 403);
    if (typeof envelope.data.token !== "string" || !envelope.data.token) return fail("Sesi tidak tersedia.", 502);
    return setSession(NextResponse.json({ ...envelope, data: { user: browserProfile(envelope.data.user) } }), request, envelope.data.token);
  }
  const safeHeaders = new Headers({ "Cache-Control": privateCache });
  for (const name of ["content-type", "content-disposition", "retry-after", "accept-ranges", "content-range"]) {
    const value = response.headers.get(name);
    if (value) safeHeaders.set(name, value);
  }
  const result = new NextResponse(response.body, { status: response.status, headers: safeHeaders });
  return response.status === 401 && token ? setSession(result, request, "") : result;
}

async function handle(request: NextRequest, context: RouteContext<"/api/v1/[...path]">) {
  const { path } = await context.params;
  if (path.some((part) => !/^[\w.-]+$/.test(part) || part === "." || part === "..")) return fail("Rute layanan tidak valid.", 400);
  if (request.method !== "GET") {
    const origin = request.headers.get("origin");
    const fetchSite = request.headers.get("sec-fetch-site");
    const host = request.headers.get("host") ?? request.nextUrl.host;
    const requestOrigin = `${request.nextUrl.protocol}//${host}`;
    const allowedOrigins = [requestOrigin, request.nextUrl.origin, process.env.MCPRO_WEB_ORIGIN];
    if (fetchSite === "cross-site" || (origin && !allowedOrigins.includes(origin))) {
      return fail("Asal permintaan tidak diizinkan.", 403);
    }
  }
  const token = request.cookies.get(sessionCookie)?.value ?? "";
  const route = path.join("/");
  const isDemo = demoMode();
  if (request.method === "POST" && route === authLogout) {
    const loggedOut = NextResponse.json({ success: true, message: "", toastType: "info", data: null },
      { headers: { "Cache-Control": privateCache } });
    if (token && isDemo) getDemoStore().sessions.delete(token);
    if (token && !isDemo) {
      try {
        const result = await fetch(upstreamUrl(path), {
          method: "POST", headers: { Authorization: `Bearer ${token}`, "X-Forwarded-Proto": "https" },
          cache: "no-store", redirect: "error", signal: AbortSignal.timeout(5000),
        });
        if (!result.ok && result.status !== 401) {
          console.error("Midland API logout returned", result.status);
        }
      } catch {
        console.error("Midland API logout request failed");
      }
    }
    return setSession(loggedOut, request, "");
  }
  const isLogin = route === authVerify || route === authPassword;
  const publicAuth = request.method === "POST" && (route === authRequest || isLogin);
  if (route === authPassword && (!passwordEnabled() || isDemo)) return fail("Login kata sandi tidak tersedia.", 404);
  if (!publicAuth && !token) return fail("Silakan masuk untuk melanjutkan.", 401);
  try {
    const response = isDemo ? await runDemo(request, path, token, publicAuth) : await proxy(request, path, token, publicAuth && isLogin);
    response.headers.set("Cache-Control", privateCache);
    response.headers.set("X-Content-Type-Options", "nosniff");
    return response;
  } catch (error) {
    console.error("Midland API", isDemo ? "demo operation error" : "upstream request failed", error instanceof Error ? error.name : "");
    return fail("Layanan sedang tidak tersedia. Coba lagi.", 503);
  }
}

export { handle as GET, handle as POST, handle as PUT, handle as PATCH, handle as DELETE };
