// Sealed-bid duel engine: 30 orders, 24 capacity, cost 3/unit, lowest valid bid wins,
// fixed seat-A priority on equal bids, sequence played twice with seats swapped.
import { botById, botLabel } from "./bots-reference-strategies.js";

export const ORDERS_PER_DUEL = 30;
export const START_CAPACITY = 24;
export const COST_PER_UNIT = 3;
export const SEAT_PRIORITY = "Seat A wins equal bids (fixed)";

// Deterministic string seed -> PRNG (xmur3-style hash + mulberry32). No Math.random anywhere.
export function seededRandom(seedText) {
  let h = 1779033703 ^ seedText.length;
  for (let i = 0; i < seedText.length; i++) {
    h = Math.imul(h ^ seedText.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  let a = h >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function generateOrders(seed) {
  const rnd = seededRandom(`botarena:orders:${seed}`);
  return Array.from({ length: ORDERS_PER_DUEL }, (_, i) => ({
    index: i + 1,
    size: 1 + Math.floor(rnd() * 5),        // 1..5 capacity units
    ceiling: 8 + Math.floor(rnd() * 21),    // pays at most 8..28 points
  }));
}

function judgeBid(raw, order, capacityLeft) {
  const cost = order.size * COST_PER_UNIT;
  if (raw === null || raw === undefined) return { bid: null, valid: false, why: "passed" };
  if (!Number.isInteger(raw)) return { bid: raw, valid: false, why: "not an integer bid" };
  if (capacityLeft < order.size) return { bid: raw, valid: false, why: `only ${capacityLeft} capacity left, order needs ${order.size}` };
  if (raw <= cost) return { bid: raw, valid: false, why: `bid ${raw} is not above cost ${cost}` };
  if (raw > order.ceiling) return { bid: raw, valid: false, why: `bid ${raw} is above ceiling ${order.ceiling}` };
  return { bid: raw, valid: true, why: "valid" };
}

function playLeg(seed, orders, seatABot, seatBBot, leg) {
  const cap = { A: START_CAPACITY, B: START_CAPACITY };
  const score = { A: 0, B: 0 };
  const events = orders.map((order, i) => {
    const cost = order.size * COST_PER_UNIT;
    const stateFor = (seat, bot) => ({
      orderIndex: i + 1, ordersLeft: ORDERS_PER_DUEL - i, size: order.size,
      ceiling: order.ceiling, cost, capacityLeft: cap[seat], ownScore: score[seat], leg,
      random: seededRandom(`botarena:bot:${seed}:${bot.id}:leg${leg}:order${i + 1}`),
    });
    const a = judgeBid(seatABot.bid(stateFor("A", seatABot)), order, cap.A);
    const b = judgeBid(seatBBot.bid(stateFor("B", seatBBot)), order, cap.B);
    let winner = null, reason;
    if (a.valid && b.valid) {
      if (a.bid < b.bid) { winner = "A"; reason = `${botLabel(seatABot)} bid lower (${a.bid} < ${b.bid})`; }
      else if (b.bid < a.bid) { winner = "B"; reason = `${botLabel(seatBBot)} bid lower (${b.bid} < ${a.bid})`; }
      else { winner = "A"; reason = `equal bids ${a.bid} — fixed seat priority: seat A (${botLabel(seatABot)}) wins`; }
    } else if (a.valid) { winner = "A"; reason = `only ${botLabel(seatABot)} bid validly (${botLabel(seatBBot)} ${b.why})`; }
    else if (b.valid) { winner = "B"; reason = `only ${botLabel(seatBBot)} bid validly (${botLabel(seatABot)} ${a.why})`; }
    else reason = `no valid bid (${botLabel(seatABot)} ${a.why}; ${botLabel(seatBBot)} ${b.why}) — order goes to nobody`;
    let profit = 0;
    if (winner) {
      const winBid = winner === "A" ? a.bid : b.bid;
      profit = winBid - cost;
      cap[winner] -= order.size;
      score[winner] += profit;
    }
    return {
      leg, order: order.index, size: order.size, ceiling: order.ceiling, cost,
      bidA: a.bid, bidB: b.bid, validA: a.valid, validB: b.valid,
      winner, profit, reason,
      capacityA: cap.A, capacityB: cap.B, scoreA: score.A, scoreB: score.B,
    };
  });
  return { leg, seatA: seatABot.id, seatB: seatBBot.id, events, scoreA: score.A, scoreB: score.B };
}

// A duel: the same 30-order sequence twice, seats swapped, capacity reset to 24 each leg.
export function runDuel(seed, botAId, botBId) {
  const botA = botById(botAId), botB = botById(botBId);
  const orders = generateOrders(seed);
  const legs = [playLeg(seed, orders, botA, botB, 1), playLeg(seed, orders, botB, botA, 2)];
  const totalA = legs[0].scoreA + legs[1].scoreB; // botA sits in seat B in leg 2
  const totalB = legs[0].scoreB + legs[1].scoreA;
  const log = {
    app: "BotArena", logVersion: 1, seed: String(seed),
    botA: botA.id, botB: botB.id, seatPriority: SEAT_PRIORITY,
    rules: { orders: ORDERS_PER_DUEL, startCapacity: START_CAPACITY, costPerUnit: COST_PER_UNIT },
    orders, legs, totalA, totalB,
    winner: totalA > totalB ? botA.id : totalB > totalA ? botB.id : null,
  };
  log.hash = hashDuelLog(log);
  return log;
}

// Short stable hash of the canonical log (cyrb53 pair -> 13 hex chars).
export function hashDuelLog(log) {
  const { hash, ...rest } = log;
  const text = JSON.stringify(rest);
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const ch = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return ((h2 >>> 0).toString(16).padStart(8, "0") + (h1 >>> 0).toString(16).padStart(8, "0")).slice(0, 13);
}

export function explainOrder(event, seatABot, seatBBot) {
  const who = event.winner === "A" ? botLabel(seatABot) : event.winner === "B" ? botLabel(seatBBot) : null;
  if (!who) return `Nobody takes order ${event.order}. ${event.reason}. Capacity and scores are unchanged.`;
  return `${who} takes order ${event.order}: ${event.reason}. It spends ${event.size} capacity and earns bid − cost = ${event.profit} points.`;
}
