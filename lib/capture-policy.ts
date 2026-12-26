// A public build-time switch only; no secret may enter the client bundle.
export function mayCapture(hostname: string, enabled = process.env.NEXT_PUBLIC_MIAME_CAPTURE_ENABLED): boolean {
  return hostname === "www.miame.co.il" && enabled === "1";
}
