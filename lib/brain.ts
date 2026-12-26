// MiaMe standalone compatibility facade. Never relay to another platform.
import { MODELS } from "@/lib/models";

export type Grade = "A" | "B" | "C" | "D";

/** The sealed Deal Score — headline only. The brain never sends weights/breakdown. */
export interface SealedScore {
  score: number;
  grade: Grade;
  reasons: string[];
}

export interface LeadResult {
  ok: boolean;
  leadId: string;
  score: SealedScore;
}

export interface LeadPayload {
  ref: string;
  model: string;
  customerType: "private" | "business" | "partner";
  quote: {
    basePrice: number;
    effectivePrice: number;
    downAmount: number;
    balloonAmount: number;
    monthlyPayment: number;
    months: number;
  };
  contact?: { name?: string; phone?: string };
}

/** Retired external relay: kept only as a compatibility surface. No network or PII transfer. */
export const brainConfigured = false;
export async function postLead(_payload: LeadPayload, _idempotencyKey?: string, _visitorIp?: string): Promise<LeadResult | null> {
  return null;
}
export async function postSignal(_ref: string, _signal: string, _vin?: string, _visitorIp?: string): Promise<unknown | null> {
  return null;
}

export interface CatalogResponse {
  tenant: string;
  count: number;
  vehicles: unknown[];
}

/** Product catalogue, not verified inventory. */
export function getCatalog() {
  const vehicles = MODELS.map(({ id, name, tagline }) => ({ id, name, tagline }));
  return { tenant: "miame", source: "miame-product-models", inventoryVerified: false, count: vehicles.length, vehicles };
}

/** One ranked Master-Match result. */
export interface ModelMatchApi {
  id: string;
  make: string;
  makeHe: string | null;
  name: string;
  fromPrice: number | null;
  segment: string | null;
  fit: number;
  recommendedTrack: string;
  reason: string | null;
  media?: { studio?: string | null } | null;
}

export interface InMarketApi {
  score: number;
  band: "cold" | "browsing" | "warm" | "hot" | "in_market";
  nextBestAction: string;
  insight: string;
}

export interface MatchResponse {
  tenant: string;
  match: ModelMatchApi | null;
  top: ModelMatchApi[];
  inMarket: InMarketApi | null;
}

/** No cross-platform matching; callers fall back to the local model grid. */
export async function matchModel(_body: { ref?: string; bigfive?: Record<string, number>; make?: string }, _visitorIp?: string): Promise<MatchResponse | null> {
  return null;
}
