// Reference bot strategies for BotArena. A bot is bid(visibleState) -> integer bid | null (pass).
// visibleState: {orderIndex, ordersLeft, size, ceiling, cost, capacityLeft, ownScore, leg, random}
// Only the order size, the price ceiling and the bot's own remaining capacity are visible,
// exactly as the sealed-bid rules state. random() is seeded, so every bot is deterministic.

function clampBid(want, s) {
  const bid = Math.round(want);
  if (s.capacityLeft < s.size) return null;          // not enough capacity: must pass
  if (bid <= s.cost || bid > s.ceiling) return null; // no profitable valid bid exists for us
  return bid;
}
const marginRoom = (s) => s.ceiling - s.cost; // points of headroom above cost

export const BOTS = [
  {
    id: "sprint", name: "Sprint", version: "1.0", color: "#ffb020",
    blurb: "Bids cost+1 to win volume; passes only when capacity runs out.",
    bid: (s) => clampBid(s.cost + 1, s),
  },
  {
    id: "marge", name: "Marge", version: "1.0", color: "#38d6a4",
    blurb: "Bids for margin: asks cost + 60% of the headroom, skips thin orders.",
    bid: (s) => (marginRoom(s) < 4 ? null : clampBid(s.cost + marginRoom(s) * 0.6, s)),
  },
  {
    id: "taktik", name: "Taktik", version: "1.0", color: "#5aa2ff",
    blurb: "Adapts to remaining capacity and orders left: cheap when capacity is plentiful, dear when scarce.",
    bid: (s) => {
      const pressure = s.capacityLeft / Math.max(1, s.ordersLeft); // capacity per remaining order
      const share = pressure > 1.6 ? 0.18 : pressure > 0.9 ? 0.38 : 0.62;
      return clampBid(s.cost + Math.max(1, marginRoom(s) * share), s);
    },
  },
  {
    id: "zufall-fix", name: "Zufall-fix", version: "1.0", color: "#e26ee5",
    blurb: "Seeded pseudo-random: same seed, same bids, every time.",
    bid: (s) => {
      if (marginRoom(s) < 1) return null;
      return clampBid(s.cost + 1 + Math.floor(s.random() * marginRoom(s)), s);
    },
  },
  {
    id: "taktik-2", name: "Taktik", version: "2.0", color: "#8fd0ff",
    blurb: "Taktik 2.0: prices scarcity by expected future order size and protects late capacity.",
    bid: (s) => {
      const expectedNeed = s.ordersLeft * 3; // average order is 3 units
      const scarcity = Math.min(1, expectedNeed / Math.max(1, s.capacityLeft * 2.2));
      const late = s.ordersLeft <= 6 ? -0.12 : 0; // spend leftover capacity late
      const share = 0.12 + scarcity * 0.55 + late;
      if (marginRoom(s) >= 2 && s.size >= 4 && share > 0.6) return null; // skip dear big orders
      return clampBid(s.cost + Math.max(1, marginRoom(s) * share), s);
    },
  },
  {
    id: "marge-2", name: "Marge", version: "2.0", color: "#7fe7c4",
    blurb: "Marge 2.0: margin target that relaxes as the leg runs out of orders.",
    bid: (s) => {
      const relax = s.ordersLeft <= 8 ? 0.32 : s.ordersLeft <= 16 ? 0.45 : 0.58;
      return marginRoom(s) < 3 ? null : clampBid(s.cost + marginRoom(s) * relax, s);
    },
  },
];

export const botById = (id) => BOTS.find((b) => b.id === id) || BOTS[0];
export const botLabel = (b) => `${b.name} ${b.version}`;
