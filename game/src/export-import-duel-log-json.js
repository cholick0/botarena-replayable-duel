// JSON export and import of a full duel log, with hash verification on import.
import { hashDuelLog, runDuel } from "./duel-engine-sealed-bid.js";

export function exportDuelLogJson(log) {
  return JSON.stringify(log, null, 2);
}

export function downloadDuelLog(log) {
  const blob = new Blob([exportDuelLogJson(log)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `botarena-duel-seed-${log.seed}-${log.hash}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

// Import never trusts the file: it re-runs the duel from seed+bots and checks the hash matches.
export function importDuelLogJson(text) {
  let parsed;
  try { parsed = JSON.parse(text); } catch { return { ok: false, error: "Not valid JSON." }; }
  if (!parsed || parsed.app !== "BotArena" || !parsed.seed || !parsed.botA || !parsed.botB) {
    return { ok: false, error: "Not a BotArena duel log (needs app, seed, botA, botB)." };
  }
  const recomputedHash = hashDuelLog(parsed);
  if (parsed.hash && parsed.hash !== recomputedHash) {
    return { ok: false, error: `Hash mismatch: file says ${parsed.hash}, contents hash to ${recomputedHash}. Log was edited.` };
  }
  const fresh = runDuel(parsed.seed, parsed.botA, parsed.botB);
  if (fresh.hash !== recomputedHash) {
    return { ok: false, error: "Log does not reproduce from its seed and bots — refusing to replay it as-is." };
  }
  return { ok: true, log: fresh, message: `Imported and verified: seed ${fresh.seed}, hash ${fresh.hash} reproduces exactly.` };
}
