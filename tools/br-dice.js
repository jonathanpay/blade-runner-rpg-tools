/* br-dice.js — the dice the Blade Runner tools share.
 *
 * Pure logic, no DOM and no storage. Rules are in _notes/br-tools-prd.md, section 8.1
 * and 8.2. Load as a plain script before the page's own code:
 *     <script src="/tools/br-dice.js"></script>
 * then use window.BrDice. The tests load this same file.
 *
 * Every function that rolls takes an rng (a function returning a number in [0, 1)).
 * Leave it out for Math.random, or pass BrDice.seeded(n) for repeatable rolls.
 */
(function () {
  "use strict";

  /* Rating to die. Attributes and skills share the map. */
  const LEVELS = ["A", "B", "C", "D"];
  const DIE = { A: 12, B: 10, C: 8, D: 6 };

  const PHYSICAL = ["strength", "agility"];
  const MENTAL = ["intelligence", "empathy"];

  function seeded(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function rollDie(sides, rng) {
    return 1 + Math.floor((rng || Math.random)() * sides);
  }

  /* A D3 is a D6 halved, rounded up. */
  function rollD3(rng) {
    return Math.ceil(rollDie(6, rng) / 2);
  }

  function dieSize(level) {
    const size = DIE[String(level || "").toUpperCase()];
    if (!size) throw new Error("Unknown rating: " + level);
    return size;
  }

  /* 6 or more is one success; 10 or more (D10 and D12 only) is two. */
  function successesOf(face) {
    return face >= 10 ? 2 : face >= 6 ? 1 : 0;
  }

  /* The Base Dice for a roll. Advantage adds a third die the same type as the lower of
   * the two; disadvantage removes the lower. Advantages and disadvantages cancel one for
   * one, and after that at most one of either counts. Help is an advantage whose extra
   * die is the helper's skill die rather than a copy of the lower one. */
  function buildPool(opts) {
    const o = opts || {};
    const attr = dieSize(o.attribute);
    const skill = dieSize(o.skill);
    let advantage = Math.max(0, o.advantage | 0);
    const disadvantage = Math.max(0, o.disadvantage | 0);
    if (o.help) advantage += 1;
    const net = advantage - disadvantage;
    const low = Math.min(attr, skill);
    const high = Math.max(attr, skill);
    let dice = [attr, skill];
    let modifier = 0;
    if (net > 0) {
      modifier = 1;
      dice.push(o.help ? dieSize(o.help) : low);
    } else if (net < 0) {
      modifier = -1;
      dice = [high];
    }
    return { dice, modifier };
  }

  function summarise(dice) {
    const successes = dice.reduce((n, d) => n + successesOf(d.face), 0);
    return {
      dice,
      successes,
      success: successes >= 1,
      critical: successes >= 2,
      ones: dice.filter(d => d.face === 1).length
    };
  }

  function rollPool(sizes, rng) {
    return summarise(sizes.map(sides => ({ sides, face: rollDie(sides, rng) })));
  }

  /* Roll a skill: pass {attribute, skill, advantage, disadvantage, help}. */
  function roll(opts, rng) {
    const pool = buildPool(opts);
    const result = rollPool(pool.dice, rng);
    result.modifier = pool.modifier;
    result.pushes = 0;
    result.costs = [];
    return result;
  }

  /* What a push costs, per the 1s showing after the re-roll. Damage for Strength and
   * Agility rolls, stress for Intelligence and Empathy. A Replicant always takes stress.
   * A roll on any other attribute (Driving uses the vehicle's) has no stated type, so
   * the type comes back as "unspecified" and the table decides. */
  function costType(attribute, replicant) {
    if (replicant) return "stress";
    const a = String(attribute || "").toLowerCase();
    if (PHYSICAL.includes(a)) return "damage";
    if (MENTAL.includes(a)) return "stress";
    return "unspecified";
  }

  /* Push a roll: every die not showing a 1 is re-rolled, successes included, and every
   * die counts afterwards. Humans push once, Replicants twice. Only active rolls can be
   * pushed. The cost is one point per 1 now showing on the Base Dice, counting 1s kept
   * from the earlier roll. If a Replicant pushes twice, each push is charged on the 1s
   * showing after it; the book does not say whether the first push's 1s are charged
   * again, so the costs are returned per push for the table to decide. */
  function push(result, opts, rng) {
    const o = opts || {};
    const limit = o.replicant ? 2 : 1;
    const used = result.pushes || 0;
    if (o.passive) return { ok: false, reason: "passive" };
    if (used >= limit) return { ok: false, reason: "limit" };
    const dice = result.dice.map(d => (d.face === 1 ? { sides: d.sides, face: 1 } : { sides: d.sides, face: rollDie(d.sides, rng) }));
    const next = summarise(dice);
    next.modifier = result.modifier;
    next.pushes = used + 1;
    const cost = { type: costType(o.attribute, o.replicant), amount: next.ones };
    next.costs = (result.costs || []).concat([cost]);
    return { ok: true, result: next, cost };
  }

  /* Opposed roll: each of the opponent's successes cancels one of the active party's.
   * More successes wins; equal is a tie, which normally fails the active party. */
  function opposed(active, opponent) {
    const a = active.successes;
    const b = opponent.successes;
    return {
      net: Math.max(0, a - b),
      winner: a > b ? "active" : a < b ? "opponent" : "tie"
    };
  }

  /* Exact chance that an initial roll of these dice has at least one success. */
  function chanceOfSuccess(sizes) {
    return 1 - sizes.reduce((p, s) => p * (5 / s), 1);
  }

  window.BrDice = {
    LEVELS, DIE, seeded, rollDie, rollD3, dieSize, successesOf,
    buildPool, rollPool, roll, push, opposed, costType, chanceOfSuccess
  };
})();
