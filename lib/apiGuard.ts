// lib/apiGuard.ts — shared guards for the public API routes (M1 hardening).
//
// Every unauthenticated POST route runs three cheap checks before doing any
// work (and before any paid model call): an Origin allowlist (blocks foreign
// sites scripting our endpoints from visitors' browsers), a per-IP fixed-window
// rate limit (in-memory, per serverless instance — a first abuse layer, not a
// global guarantee), and a body-size cap. Server-side only; no secrets.

import { NextResponse } from "next/server";

const buckets = new Map<string, { count: number; resetAt: number }>();

/**
 * The visitor's IP, from a header the platform sets and a client cannot.
 *
 * THE FALLBACK CHAIN WAS THE BUG. This used to read x-vercel-forwarded-for, then
 * x-real-ip, then x-forwarded-for. The last two are ordinary request headers: anyone
 * can send them, and whatever they send becomes the rate limiter's bucket key — so
 * the limiter was keyed on a value the attacker chooses. MEASURED against a
 * production build on 2026-09-10, /api/lead at its 5-per-minute ceiling:
 *
 *     no header, 8 requests   →  503 503 503 503 503 429 429 429   (limiter works)
 *     rotating x-forwarded-for →  503 503 503 503 503 503 503 503   (limiter gone)
 *
 * SCOPE, STATED PRECISELY so this is not read as more or less than it is: on Vercel
 * x-vercel-forwarded-for is always present, so the `||` short-circuited and the
 * spoofable branches never ran — the live deployment was not open this way. What was
 * wrong is that the guarantee rested entirely on an unstated platform assumption, and
 * the code failed OPEN the moment it did not hold: a preview behind another proxy, a
 * self-hosted run, a future platform change. A guard whose correctness depends on a
 * header being present should say so, not infer it.
 *
 * When the trusted header is absent, every such request shares ONE bucket. That is
 * the honest behaviour: if callers cannot be told apart, the only sound limit is an
 * aggregate one. It is also the fail-closed direction, and it costs nothing in dev —
 * every bucket already has an env kill-switch (`maxEnv`, and `max <= 0` disables it).
 */
export function clientIp(req: Request): string {
  for (const header of PLATFORM_IP_HEADERS) {
    const ip = req.headers.get(header)?.split(",")[0]?.trim();
    if (ip) return ip;
  }
  return UNIDENTIFIED_CLIENT;
}

/**
 * Headers the HOSTING PLATFORM sets on the way in and a client cannot forge.
 *
 * NETLIFY (production since 2026-12): `x-nf-client-connection-ip` is written by
 * Netlify's edge from the TCP connection. Before it was listed here, every visitor
 * on Netlify arrived without x-vercel-forwarded-for and fell into ONE shared bucket,
 * so the whole site shared /api/lead's 5-per-minute budget (audit 2026-12-20).
 * `x-vercel-forwarded-for` stays for previews or a return to Vercel. The ordinary
 * x-forwarded-for / x-real-ip are still NOT trusted, for the reason above.
 */
export const PLATFORM_IP_HEADERS = ["x-nf-client-connection-ip", "x-vercel-forwarded-for"] as const;

/** The shared bucket key for requests that arrive without the platform header.
 *  Exported so the test can assert the aggregate behaviour by name rather than by
 *  reproducing the string. */
export const UNIDENTIFIED_CLIENT = "unidentified";

/**
 * Fixed-window limiter. Returns true when the request is within budget.
 * A non-positive max disables the bucket (env kill-switch for local dev).
 */
export function withinRate(bucket: string, key: string, max: number, windowMs = 60_000): boolean {
  if (max <= 0) return true;
  const now = Date.now();
  const id = `${bucket}:${key}`;
  let entry = buckets.get(id);
  if (!entry || entry.resetAt <= now) {
    entry = { count: 0, resetAt: now + windowMs };
    buckets.set(id, entry);
  }
  entry.count += 1;
  if (buckets.size > 10_000) {
    for (const [k, v] of buckets) if (v.resetAt <= now) buckets.delete(k);
  }
  return entry.count <= max;
}

/**
 * Browser cross-origin write gate. No Origin header (same-origin navigation,
 * curl, server-to-server) passes; an Origin matching the request's own Host
 * passes (covers production AND preview deployments); otherwise the origin must
 * be on the allowlist (ALLOWED_ORIGINS env, comma-separated, or the owned
 * domains by default).
 */
export function originAllowed(req: Request): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return true;
  let originHost: string;
  try {
    originHost = new URL(origin).host.toLowerCase();
  } catch {
    return false;
  }
  const selfHost = (req.headers.get("x-forwarded-host") ?? req.headers.get("host"))
    ?.split(",")[0]
    ?.trim()
    .toLowerCase();
  if (/(^|\.)(leasing|ulease|ezero)\.co\.il$/i.test(originHost)) return false;
  if (selfHost && originHost === selfHost) return true;
  const allow = (
    process.env.ALLOWED_ORIGINS ??
    "https://www.miame.co.il,https://miame.co.il"
  )
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  if (process.env.NODE_ENV !== "production") {
    allow.push("http://localhost:3000", "http://127.0.0.1:3000");
  }
  return allow.includes(origin);
}

export interface GuardOptions {
  /** Bucket name (per route). */
  bucket: string;
  /** Max requests per window per IP. Env override wins when set. */
  max: number;
  /** Env var name that overrides `max` (e.g. RATE_LIMIT_LEAD_MAX). */
  maxEnv?: string;
  /** Window length in ms. */
  windowMs?: number;
  /** Max request body size in bytes (checked on the raw text). */
  maxBodyBytes?: number;
}

export interface GuardResult {
  /** Non-null when the request must be rejected — return this response as-is. */
  reject: NextResponse | null;
  /** The parsed JSON body (unknown — validate downstream), null on no-body guards. */
  body: unknown;
}

/**
 * Run the full guard chain (origin → rate → size → JSON parse) and hand back
 * either a rejection response or the parsed body. Generic messages only — no
 * internals leak to the public client.
 */
export async function guardJsonPost(req: Request, opts: GuardOptions): Promise<GuardResult> {
  if (!originAllowed(req)) {
    return { reject: NextResponse.json({ error: "origin not allowed" }, { status: 403 }), body: null };
  }
  const max = opts.maxEnv && process.env[opts.maxEnv] != null ? Number(process.env[opts.maxEnv]) : opts.max;
  if (!withinRate(opts.bucket, clientIp(req), max, opts.windowMs ?? 60_000)) {
    return {
      reject: NextResponse.json({ error: "too many requests" }, { status: 429, headers: { "retry-after": "60" } }),
      body: null,
    };
  }
  let raw: string;
  try {
    raw = await req.text();
  } catch {
    return { reject: NextResponse.json({ error: "unreadable body" }, { status: 400 }), body: null };
  }
  if (raw.length > (opts.maxBodyBytes ?? 32_000)) {
    return { reject: NextResponse.json({ error: "payload too large" }, { status: 413 }), body: null };
  }
  try {
    return { reject: null, body: JSON.parse(raw) as unknown };
  } catch {
    return { reject: NextResponse.json({ error: "invalid JSON body" }, { status: 400 }), body: null };
  }
}

/** True when the hidden honeypot field was filled — i.e. a bot submitted the form. */
export function honeypotTripped(body: unknown): boolean {
  const hp = (body as { website?: unknown } | null)?.website;
  return typeof hp === "string" && hp.trim() !== "";
}
