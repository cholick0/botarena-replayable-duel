// BotArena screens: Arena live duel, Replay, Leaderboard, Version comparison, Developer page.
// Every screen is driven by runDuel() from the sealed-bid engine — no hard-coded results.
import { BOTS, botById, botLabel } from "./bots-reference-strategies.js";
import { runDuel, explainOrder, START_CAPACITY } from "./duel-engine-sealed-bid.js";
import { exportDuelLogJson, downloadDuelLog, importDuelLogJson } from "./export-import-duel-log-json.js";

const view = document.getElementById("view");
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const botOptions = (sel) => BOTS.map((b) => `<option value="${b.id}"${b.id === sel ? " selected" : ""}>${esc(botLabel(b))}</option>`).join("");
function setSeedBar(log) {
  document.getElementById("seedVal").textContent = log.seed;
  document.getElementById("hashVal").textContent = log.hash;
}
// Flatten both legs into one steppable timeline of 60 orders.
const timeline = (log) => log.legs.flatMap((leg) => leg.events.map((e) => ({ ...e, seatABot: botById(leg.seatA), seatBBot: botById(leg.seatB) })));

function botCard(seat, bot, ev, side) {
  const bid = side === "A" ? ev.bidA : ev.bidB;
  const valid = side === "A" ? ev.validA : ev.validB;
  const cap = side === "A" ? ev.capacityA : ev.capacityB;
  const score = side === "A" ? ev.scoreA : ev.scoreB;
  const won = ev.winner === side;
  return `<div class="botcard${won ? " winner" : ""}">
    <div class="seat">SEAT ${seat}${seat === "A" ? " · WINS TIES" : ""}</div>
    <h2 style="color:${bot.color}">${esc(botLabel(bot))}</h2><div class="blurb">${esc(bot.blurb)}</div>
    <div class="bid${bid === null ? " pass" : ""}"><small>SEALED BID</small>${bid === null ? "PASS" : bid}</div>
    <div class="verdict">${won ? "★ takes the order +" + ev.profit : valid ? "valid, but beaten" : "no valid bid"}</div>
    <div class="capbar"><i style="width:${(cap / START_CAPACITY) * 100}%;background:${bot.color}"></i></div>
    <div>capacity left <b>${cap}</b> / ${START_CAPACITY}</div>
    <div class="score">leg score <b>${score}</b></div></div>`;
}
function duelStage(log, step) {
  const evs = timeline(log);
  const ev = evs[Math.max(0, Math.min(step, evs.length - 1))];
  const strip = evs.filter((e) => e.leg === ev.leg).map((e) =>
    `<i class="${e.order === ev.order ? "cur" : ""} ${e.order < ev.order || (e.order === ev.order) ? (e.winner === "A" ? "doneA" : e.winner === "B" ? "doneB" : "doneN") : ""}">${e.order}</i>`).join("");
  const done = step >= evs.length - 1;
  const winnerName = log.winner ? botLabel(botById(log.winner)) : null;
  // Running duel total up to this step (botA is seat A in leg 1, seat B in leg 2).
  let runA = 0, runB = 0;
  evs.slice(0, step + 1).forEach((e) => {
    if (!e.winner) return;
    const botAWon = (e.leg === 1 && e.winner === "A") || (e.leg === 2 && e.winner === "B");
    if (botAWon) runA += e.profit; else runB += e.profit;
  });
  return `<div class="duel">${botCard("A", ev.seatABot, ev, "A")}
    <div class="ordercard"><div class="leg">LEG ${ev.leg} OF 2 ${ev.leg === 2 ? "· SEATS SWAPPED" : ""}</div>
      <h2>Order ${ev.order} / 30</h2>
      <div class="big">needs <b>${ev.size}</b> capacity<br>ceiling <b>${ev.ceiling}</b> pts · cost <b>${ev.cost}</b><br>
      valid bid: ${ev.cost + 1}…${ev.ceiling}${ev.ceiling <= ev.cost ? "<br><b>no valid bid exists</b>" : ""}</div>
      <div class="big" style="margin-top:8px">${done ? "final duel total" : "running duel total"}<br><b>${esc(botLabel(botById(log.botA)))} ${runA}</b> — <b>${runB} ${esc(botLabel(botById(log.botB)))}</b>
      ${done ? `<br>${winnerName ? "🏆 " + esc(winnerName) + " wins the duel" : "🤝 draw"}` : ""}</div></div>
    ${botCard("B", ev.seatBBot, ev, "B")}</div>
    <div class="strip">${strip}</div>
    <div class="why"><b>Why:</b> ${esc(explainOrder(ev, ev.seatABot, ev.seatBBot))}</div>`;
}

/* ---------------- Arena: live duel, play / pause / step ---------------- */
let arena = { botA: "marge", botB: "taktik-2", seed: "4242", step: 0, timer: null };
function renderArena() {
  const log = runDuel(arena.seed, arena.botA, arena.botB);
  setSeedBar(log);
  view.innerHTML = `<div class="controls">
    <label>Bot A<select id="aA">${botOptions(arena.botA)}</select></label>
    <label>Bot B<select id="aB">${botOptions(arena.botB)}</select></label>
    <label>Seed<input id="aSeed" value="${esc(arena.seed)}" size="10"></label>
    <button class="act" id="aNew">New duel</button>
    <button class="ghost" id="aBack">⏮ Back</button>
    <button class="act" id="aPlay">${arena.timer ? "⏸ Pause" : "▶ Play"}</button>
    <button class="ghost" id="aStep">Step ⏭</button>
    <span class="pill">step ${arena.step + 1} / 60 orders (2 legs × 30)</span></div>
    <div id="stage">${duelStage(log, arena.step)}</div>`;
  const stop = () => { clearInterval(arena.timer); arena.timer = null; };
  document.getElementById("aNew").onclick = () => {
    stop();
    arena = { botA: document.getElementById("aA").value, botB: document.getElementById("aB").value,
      seed: document.getElementById("aSeed").value.trim() || "1", step: 0, timer: null };
    renderArena();
  };
  document.getElementById("aBack").onclick = () => { stop(); arena.step = Math.max(0, arena.step - 1); renderArena(); };
  document.getElementById("aStep").onclick = () => { stop(); arena.step = Math.min(59, arena.step + 1); renderArena(); };
  document.getElementById("aPlay").onclick = () => {
    if (arena.timer) { stop(); renderArena(); return; }
    if (arena.step >= 59) arena.step = 0;
    arena.timer = setInterval(() => {
      arena.step++;
      if (arena.step >= 59) { arena.step = 59; stop(); }
      renderArena();
    }, 900);
    renderArena();
  };
}

/* ---------------- Replay: any finished duel from its seed ---------------- */
let replay = { botA: "marge", botB: "taktik", seed: "777", step: 41, imported: null };
function renderReplay() {
  const log = replay.imported || runDuel(replay.seed, replay.botA, replay.botB);
  setSeedBar(log);
  const evs = timeline(log);
  const rows = evs.map((e, i) => `<tr class="${i === replay.step ? "cur" : ""}"><td>${e.leg}</td><td>${e.order}</td>
    <td class="num">${e.size}</td><td class="num">${e.ceiling}</td>
    <td class="num">${e.bidA ?? "pass"}</td><td class="num">${e.bidB ?? "pass"}</td>
    <td>${e.winner ? esc(botLabel(e.winner === "A" ? e.seatABot : e.seatBBot)) : "nobody"}</td>
    <td class="num">${e.profit ? "+" + e.profit : "—"}</td><td>${esc(e.reason)}</td></tr>`).join("");
  view.innerHTML = `<h1 class="page">Replay — step through every order</h1>
    <p class="sub">Open any finished duel from its seed and two bots. The same seed always rebuilds the identical log; check the hash above.</p>
    <div class="controls"><label>Bot A<select id="rA">${botOptions(replay.botA)}</select></label>
    <label>Bot B<select id="rB">${botOptions(replay.botB)}</select></label>
    <label>Seed<input id="rSeed" value="${esc(replay.seed)}" size="10"></label>
    <button class="act" id="rOpen">Open replay</button>
    <button class="ghost" id="rBack">⏮ Back</button><button class="ghost" id="rStep">Step ⏭</button>
    <label style="flex:1">Order <span id="rPos">${replay.step + 1} / 60</span>
    <input type="range" id="rRange" min="0" max="59" value="${replay.step}" style="width:100%"></label></div>
    <div id="stage">${duelStage(log, replay.step)}</div>
    <table><tr><th>Leg</th><th>#</th><th class="num">Size</th><th class="num">Ceiling</th><th class="num">Bid A</th><th class="num">Bid B</th><th>Winner</th><th class="num">Profit</th><th>Why it was won / lost</th></tr>${rows}</table>`;
  document.getElementById("rOpen").onclick = () => {
    replay = { botA: document.getElementById("rA").value, botB: document.getElementById("rB").value,
      seed: document.getElementById("rSeed").value.trim() || "1", step: 0, imported: null };
    renderReplay();
  };
  const go = (s) => { replay.step = Math.max(0, Math.min(59, s)); renderReplay(); };
  document.getElementById("rBack").onclick = () => go(replay.step - 1);
  document.getElementById("rStep").onclick = () => go(replay.step + 1);
  document.getElementById("rRange").oninput = (e) => go(Number(e.target.value));
}

/* ---------------- Leaderboard: round-robin, both seat orders ---------------- */
export function computeLeaderboard(seeds = ["101", "202", "303", "404", "505", "606"]) {
  const table = new Map(BOTS.map((b) => [b.id, { bot: b, w: 0, d: 0, l: 0, pts: 0, score: 0, duels: 0 }]));
  for (let i = 0; i < BOTS.length; i++) for (let j = i + 1; j < BOTS.length; j++) {
    for (const seed of seeds) for (const [x, y] of [[BOTS[i], BOTS[j]], [BOTS[j], BOTS[i]]]) {
      const log = runDuel(seed, x.id, y.id); // each pair, both seat orders
      const rx = table.get(x.id), ry = table.get(y.id);
      rx.duels++; ry.duels++; rx.score += log.totalA; ry.score += log.totalB;
      if (log.winner === x.id) { rx.w++; ry.l++; rx.pts += 3; }
      else if (log.winner === y.id) { ry.w++; rx.l++; ry.pts += 3; }
      else { rx.d++; ry.d++; rx.pts++; ry.pts++; }
    }
  }
  return [...table.values()].sort((a, b) => b.pts - a.pts || b.score / b.duels - a.score / a.duels);
}
function renderBoard() {
  const rows = computeLeaderboard();
  setSeedBar(runDuel("101", BOTS[0].id, BOTS[1].id));
  view.innerHTML = `<h1 class="page">Leaderboard — round-robin of all built-in bots</h1>
    <p class="sub">Every pair meets on 6 fixed seeds in both seat orders (each duel itself is two legs, seats swapped).
    League points: 3 per win, 1 per draw. Fully deterministic — rerun it and the table is identical.</p>
    <table><tr><th>#</th><th>Bot</th><th class="num">Duels</th><th class="num">Wins</th><th class="num">Draws</th>
    <th class="num">Losses</th><th class="num">League pts</th><th class="num">Avg score / duel</th></tr>
    ${rows.map((r, i) => `<tr><td>${i === 0 ? "🏆" : i + 1}</td><td><b style="color:${r.bot.color}">${esc(botLabel(r.bot))}</b><br><small>${esc(r.bot.blurb)}</small></td>
      <td class="num">${r.duels}</td><td class="num">${r.w}</td><td class="num">${r.d}</td><td class="num">${r.l}</td>
      <td class="num"><b>${r.pts}</b></td><td class="num">${(r.score / r.duels).toFixed(1)}</td></tr>`).join("")}</table>`;
}

/* ---------------- Version comparison: X vs Y, same opponents, same seeds ---------------- */
let compare = { x: "taktik", y: "taktik-2" };
export function compareVersions(xId, yId, opponentIds, seeds = ["11", "22", "33", "44", "55"]) {
  const perOpponent = [], changed = [];
  let xScore = 0, yScore = 0, xWins = 0, yWins = 0;
  for (const oppId of opponentIds) {
    let xs = 0, ys = 0, xw = 0, yw = 0;
    for (const seed of seeds) {
      const lx = runDuel(seed, xId, oppId), ly = runDuel(seed, yId, oppId);
      xs += lx.totalA; ys += ly.totalA;
      if (lx.winner === xId) xw++; if (ly.winner === yId) yw++;
      const ex = timeline(lx), ey = timeline(ly);
      ex.forEach((e, i) => {
        const f = ey[i];
        // The compared bot is botA: seat A in leg 1, seat B in leg 2 (seats swapped).
        const tookIt = (e) => (e.leg === 1 && e.winner === "A") || (e.leg === 2 && e.winner === "B");
        const xTook = tookIt(e), yTook = tookIt(f);
        if (xTook !== yTook || (xTook && e.profit !== f.profit)) {
          changed.push({ opp: botLabel(botById(oppId)), seed, leg: e.leg, order: e.order, size: e.size, ceiling: e.ceiling,
            x: xTook ? `took it +${e.profit}` : "did not take it", y: yTook ? `took it +${f.profit}` : "did not take it" });
        }
      });
    }
    perOpponent.push({ opp: botById(oppId), xs, ys, xw, yw, diff: ys - xs });
    xScore += xs; yScore += ys; xWins += xw; yWins += yw;
  }
  return { perOpponent, changed, xScore, yScore, xWins, yWins, diff: yScore - xScore };
}
function renderCompare() {
  const opponents = BOTS.filter((b) => b.id !== compare.x && b.id !== compare.y).slice(0, 3).map((b) => b.id);
  const r = compareVersions(compare.x, compare.y, opponents);
  const xb = botById(compare.x), yb = botById(compare.y);
  setSeedBar(runDuel("11", compare.x, opponents[0]));
  view.innerHTML = `<h1 class="page">Version comparison — same opponents, same seeds</h1>
    <p class="sub">Version X and version Y each face the same three opponents on seeds 11, 22, 33, 44, 55.
    Only the bot version changes, so every difference below is caused by the version.</p>
    <div class="controls"><label>Version X<select id="cX">${botOptions(compare.x)}</select></label>
    <label>Version Y<select id="cY">${botOptions(compare.y)}</select></label>
    <button class="act" id="cRun">Compare</button>
    <span class="pill">opponents: ${opponents.map((id) => esc(botLabel(botById(id)))).join(", ")}</span></div>
    <table><tr><th>Opponent</th><th class="num">${esc(botLabel(xb))} score (wins)</th><th class="num">${esc(botLabel(yb))} score (wins)</th><th class="num">Difference Y − X</th></tr>
    ${r.perOpponent.map((p) => `<tr><td><b style="color:${p.opp.color}">${esc(botLabel(p.opp))}</b></td>
      <td class="num">${p.xs} (${p.xw}/5)</td><td class="num">${p.ys} (${p.yw}/5)</td>
      <td class="num"><b>${p.diff >= 0 ? "+" : ""}${p.diff}</b></td></tr>`).join("")}
    <tr><td><b>Total</b></td><td class="num"><b>${r.xScore} (${r.xWins} wins)</b></td><td class="num"><b>${r.yScore} (${r.yWins} wins)</b></td>
    <td class="num"><b>${r.diff >= 0 ? "+" : ""}${r.diff}</b></td></tr></table>
    <div class="panel changed" style="margin-top:14px"><h3>Orders where the result changed (${r.changed.length})</h3>
    ${r.changed.length ? r.changed.map((c) => `<div>vs ${esc(c.opp)} · seed ${c.seed} · leg ${c.leg} order ${c.order} (size ${c.size}, ceiling ${c.ceiling}):
      ${esc(botLabel(xb))} ${c.x} → ${esc(botLabel(yb))} ${c.y}</div>`).join("") : "No order changed — the versions played identically on these seeds."}</div>`;
  document.getElementById("cRun").onclick = () => {
    compare = { x: document.getElementById("cX").value, y: document.getElementById("cY").value };
    renderCompare();
  };
}

/* ---------------- Developer page: bot interface + JSON export/import ---------------- */
function renderDev() {
  const log = runDuel(arena.seed, arena.botA, arena.botB);
  setSeedBar(log);
  view.innerHTML = `<h1 class="page">Developer — write a bot, export a duel</h1>
  <p class="sub">A bot is one JavaScript function. It sees only the order size, the price ceiling and its own
  remaining capacity, and returns an integer bid or <code>null</code> to pass.</p>
  <div class="grid2"><div class="panel"><h3>Bot interface</h3>
  <pre>// bid(visibleState) -&gt; integer bid | null (pass)
// visibleState = {
//   orderIndex, ordersLeft,   // 1..30, then counting down
//   size, ceiling, cost,      // this order; cost = 3 * size
//   capacityLeft, ownScore,   // your own state only
//   leg,                      // 1 or 2 (seats swap in leg 2)
//   random,                   // seeded: random() in [0,1)
// }
// A bid counts only if cost &lt; bid &lt;= ceiling
// and capacityLeft &gt;= size. Lowest valid bid
// wins; seat A wins equal bids. Winner spends
// size capacity and earns bid - cost.
export const myBot = {
  id: "my-bot", name: "MyBot", version: "1.0",
  bid: (s) =&gt; s.capacityLeft &lt; s.size ? null
    : Math.min(s.ceiling, s.cost + 2),
};</pre>
  <p>Add it to the <code>BOTS</code> list in <code>game/src/bots-reference-strategies.js</code> and it appears in
  Arena, Replay, Leaderboard and Version compare. Keep it deterministic: use <code>s.random()</code>, never
  <code>Math.random()</code>, or replays will not reproduce.</p></div>
  <div class="panel"><h3>Duel log — JSON export / import</h3>
  <p>Current duel: seed <b>${esc(log.seed)}</b>, hash <b>${log.hash}</b>,
  ${esc(botLabel(botById(log.botA)))} ${log.totalA} — ${log.totalB} ${esc(botLabel(botById(log.botB)))}.</p>
  <div class="controls"><button class="act" id="dDownload">⬇ Export JSON file</button>
  <button class="ghost" id="dCopy">Copy JSON</button>
  <label>Import file<input type="file" id="dFile" accept=".json,application/json"></label></div>
  <textarea id="dText" placeholder="…or paste a duel log JSON here, then Import">${esc(exportDuelLogJson(log).slice(0, 600))}…</textarea>
  <div class="controls"><button class="act" id="dImport">Import &amp; verify hash</button></div>
  <div class="msg" id="dMsg"></div></div></div>`;
  const msg = (t, ok) => { const m = document.getElementById("dMsg"); m.textContent = t; m.className = "msg " + (ok ? "ok" : "err"); };
  document.getElementById("dDownload").onclick = () => downloadDuelLog(log);
  document.getElementById("dCopy").onclick = async () => {
    document.getElementById("dText").value = exportDuelLogJson(log);
    try { await navigator.clipboard.writeText(exportDuelLogJson(log)); msg("Full duel log JSON copied.", true); }
    catch { msg("JSON is in the box above — copy it manually.", true); }
  };
  const doImport = (text) => {
    const r = importDuelLogJson(text);
    if (!r.ok) return msg(r.error, false);
    replay = { botA: r.log.botA, botB: r.log.botB, seed: r.log.seed, step: 0, imported: r.log };
    msg(r.message + " Open the Replay tab to step through it.", true);
    setSeedBar(r.log);
  };
  document.getElementById("dImport").onclick = () => doImport(document.getElementById("dText").value);
  document.getElementById("dFile").onchange = async (e) => { if (e.target.files[0]) doImport(await e.target.files[0].text()); };
}

/* ---------------- Tabs + screenshot states (?shot=arena|replay|board|compare) ---------------- */
const renderers = { arena: renderArena, replay: renderReplay, board: renderBoard, compare: renderCompare, dev: renderDev };
function show(tab) {
  document.querySelectorAll("#tabs button").forEach((b) => b.classList.toggle("on", b.dataset.tab === tab));
  if (tab !== "arena" && arena.timer) { clearInterval(arena.timer); arena.timer = null; }
  renderers[tab]();
}
document.querySelectorAll("#tabs button").forEach((b) => (b.onclick = () => show(b.dataset.tab)));
const q = new URLSearchParams(location.search);
if (q.get("seed")) { arena.seed = q.get("seed"); replay.seed = q.get("seed"); }
const shot = q.get("shot");
if (shot === "arena") { arena.step = 9; show("arena"); }
else if (shot === "replay") { replay.step = 41; show("replay"); }
else if (shot === "board") show("board");
else if (shot === "compare") show("compare");
else show("arena");
