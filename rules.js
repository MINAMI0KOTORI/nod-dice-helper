// Pure scoring and decision rules, shared by the offline page and the Node tests.
const DiceRules = (() => {
  "use strict";

  const PAIR_POINTS = [0, 350, 100, 120, 150, 200, 250];
  // The ensemble badge scores runs by length, independent of the starting face.
  const ENSEMBLE_POINTS = { 3: 600, 4: 750, 5: 900, 6: 1250 };
  const levels = [1800, 2500, 3500, 4250, 5000, 5750, 6500].map((hp, i) => {
    const tier = i >= 5 ? 3 : i >= 3 ? 2 : 1;
    return { level: i + 1, hp, badgeLevel: tier, curioSlots: tier };
  });
  const matching = new Set(["kind", "pair", "three-pairs"]);
  const sum = (values) => values.reduce((total, value) => total + value, 0);
  const count = (values, face) => values.filter((n) => n === face).length;
  const isThreePairs = (values) => values.length === 6 &&
    new Set(values).size === 3 && values.every((n) => count(values, n) === 2);

  function context(input) {
    const ctx = {
      badge: "fate", level: 7, turnScore: 0, enemyHp: 1800, roll: 1,
      weather: "normal", turn: 1, tube: 1, marks: 0, heat: 0,
      elixirNumber: 0, elixirLeft: 4, priorFaces: [], ...input
    };
    const profile = levels[ctx.level - 1] || levels[0];
    if (ctx.weather === "tilt4") ctx.badge = "fate";
    ctx.badgeLevel = ctx.badge === "fate" ? 1 : profile.badgeLevel;
    ctx.maxHp = ctx.maxHp || profile.hp;
    ctx.playerHp = Math.min(ctx.maxHp, ctx.playerHp ?? ctx.maxHp);
    ctx.enemyMaxHp = Math.max(ctx.enemyHp, ctx.enemyMaxHp || 0);
    ctx.penaltyMask = ctx.weather === "tilt5" && ctx.penaltyDie ? 1 << (ctx.penaltyDie - 1) : 0;
    ctx.pool = ctx.weather === "abundance5" ? 7 :
      ctx.weather === "abundance7" ? Math.min(8, Math.max(6, ctx.pool || 6)) : 6;
    ctx.elixirLeft = Math.min(ctx.elixirLeft, ctx.badgeLevel >= 3 ? 4 : 3);
    ctx.elixir = ctx.badge === "elixir" && ctx.elixirLeft > 0 ? ctx.elixirNumber : 0;
    ctx.blazing = ctx.badge === "flare" && ctx.heat >= (ctx.badgeLevel >= 3 ? 7 : 8);
    ctx.markedTwo = ctx.badge === "everlight" && (ctx.marks === 4 || (ctx.marks === 3 && ctx.roll === 1));
    ctx.goldTwo = ctx.badge === "everlight" && ctx.pureGold;
    ctx.star = ctx.badge === "ensemble" && ctx.startrace && !ctx.hasCombo;
    ctx.bustPenalty = ctx.weather === "burn1" ||
      (ctx.weather === "balance8" && ctx.turn % 2 && !ctx.bustSpent) ? 500 : 0;
    ctx.freeRetry = ctx.weather === "balance8" && ctx.turn % 2 === 0 && !ctx.bustSpent;
    return ctx;
  }

  // Weather affects points. Direct damage and settlement-only damage are separate.
  function settlement(score, direct, ctx, picked = [], onSettle = 0) {
    const abundance = ctx.weather === "abundance12";
    const fourth = abundance && ctx.tube === 3 && ctx.roll === 4 ? 300 : 0;
    const base = score + fourth;
    const reduced = abundance && ctx.turn <= 2;
    const rate = reduced ? 30 : ctx.weather === "balance7" && !ctx.hasCombo ? 40 :
      ctx.weather === "law11" && ctx.turn % 2 ? 15 : 0;
    let settleBonus = 0;
    if (ctx.weather === "abundance3" && base < 300) settleBonus = 300;
    if (ctx.weather === "balance10" && ctx.tube >= 2) {
      settleBonus = new Set([...(ctx.priorFaces || []), ...picked]).size * 75;
    }
    // The game truncates the deduction: 1701 - 510 = 1191, 3443 - 1032 = 2411.
    const cleared = ctx.weather === "burn5" && base < 500;
    const points = cleared ? 0 : base - Math.floor(base * rate / 100) + settleBonus;
    const protectedHp = ctx.weather === "tilt2" && !ctx.hasCombo;
    const cap = ctx.weather === "law7" ? Math.floor((ctx.enemyMaxHp || ctx.enemyHp) / 4) : Infinity;
    // Everlight increases the settlement hit. Each Elixir trigger is a separate hit.
    const directHits = (Array.isArray(direct) ? direct : [direct]).filter((hit) => hit > 0);
    const settleHit = points + onSettle;
    const total = Math.min(settleHit, cap) + sum(directHits.map((hit) => Math.min(hit, cap)));
    const damage = protectedHp ? Math.min(ctx.enemyHp - 1, total) : total;
    const enemyHeal = ctx.weather === "law9" ?
      Math.min(ctx.healAmount || 0, Math.max(0, (ctx.enemyMaxHp || ctx.enemyHp) - ctx.enemyHp)) : 0;
    const remaining = ctx.enemyHp + enemyHeal - damage;
    const revive = ctx.weather === "law4" && ctx.turn <= 3 && remaining <= 0;
    const need = Math.max(0, ctx.enemyHp - onSettle - sum(directHits));
    const reflected = ctx.weather === "abundance8" ? 200 :
      ctx.weather === "law11" && ctx.tube >= 2 ? 100 : 0;
    // ceil(7 * base / 10) >= need iff 7 * base > 10 * (need - 1).
    const target = reduced && need > 0 ? Math.floor((need - 1) * 10 / 7) + 1 : need;
    const left = revive ? Math.floor((ctx.enemyMaxHp || ctx.enemyHp) / 2) : Math.max(0, remaining);
    return {
      fourth, base, reduced, rate, cleared, settleBonus, points, damage, protectedHp,
      enough: remaining <= 0 && !revive, revive, enemyHeal, left,
      pickReflection: reflected * directHits.length,
      reflection: reflected * (directHits.length + Number(settleHit > 0)),
      capped: settleHit >= cap,
      missingScore: abundance ? Math.max(0, target - base) : null,
      comboHeal: abundance && ctx.tube >= 2 ? 500 : ctx.weather === "balance14" ? 300 : 0
    };
  }

  function straight(values, ctx) {
    const size = values.length;
    const ensemble = ctx.badge === "ensemble";
    if (size > 6 || size < (ensemble ? 3 : 5)) return null;
    const faces = [...values].sort((a, b) => a - b);
    // A natural run containing the wildcard face 1 always comes first.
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
      const normalScore = size === 6 ? 1500 : start === 2 ? 750 : 500;
      const ensembleScore = size === 4 && ctx.fourScore ? ctx.fourScore : ENSEMBLE_POINTS[size];
      return {
        kind: "straight", score: ensemble ? ensembleScore : normalScore, replacement,
        label: `${start}–${start + size - 1} 顺子` +
          (replacement ? `（星痕 1→${replacement}）` : "")
      };
    }
    return null;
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
      if (ctx.lastSingle && (n === 2 || n === 6)) return { kind: "free", score: 0, label: `丰饶保底 ${n}` };
      return null;
    }
    if (values.every((face) => face === n)) {
      if (ctx.badge === "resound" && size === 2) {
        return { kind: "pair", score: PAIR_POINTS[n], label: `对子 ${n}${n}` };
      }
      if (size >= 3 && size <= 6 && ctx.badge !== "resound" && ctx.badge !== "ensemble") {
        const score = (n === 1 ? 1000 : n * 100) * 2 ** (size - 3);
        return { kind: "kind", score, label: `${size} 个 ${n}` };
      }
      return null;
    }
    if (isThreePairs(values) && ctx.badge !== "resound" && ctx.badge !== "ensemble") {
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
      if (ctx.badgeLevel >= 2) {
        if (ctx.badge === "bedrock" && g.size >= 4) points *= 1.2;
        if (ctx.badge === "ensemble" && g.kind === "straight") points *= 1.2;
        if (pairs >= 2 && g.kind === "pair") points *= 1.1;
      }
      if (ctx.weather === "balance1") points *= g.size === 1 ? 2 : 0.5;
      // BV1nyU2zzE6N, 61 s: each single 5 has its own 50 - 10 entry.
      if (ctx.weather === "balance10" && g.faces.some((v) => v === 1 || v === 5)) points *= 0.8;
      if (ctx.weather === "balance12" && ctx.tube >= 2 && g.faces.some((v) => v % 2 === 0)) points *= 1.1;
      if (g.mask & ctx.penaltyMask) points *= 0.3;
      score += points;
    }
    if (ctx.badgeLevel >= 3 && groups.length === pairs) score += 50;
    if (ctx.markedTwo) score += count(picked, 2) * (ctx.badgeLevel >= 2 ? 120 : 100);
    if (ctx.goldTwo && singleTwos) score += 50 + ctx.marks * 50;
    const heatBonus = ctx.blazing ? rolledSum * (ctx.badgeLevel >= 2 ? 20 : 15) : 0;
    score = Math.round((score + heatBonus) * (ctx.blazing && ctx.badgeLevel >= 3 ? 1.2 : 1));

    const triggers = Math.min(ctx.elixirLeft, count(picked, ctx.elixir));
    const directHits = Array(triggers).fill(ctx.badgeLevel >= 2 ? 100 : 75);
    if (ctx.weather === "balance5" && ctx.healAmount) directHits.push(ctx.healAmount);
    if (ctx.badge === "ensemble" && ctx.badgeLevel >= 3 && picked.length >= 5 && !ctx.ensembleSpent) {
      directHits.push(Math.round(score * 0.2));
    }
    const onSettle = ctx.badge === "everlight" && ctx.badgeLevel >= 3 ? ctx.marks * 50 : 0;
    const matched = groups.some((g) => matching.has(g.kind));
    let bonus = 0;
    if (!ctx.firstSpent) {
      if (ctx.weather === "abundance1" && matched) bonus = 200;
      if (ctx.weather === "abundance2" && groups.some((g) => g.kind === "straight")) bonus = 200;
      if (ctx.weather === "abundance10" && matched) bonus = 100;
    }
    score += bonus;
    if (ctx.weather === "balance3" && ctx.turn >= 5) score += Math.floor(score * 3 / 10);
    if (ctx.weather === "abundance10" && ctx.tube >= 2 && ctx.hasCombo) score += Math.floor(score * 15 / 100);
    const selfHit = ctx.weather === "balance12" && matched ? 100 :
      ctx.weather === "burn6" ? 200 : ctx.weather === "burn8" && picked.length === 1 ? 300 :
      ctx.weather === "tilt7" && picked.length % 2 === 0 ? 444 : 0;
    return { groups, score, direct: sum(directHits), directHits, onSettle, triggers, heatBonus, bonus, selfHit };
  }

  // Each selected die must be covered exactly once, including extra pale dice.
  function selections(values, ctx) {
    const end = 1 << values.length;
    const subsets = Array.from({ length: end }, (_, mask) => values.filter((_, i) => mask & (1 << i)));
    const hands = subsets.map((picked, mask) => {
      const hand = mask && group(picked, ctx);
      return hand && { ...hand, size: picked.length, mask, faces: picked };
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
      if (ctx.weather === "tilt1" && picked.length < 2) continue;
      if (ctx.weather === "law3" && picked.length > 4) continue;
      const key = [...picked].sort().join("") + (mask & ctx.penaltyMask ? "*" : "");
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

  // Enumerate unordered rolls, weighting by the number of ordered outcomes.
  // For example, under Equilibrium VI, both a natural 5 and a 6 produce a 6.
  const riskCache = new Map();
  const factorial = [1, 1, 2, 6, 24, 120, 720, 5040, 40320];
  function riskFor(n, ctx, spent = 0) {
    const elixir = ctx.elixir && ctx.elixirLeft > spent ? ctx.elixir : 0;
    const extra = elixir || (ctx.badge === "everlight" && ctx.marks === 4 ? 2 : 0);
    const limit = elixir ? Math.min(2, ctx.elixirLeft - spent) : 2;
    const mode = ["resound", "ensemble"].includes(ctx.badge) ? ctx.badge : "normal";
    const rule = ["tilt1", "law3", "balance6", "abundance4"].includes(ctx.weather) ? ctx.weather : "";
    const key = `${mode}:${extra}:${limit}:${n}:${rule}`;
    if (riskCache.has(key)) return riskCache.get(key);
    const counts = Array(7).fill(0);
    function canKeep() {
      const singles = counts[1] + counts[5] + Math.min(limit, counts[extra]);
      if (singles >= (rule === "tilt1" ? 2 : 1)) return true;
      if (rule === "abundance4" && n === 1 && (counts[2] || counts[6])) return true;
      if (mode === "resound" && counts.some((c) => c >= 2)) return true;
      if (mode === "normal" && (counts.some((c) => c >= 3) ||
          (rule !== "law3" && counts.filter((c) => c >= 2).length >= 3))) return true;
      const run = mode === "ensemble" ? 3 : 5;
      if (rule === "law3" && run > 4) return false;
      for (let i = 1; i <= 7 - run; i++) {
        if (counts.slice(i, i + run).every(Boolean)) return true;
      }
      return false;
    }
    function busts(left, face, divisor) {
      if (!left) {
        if (canKeep()) return 0;
        return factorial[n] / divisor * (rule === "balance6" ? 2 ** counts[6] : 1);
      }
      let total = 0;
      for (let v = face; v <= 6; v++) {
        if (rule === "balance6" && v === 5) continue;
        counts[v]++;
        total += busts(left - 1, v, divisor * counts[v]);
        counts[v]--;
      }
      return total;
    }
    const risk = busts(n, 1, 1) / (6 ** n);
    riskCache.set(key, risk);
    return risk;
  }

  function advise(values, input = {}) {
    const ctx = context(input);
    if (ctx.weather === "balance6") values = values.map((v) => v === 5 ? 6 : v);
    if (ctx.weather === "abundance7") ctx.pool = Math.max(values.length, ctx.pool);
    ctx.lastSingle = ctx.weather === "abundance4" && values.length === 1;
    ctx.rollHit = ctx.weather === "tilt6" ? count(values, 1) * 150 : 0;
    ctx.failed = (ctx.weather === "tilt3" && ctx.playerHp * 5 < ctx.maxHp) ||
      (ctx.weather === "law1" && ctx.turn > 4);
    const choices = selections(values, ctx);
    for (const c of choices) {
      Object.assign(c, settlement(ctx.turnScore + c.score, c.directHits, ctx, c.picked, c.onSettle));
      c.added = c.score + c.fourth;
      c.penalized = Boolean(c.mask & ctx.penaltyMask);
      const grow = ctx.weather === "abundance7" && values.length === 1;
      c.reroll = c.remaining || Math.min(8, ctx.pool + Number(grow));
      c.risk = riskFor(c.reroll, ctx, c.triggers);
      c.comboBonus = !c.remaining && ctx.badge === "bedrock" && ctx.badgeLevel >= 3 ? 450 : 0;
      c.weatherCombo = !c.remaining && ctx.weather === "balance7" ? Math.floor(c.base / 5) : 0;
      const missingHp = ctx.maxHp - ctx.playerHp;
      const endRegen = ctx.weather === "balance14" && ctx.tube >= 2 && c.left > 0;
      c.endHeal = endRegen ? Math.min(missingHp, Math.floor(ctx.maxHp / 20)) : 0;
      c.enemyEndHeal = endRegen ? Math.min(ctx.enemyMaxHp - c.left, Math.floor(ctx.enemyMaxHp / 20)) : 0;
      c.pickHeal = ctx.weather === "law6" ? Math.min(missingHp, sum(c.picked) * 15) : 0;
      c.settleHeal = ctx.weather === "abundance6" && ctx.picksBefore >= 2 ?
        Math.min(missingHp, Math.floor(c.points * 3 / 10)) : 0;
      c.endHit = ctx.weather === "balance2" ? Math.floor(ctx.maxHp / 10) : 0;
      c.fatalPick = c.selfHit + c.pickReflection >= ctx.playerHp;
      c.fatalSettle = c.selfHit + c.endHit + c.reflection >= ctx.playerHp;
      const keepStraight = ctx.badge === "ensemble" && c.groups.some((g) => g.kind === "straight");
      const postCombo = ctx.hasCombo && ["elixir", "resound"].includes(ctx.badge);
      const lastTurn = ctx.weather === "law1" && ctx.turn >= 4;
      const lossRisk = ctx.freeRetry ? c.risk ** 2 : c.risk;
      const highRisk = c.remaining > 0 && (lossRisk >= 0.3 || lossRisk * c.base >= 125);
      c.settle = c.enough || (!c.fatalSettle && (c.revive || c.capped || c.risk === 1 ||
        (!lastTurn && !c.protectedHp && c.damage > 0 &&
          (keepStraight || postCombo || (highRisk && c.base >= 150)))));
      // Compare safe payout with a heuristic for reroll potential. A combo bonus
      // is conditional on rerolling and cannot make an immediate settlement lethal.
      const loss = lossRisk * (c.base + c.comboBonus + c.weatherCombo + ctx.bustPenalty) +
        (ctx.weather === "burn3" ? c.base * 0.15 : 0);
      c.priority = (c.settle ? c.damage : c.base + c.direct + c.comboBonus + c.weatherCombo - loss +
        (c.remaining ? c.remaining * 30 : 450)) - c.selfHit - (c.settle ? c.reflection : c.pickReflection);
    }
    choices.sort((a, b) => Number(a.fatalPick) - Number(b.fatalPick) ||
      Number(a.fatalSettle) - Number(b.fatalSettle) || Number(b.enough) - Number(a.enough) ||
      Number(b.capped) - Number(a.capped) ||
      b.priority - a.priority || b.damage - a.damage || b.remaining - a.remaining);
    const best = ctx.failed ? undefined : choices[0];
    return {
      ctx, choices, best, values, blockedPairs: ctx.badge === "resound" && isThreePairs(values),
      risks: Array.from({ length: Math.max(ctx.pool, best?.reroll || 0) }, (_, i) => riskFor(i + 1, ctx, best?.triggers || 0))
    };
  }

  return { advise, settlement, levels };
})();

if (typeof module !== "undefined") module.exports = DiceRules;
