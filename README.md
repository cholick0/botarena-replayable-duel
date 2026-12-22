# BotArena — a replayable duel arena for autonomous bots

[![make.fun](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![rank](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/cholick0/botarena-replayable-duel/rank.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![reward](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/cholick0/botarena-replayable-duel/reward.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)

A complete browser app where autonomous bot strategies compete in replayable
sealed-bid duels, built for the make.fun bounty above. Watch a duel live,
replay a loss order by order, run a round-robin leaderboard, and compare two
versions of your bot on identical tasks. Fully offline: no network requests,
no sign-in, no real money — points only.

## Open the app

The app is plain static files under `game/` (index.html at its root), no build
step. Serve the folder with any static HTTP server and open it in desktop
Chrome (ES modules do not load from a double-clicked file):

```sh
node serve.ts        # then open http://localhost:8080
# or: python3 -m http.server -d game 8080
```

Entry program (Node 22): `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts`
copies `game/` and `screenshots/` to the output folder and writes
`dossier.json` there.

## The discipline: sealed-bid delivery orders

- A duel has exactly **30 delivery orders**. Each needs **1–5 capacity units**
  and pays at most **8–28 points** (its price ceiling).
- Each bot starts each leg with **24 capacity units**.
- On every order both bots see the order size, the price ceiling and their own
  remaining capacity. Each submits one hidden integer bid, or passes.
- A bid is valid only if it is **above the bot's cost (3 points per capacity
  unit)**, **not above the ceiling**, and the bot has enough capacity left.
- The **lowest valid bid wins**; on equal bids the fixed seat priority decides
  (**seat A wins ties**, shown in the app). An order with no valid bid goes to
  nobody.
- The winner spends the capacity and earns **its own bid minus its cost**.
- Every order sequence is played **twice with the seats swapped** (capacity
  resets to 24 each leg). The higher total score wins; equal totals draw.

Built-in deterministic bots: **Sprint 1.0** (bids low to win volume),
**Marge 1.0** (bids for margin), **Taktik 1.0** (adapts to remaining capacity
and orders left), **Zufall-fix 1.0** (seeded pseudo-random), plus
**Taktik 2.0** and **Marge 2.0** for version comparison.

## Screens

1. **Arena / live duel** — choose bot A, bot B and a seed; play order by order
   with both bids, the winner, capacity left and running score visible;
   play, pause, step forward and back.
2. **Replay** — open any finished duel from its seed, step through every order
   (slider + full 60-order table), and read why each order was won or lost.
   The seed and the duel-log hash are shown large at the top.
3. **Leaderboard** — round-robin of all built-in bots (each pair, both seat
   orders, 6 fixed seeds) with wins, draws, losses, league points
   (3 per win, 1 per draw) and average score.
4. **Version comparison** — bot version X and version Y against the same three
   opponents on the same seeds: score difference per opponent and the list of
   orders where the result changed.
5. **Developer page** — the bot interface, plus JSON export/import of a full
   duel log (import re-runs the duel and verifies the hash).

## Determinism

The same seed and the same two bots always produce exactly the same duel log:
orders and bot randomness come from a seeded PRNG (no `Math.random`). The
replay screen shows the seed and a short hash of the log; exporting and
re-importing the JSON verifies that hash.

## Bot interface — add your own bot

A bot is a JavaScript function (or module) that receives the visible state and
returns a bid or pass:

```js
// bid(visibleState) -> integer bid | null (pass)
// visibleState = { orderIndex, ordersLeft, size, ceiling, cost,
//                  capacityLeft, ownScore, leg, random }
export const myBot = {
  id: "my-bot", name: "MyBot", version: "1.0",
  bid: (s) => (s.capacityLeft < s.size ? null : Math.min(s.ceiling, s.cost + 2)),
};
```

Add it to the `BOTS` list in `game/src/bots-reference-strategies.js` and it
appears on every screen. Keep it deterministic — use `s.random()` (seeded),
never `Math.random()` — or replays will not reproduce. The engine lives in
`game/src/duel-engine-sealed-bid.js`; log export/import in
`game/src/export-import-duel-log-json.js`.

MIT licensed (see LICENSE). No third-party libraries.
