import { describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { mayCapture } from "@/lib/capture-policy";
import { brainConfigured, getCatalog, postLead, postSignal, matchModel } from "@/lib/brain";
describe("MiaMe Netlify standalone contract", () => {
  it("returns exact local product definitions, NEVER live availability", () => {
    const c = getCatalog();
    expect(c.tenant).toBe("miame");
    expect(c.inventoryVerified).toBe(false);
    expect(c.vehicles.map(v => v.id)).toEqual(["4x2","2x4lr","4x4"]);
    expect(c.count).toBe(3);
  });
  it("forbids the retired relay even if a stale setting is present", async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    try {
      expect(brainConfigured).toBe(false);
      expect(await postSignal("test","test")).toBeNull();
      expect(await matchModel({ ref: "test" })).toBeNull();
      expect(await postLead({ref:"test",model:"test",customerType:"private",quote:{basePrice:1,effectivePrice:1,downAmount:0,balloonAmount:0,monthlyPayment:1,months:1}})).toBeNull();
      expect(fetchSpy).not.toHaveBeenCalled();
    } finally { vi.unstubAllGlobals(); }
  });
  it("capture requires explicit release and canonical host", () => {
    expect(mayCapture("www.miame.co.il", "1")).toBe(true);
    for (const host of ["localhost","miame-il.netlify.app","deploy-preview-1--miame-il.netlify.app","www.leasing.co.il"]) expect(mayCapture(host, "1")).toBe(false);
    expect(mayCapture("www.miame.co.il","0")).toBe(false);
  });
  it("does not relay contact or emit a successful receipt until storage acknowledges", () => {
    const c = readFileSync("components/Configurator.tsx", "utf8");
    expect(c).not.toContain('fetch("/api/deal"');
    expect(c).not.toContain('fetch("/api/signal"');
    expect(c).toContain('if (ok) {');
    expect(c).toContain('setSaveError(true)');
    expect(c).toContain('mayCapture(window.location.hostname)');
    const cfg = readFileSync("next.config.js","utf8");
    expect(cfg).toContain('BUILD_CONTEXT === "production"');
    expect(cfg).toContain('process.env.MIAME_CAPTURE_ENABLED === "1"');
  });
});
