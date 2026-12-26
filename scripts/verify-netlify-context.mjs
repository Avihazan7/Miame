const SITE = "b2a7fff4-e18d-47e1-84b1-4191e5c0af2a";
const { SITE_ID, CONTEXT, COMMIT_REF, NEXT_PUBLIC_SUPABASE_URL, LEASING_API_URL, MIAME_TENANT_API_KEY } = process.env;
if (SITE_ID !== SITE) throw new Error("Not the authorized miame-il Netlify project");
if (!["production","deploy-preview","branch-deploy"].includes(CONTEXT)) throw new Error("Unrecognized Netlify context");
if (!/^[0-9a-f]{40}$/.test(COMMIT_REF || "")) throw new Error("Missing Git commit provenance");
if (LEASING_API_URL || MIAME_TENANT_API_KEY) throw new Error("Cross-platform configuration is not allowed");
if (NEXT_PUBLIC_SUPABASE_URL && new URL(NEXT_PUBLIC_SUPABASE_URL).origin !== "https://thhyfwoeybkptxvbpcmg.supabase.co") throw new Error("Wrong database origin");
console.log("MiaMe Netlify identity verified", CONTEXT, COMMIT_REF);
