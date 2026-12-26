import { NextResponse } from "next/server";

// Public, secret-free uptime endpoint for MiaMe.co.il.
//
// Safe for external uptime checks: returns only build/runtime metadata that is
// already public, never touches Supabase or any secret, and always answers 200
// so a probe can distinguish "app is serving" from "domain/alias is broken".
export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export function GET() {
  return NextResponse.json(
    {
      ok: true,
      service: "miame",
      hosting: "netlify",
      dataService: "miame-only",
      databaseVerified: false,
      timestamp: new Date().toISOString(),
      // Inlined at build time by next.config.js (Netlify COMMIT_REF / CONTEXT).
      environment: process.env.BUILD_CONTEXT || process.env.NODE_ENV || "unknown",
      commit: process.env.BUILD_COMMIT_REF || null,
    },
    { status: 200, headers: { "Cache-Control": "no-store" } }
  );
}
