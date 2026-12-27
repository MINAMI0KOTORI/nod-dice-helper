// Pure scoring and decision rules, shared by the offline page and the Node tests.
const DiceRules = (() => {
  "use strict";

  const PAIR_POINTS = [0, 350, 100, 120, 150, 200, 250];
  const sum = (values) => values.reduce((total, value) => total + value, 0);
  const count = (values, face) => values.filter((n) => n === face).length;
  const isThreePairs = (values) => values.length === 6 &&
    new Set(values).size === 3 && values.every((n) => count(values, n) === 2);

  function context(input) {
    const ctx = {
      badge: "fate", level: 6, turnScore: 0, enemyHp: 1800, roll: 1,
      weather: "normal", turn: 1, tube: 1, marks: 0, heat: 0,
      elixirNumber: 0, elixirLeft: 4, ...input
    };
    ctx.elixirLeft = Math.min(ctx.elixirLeft, ctx.level >= 6 ? 4 : 3);
    ctx.elixir = ctx.badge === "elixir" && ctx.elixirLeft > 0 ? ctx.elixirNumber : 0;
    ctx.blazing = ctx.badge === "flare" && ctx.heat >= (ctx.level >= 6 ? 7 : 8);
    ctx.markedTwo = ctx.badge === "everlight" && (ctx.marks === 4 || (ctx.marks === 3 && ctx.roll === 1));
    ctx.goldTwo = ctx.badge === "everlight" && ctx.pureGold;
    ctx.star = ctx.badge === "ensemble" && ctx.startrace && !ctx.hasCombo;
    return ctx;
  }

  // Weather affects points. Direct damage and settlement-only damage are separate.
  function settlement(score, direct, ctx) {
    const abundance = ctx.weather === "abundance12";
    const fourth = abundance && ctx.tube === 3 && ctx.roll === 4 ? 300 : 0;
    const base = score + fourth;
    const reduced = abundance && ctx.turn <= 2;
    const points = reduced ? Math.floor(base * 7 / 10) : base;
    const protectedHp = ctx.weather === "tilt2" && !ctx.hasCombo;
    const damage = protectedHp ? Math.min(ctx.enemyHp - 1, points + direct) : points + direct;
    return {
      fourth, base, reduced, points, damage, protectedHp, enough: damage >= ctx.enemyHp,
      left: Math.max(0, ctx.enemyHp - damage),
      comboHeal: abundance && ctx.tube >= 2 ? 500 : 0
    };
  }

  function straight(values, ctx) {
    const size = values.length;
    if (size < (ctx.badge === "ensemble" ? 3 : 5)) return null;
    const faces = [...values].sort((a, b) => a - b);
    let best = null;
    for (let start = 1; start <= 7 - size; start++) {
      const run = Array.from({ length: size }, (_, i) => start + i);
      const normal = faces.every((n, i) => n === run[i]);
      let replacement = 0;
      if (!normal) {
        if (!ctx.star || faces[0] !== 1) continue;
        const fixed = faces.slice(1);
        if (new Set(fixed).size !== fixed.length || !fixed.every((n) => run.includes(n))) continue;
        replacement = run.find((n) => !fixed.includes(n));
      }
      // The notes only give a confirmed value for three, five and six in a row.
      const score = size === 6 ? 1500 : size === 5 && start === 2 ? 750 :
        size === 4 ? (ctx.fourScore || 500) : 500;
      if (best && best.score >= score) continue;
      const estimated = size === 4 && !ctx.fourScore;
      best = {
        kind: "straight", score, replacement, estimated,
        label: `${start}–${start + size - 1} 顺子` +
          (replacement ? `（星痕 1→${replacement}）` : "") + (estimated ? "（估分）" : "")
      };
    }
    return best;
  }

  function group(values, ctx) {
    const n = values[0];
    const size = values.length;
    if (size === 1) {
      if (n === 1 || n === 5) {
        const score = (n === 1 ? 100 : 50) * (ctx.badge === "bedrock" ? 1.5 : 1);
        return { kind: "single", score, label: `单 ${n}` };
      }
      if (n === ctx.elixir) return { kind: "elixir", score: 0, label: `灵药 ${n}` };
      if (n === 2 && (ctx.markedTwo || ctx.goldTwo)) return { kind: "two", score: 0, label: "单 2" };
      return null;
    }
    if (values.every((face) => face === n)) {
      if (ctx.badge === "resound" && size === 2) {
        return { kind: "pair", score: PAIR_POINTS[n], label: `对子 ${n}${n}` };
      }
      if (size >= 3 && ctx.badge !== "resound" && ctx.badge !== "ensemble") {
        const score = (n === 1 ? 1000 : n * 100) * 2 ** (size - 3);
        return { kind: "kind", score, label: `${size} 个 ${n}` };
      }
      return null;
    }
    if (isThreePairs(values) && ctx.badge !== "resound") {
      return { kind: "three-pairs", score: 1000, label: "三对" };
    }
    return straight(values, ctx);
  }

  function scoreGroups(groups, picked, rolledSum, ctx) {
    const pairs = groups.filter((g) => g.kind === "pair").length;
    const singleTwos = groups.filter((g) => g.kind === "two").length;
    if (!ctx.markedTwo && singleTwos > 1) return null;
    if (groups.filter((g) => g.kind === "elixir").length > ctx.elixirLeft) return null;
    if (groups.filter((g) => g.replacement).length > 1) return null;

    let score = 0;
    for (const g of groups) {
      let points = g.score;
      if (ctx.level >= 4) {
        if (ctx.badge === "bedrock" && g.size >= 4) points *= 1.2;
        if (ctx.badge === "ensemble" && g.kind === "straight") points *= 1.2;
        if (pairs >= 2 && g.kind === "pair") points *= 1.1;
      }
      if (ctx.weather === "balance1") points *= g.size === 1 ? 2 : 0.5;
      score += points;
    }
    if (ctx.level >= 6 && groups.length === pairs) score += 50;
    if (ctx.markedTwo) score += count(picked, 2) * (ctx.level >= 4 ? 120 : 100);
    if (ctx.goldTwo && singleTwos) score += 50 + ctx.marks * 50;
    const heatBonus = ctx.blazing ? rolledSum * (ctx.level >= 4 ? 20 : 15) : 0;
    score = Math.round((score + heatBonus) * (ctx.blazing && ctx.level >= 6 ? 1.2 : 1));

    const triggers = Math.min(ctx.elixirLeft, count(picked, ctx.elixir));
    let direct = triggers * (ctx.level >= 4 ? 100 : 75);
    if (ctx.badge === "ensemble" && ctx.level >= 6 && picked.length >= 5 && !ctx.ensembleSpent) {
      direct += Math.round(score * 0.2);
    }
    const onSettle = ctx.badge === "everlight" && ctx.level >= 6 ? ctx.marks * 50 : 0;
    return { groups, score, direct, onSettle, triggers, heatBonus };
  }

  // Each selected die must be covered exactly once. Enumerating partitions of at most
  // six dice also lets us check per-selection limits before choosing the best split.
  function selections(values, ctx) {
    const end = 1 << values.length;
    const subsets = Array.from({ length: end }, (_, mask) => values.filter((_, i) => mask & (1 << i)));
    const hands = subsets.map((picked, mask) => {
      const hand = mask && group(picked, ctx);
      return hand && { ...hand, size: picked.length, mask };
    });
    const partitions = new Map([[0, [[]]]]);
    function split(mask) {
      if (partitions.has(mask)) return partitions.get(mask);
      const result = [];
      const first = mask & -mask;
      for (let sub = mask; sub; sub = (sub - 1) & mask) {
        if (!(sub & first) || !hands[sub]) continue;
        for (const rest of split(mask ^ sub)) result.push([hands[sub], ...rest]);
      }
      partitions.set(mask, result);
      return result;
    }
    const options = [];
    const seen = new Set();
    const rolledSum = sum(values);
    for (let mask = 1; mask < end; mask++) {
      const picked = subsets[mask];
      const key = [...picked].sort().join("");
      if (seen.has(key)) continue;
      seen.add(key);
      // Do not let partitioning turn a prohibited three-pair selection back into a combo.
      if (ctx.badge === "resound" && isThreePairs(picked)) continue;
      let best = null;
      for (const groups of split(mask)) {
        const result = scoreGroups(groups, picked, rolledSum, ctx);
        if (result && (!best || result.score + result.direct > best.score + best.direct)) best = result;
      }
      if (best) options.push({ ...best, mask, picked, remaining: values.length - picked.length });
    }
    return options;
  }

  // Enumerate only faces that cannot be taken singly. Dice are independent and fair;
  // no assumed reroll guarantees from a particular die or collectible.
  const riskCache = new Map();
  function riskFor(n, ctx, spent = 0) {
    const extra = ctx.elixir && ctx.elixirLeft > spent ? ctx.elixir :
      ctx.badge === "everlight" && ctx.marks === 4 ? 2 : 0;
    const mode = ["resound", "ensemble"].includes(ctx.badge) ? ctx.badge : "normal";
    const key = `${mode}:${extra}:${n}`;
    if (riskCache.has(key)) return riskCache.get(key);
    const faces = [2, 3, 4, 6].filter((v) => v !== extra);
    const counts = Array(7).fill(0);
    function busts(left) {
      if (!left) return n === 6 && counts.filter((c) => c === 2).length === 3 ? 0 : 1;
      let total = 0;
      for (const v of faces) {
        counts[v]++;
        const scores = mode === "resound" ? counts[v] >= 2 :
          mode === "ensemble" ? counts[2] && counts[3] && counts[4] : counts[v] >= 3;
        if (!scores) total += busts(left - 1);
        counts[v]--;
      }
      return total;
    }
    const risk = busts(n) / (6 ** n);
    riskCache.set(key, risk);
    return risk;
  }

  function advise(values, input = {}) {
    const ctx = context(input);
    const choices = selections(values, ctx);
    for (const c of choices) {
      Object.assign(c, settlement(ctx.turnScore + c.score, c.direct + c.onSettle, ctx));
      c.added = c.score + c.fourth;
      c.reroll = c.remaining || 6;
      c.risk = riskFor(c.reroll, ctx, c.triggers);
      c.comboBonus = !c.remaining && ctx.badge === "bedrock" && ctx.level >= 6 ? 450 : 0;
      const keepStraight = ctx.badge === "ensemble" && c.groups.some((g) => g.kind === "straight");
      const postCombo = ctx.hasCombo && ["elixir", "resound"].includes(ctx.badge);
      const lastTurn = ctx.weather === "law1" && ctx.turn >= 4;
      const highRisk = c.remaining > 0 && (c.risk >= 0.3 || c.risk * c.base >= 125);
      c.settle = c.enough || (!lastTurn && !c.protectedHp && c.damage > 0 &&
        (keepStraight || postCombo || (highRisk && c.base >= 150)));
      // Compare safe payout with a heuristic for reroll potential. A combo bonus
      // is conditional on rerolling and cannot make an immediate settlement lethal.
      const loss = c.risk * (c.base + c.comboBonus + (ctx.weather === "burn1" ? 500 : 0));
      c.priority = c.settle ? c.damage : c.base + c.direct + c.comboBonus - loss +
        (c.remaining ? c.remaining * 30 : 450);
    }
    choices.sort((a, b) => Number(b.enough) - Number(a.enough) ||
      b.priority - a.priority || b.damage - a.damage || b.remaining - a.remaining);
    const best = choices[0];
    return {
      ctx, choices, best, blockedPairs: ctx.badge === "resound" && isThreePairs(values),
      risks: Array.from({ length: 6 }, (_, i) => riskFor(i + 1, ctx, best?.triggers || 0))
    };
  }

  return { advise, settlement };
})();

if (typeof module !== "undefined") module.exports = DiceRules;
