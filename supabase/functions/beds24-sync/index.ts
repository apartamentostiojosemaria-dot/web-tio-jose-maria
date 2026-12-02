// beds24-sync · RETIRED on 2026-12-02 (migration 0086).
// The Beds24 account (182120) was cancelled with full data deletion; TJM stays on MisterPlan
// and decision 34 (Beds24 as the pipe) is discarded. Nothing calls this function any more
// (crons, triggers and the Vault key were removed). It only answers 410 so a stray call fails
// loudly instead of trying the dead API. The full pipe is in git history before this commit.

Deno.serve(() =>
  new Response(JSON.stringify({ ok: false, error: "beds24-sync retirada el 2-dic-2026 (migr. 0086)" }), {
    status: 410,
    headers: { "Content-Type": "application/json" },
  })
);
