"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { advise, settlement, levels } = require("./rules.js");
const { effects, ranked, normal, opponents } = require("./matches.js");

function roll(faces, badge = "fate", state = {}) {
  return advise([...faces].map(Number), { badge, ...state });
}

function all(faces, badge, state) {
  return roll(faces, badge, state).choices.find((c) => !c.remaining);
}

test("玩家 1～7 级满血、收藏品槽位与徽记等级独立于对手", () => {
  assert.deepEqual(levels.map((l) => l.hp), [1800, 2500, 3500, 4250, 5000, 5750, 6500]);
  assert.deepEqual(levels.map((l) => l.curioSlots), [1, 1, 1, 2, 2, 3, 3]);
  for (const [i, tier] of [1, 1, 1, 2, 2, 3, 3].entries()) {
    const state = { level: i + 1, weather: "abundance9", playerHp: 8000 };
    const { ctx } = roll("15", "bedrock", state);
    assert.equal(ctx.playerHp, levels[i].hp);
    assert.equal(ctx.badgeLevel, tier);
    assert.equal(roll("15", "fate", state).ctx.badgeLevel, 1);
  }
});

test("挑战赛：章节、对手详情等级、每管血量、阶段和首胜徽记", () => {
  assert.deepEqual(ranked.map((m) => [m.chapter, m.rivalLevel, m.hp, effects[m.weather][2] || 1,
    m.weather, m.reward]), [
    [1, 2, 2000, 1, "abundance9", "bedrock"],
    [2, 3, 1250, 2, "abundance10", "resound"],
    [3, 4, 1700, 2, "balance10", "elixir"],
    [4, 5, 1900, 2, "balance12", "ensemble"],
    [5, 6, 2100, 2, "law11", "flare"],
    [6, 7, 2400, 2, "balance14", "everlight"],
    [7, "？", 1800, 3, "abundance12", undefined]
  ]);
});

test("43 名对手与 42 个特殊效果及无效果一一对应，保留编号空缺", () => {
  const series = {
    abundance: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12],
    balance: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 14],
    tilt: [1, 2, 3, 4, 5, 6, 7], law: [1, 3, 4, 6, 7, 9, 11], burn: [1, 3, 5, 6, 8]
  };
  const keys = ["normal", ...Object.entries(series).flatMap(([key, ids]) => ids.map((id) => key + id))];
  assert.deepEqual(Object.keys(effects).sort(), keys.sort());
  assert.deepEqual(opponents.map((m) => m.weather).sort(), keys);
  assert.equal(new Set(opponents.map((m) => m.name)).size, 43);
  assert.deepEqual(ranked.map((r) => normal.filter((m) => m.chapter === r.chapter).length), [3, 3, 4, 6, 6, 7, 7]);
  assert.equal(normal.filter((m) => m.hard).length, 21);
  for (const m of normal) {
    if (m.hard) assert.equal(m.hard, m.hp + 1800);
    assert.ok(!effects[m.weather][2]);
  }
  const mama = normal.find((m) => m.name === "威吉老妈");
  assert.deepEqual([mama.weather, mama.hp, mama.hard, mama.hardLevel], ["balance6", 2800, 4600, 6]);
  assert.equal(normal.find((m) => m.name === "贝拉克").weather, "abundance7");
});

test("笔记截图：只选 1、1、5、5 就可收掉 216 血", () => {
  const { best } = roll("113455", "fate", { enemyHp: 216 });
  assert.deepEqual(best.picked, [1, 1, 5, 5]);
  assert.equal(best.damage, 300);
  assert.equal(best.settle, true);
  assert.equal(all("152"), undefined);
  assert.equal(roll("2346").best, undefined);
});

test("基础组合得分、两组三同点与同点数去重", () => {
  for (const [faces, score] of Object.entries({
    12345: 500, 23456: 750, 123456: 1500, 111222: 1200, 333444: 700,
    111111: 8000, 5555: 1000, 66666: 2400, 223344: 1000
  })) assert.equal(all(faces).score, score);
  assert.equal(roll("1515").choices.length, 8);
});

test("深岩仅强化大组合，连击奖励不能提前用于击杀", () => {
  assert.equal(all("11115", "bedrock", { level: 3 }).score, 2075);
  assert.equal(all("11115", "bedrock", { level: 4 }).score, 2475);
  const { best } = roll("1", "bedrock", { enemyHp: 600 });
  assert.equal(best.damage, 150);
  assert.equal(best.comboBonus, 450);
  assert.equal(best.enough, false);
  assert.equal(best.settle, false);
  assert.equal(best.reroll, 6);
  assert.equal(best.risk, 1080 / 46656);
});

test("聚响三对全选禁用，包括可以拆成单 1、5 的情况", () => {
  for (const faces of ["223344", "115533", "452254"]) {
    const result = roll(faces, "resound");
    assert.equal(result.blockedPairs, true);
    assert.ok(result.best);
    assert.ok(result.choices.every((c) => c.remaining > 0));
  }
  assert.equal(all("2233", "resound", { level: 3 }).score, 220);
  assert.equal(all("2233", "resound", { level: 4 }).score, 242);
  assert.equal(all("2233", "resound", { level: 6 }).score, 292);
  assert.equal(all("22", "resound").score, 150);
  assert.equal(all("11555", "resound").score, all("1155", "resound").score);
});

test("聚响录像：对子面板与同次选取的徽记加成分开", () => {
  for (const [pair, base] of Object.entries({ 11: 350, 22: 100, 33: 120, 44: 150, 55: 200, 66: 250 })) {
    assert.equal(all(pair, "resound", { level: 1 }).score, base);
    assert.equal(all(pair, "resound", { level: 6 }).score, base + 50);
  }
  // BV17zS5z2Eai 388 s: 350 + 200 + 55 + 50.
  assert.equal(all("1155", "resound").score, 655);
  assert.equal(all("111155", "resound").score, 1040);
});

test("灵药按组合内点数触发，次数用完不能继续单选", () => {
  const active = { elixirNumber: 2, elixirLeft: 1 };
  const single = all("2", "elixir", { ...active, level: 3 });
  assert.equal(single.score, 0);
  assert.equal(single.direct, 75);
  assert.equal(single.risk, 1080 / 46656);
  assert.equal(all("22", "elixir", active), undefined);
  assert.equal(all("2", "elixir", { ...active, elixirLeft: 0 }), undefined);
  const straight = all("12345", "elixir", { ...active, weather: "abundance12" });
  assert.equal(straight.direct, 100);
  assert.equal(straight.damage, 450);
  assert.equal(all("2222", "elixir", { elixirNumber: 2, level: 4 }).direct, 300);
});

test("共舞计分面板：三到六连按长度计分，命运等级 4 起加 20%", () => {
  for (const [size, base] of [[3, 600], [4, 750], [5, 900], [6, 1250]]) {
    for (let start = 0; start <= 6 - size; start++) {
      const faces = "123456".slice(start, start + size);
      assert.equal(all(faces, "ensemble", { level: 3 }).score, base);
      const boosted = all(faces, "ensemble", { level: 4 });
      assert.equal(boosted.groups.length, 1);
      assert.equal(boosted.groups[0].score, base);
      assert.equal(boosted.score, base * 1.2);
      assert.equal(boosted.direct, 0);
    }
  }
  assert.equal(all("2345", "ensemble", { fourScore: 800 }).score, 960);
  assert.equal(all("2345", "ensemble", { fourScore: 600 }).score, 770); // 234 + 单 5
  assert.equal(all("1234", "fate", { fourScore: 800 }), undefined);
});

test("星痕只可替代一次，相同分数优先自然顺子", () => {
  const star = { startrace: true };
  assert.equal(all("113", "ensemble"), undefined);
  assert.equal(all("113", "ensemble", star).score, 720);
  assert.equal(all("113", "ensemble", { ...star, level: 1 }).score, 600);
  assert.equal(all("113", "ensemble", { ...star, hasCombo: true }), undefined);
  assert.equal(all("114466", "ensemble", star), undefined);
  // 134 + 146 would require two substitutions: 1→2 and 1→5.
  assert.equal(all("113446", "ensemble", star), undefined);
  assert.equal(all("12345", "ensemble", star).groups[0].replacement, 0);
  assert.equal(all("1346", "ensemble", star).score, 900);
  assert.equal(all("1346", "ensemble", star).groups[0].replacement, 5);
  assert.equal(all("2346", "ensemble", { ...star, fourScore: 600 }), undefined);
});

test("共舞三对和同点失效，三组不同对子仍能按双顺子计分", () => {
  const bust = roll("224466", "ensemble");
  assert.equal(bust.best, undefined);
  assert.equal(bust.risks[5], 1996 / 46656);
  assert.equal(roll("333", "ensemble").best, undefined);
  for (const faces of ["223344", "122334", "123345"]) {
    const result = all(faces, "ensemble");
    assert.deepEqual(result.groups.map((g) => g.kind), ["straight", "straight"]);
    assert.equal(result.score, 1440);
    assert.equal(result.direct, 288);
  }
});

test("共舞直伤次数和单点加成范围", () => {
  assert.equal(all("12345", "ensemble").direct, 216);
  assert.equal(all("123456", "ensemble").damage, 1800);
  assert.equal(all("123345", "ensemble", { ensembleSpent: true }).direct, 0);
  assert.equal(all("1345", "ensemble").score, 820);
});

test("炽炎按整桌投掷点数计算，等级 6 额外加成只影响当掷", () => {
  const result = roll("126", "flare", { heat: 7, turnScore: 500 }).best;
  assert.equal(result.heatBonus, 180);
  assert.equal(result.damage, 836);
  assert.equal(roll("126", "flare", { level: 4, heat: 7 }).best.score, 100);
  assert.equal(roll("126", "flare", { level: 3, heat: 8 }).best.score, 235);
});

test("不夜按投掷次数限制标记三，纯金只算一枚", () => {
  assert.equal(all("2", "everlight", { marks: 3 }).score, 120);
  assert.equal(all("2", "everlight", { marks: 3, roll: 2 }), undefined);
  assert.equal(all("222", "everlight", { marks: 4, roll: 2 }).score, 560);
  assert.equal(all("22", "everlight", { pureGold: true }), undefined);
  const gold = all("2", "everlight", { pureGold: true, marks: 2 });
  assert.equal(gold.score, 150);
  assert.equal(gold.onSettle, 100);
  assert.equal(gold.damage, 250);
});

test("丰饶录像：前两回合对扣除量向下取整，直伤不参与减分", () => {
  const state = { weather: "abundance12", turn: 2, tube: 1, roll: 1, enemyHp: 1800 };
  for (const [score, damage] of [[1701, 1191], [2935, 2055], [3443, 2411], [2928, 2050], [2700, 1890]]) {
    assert.equal(settlement(score, 0, state).damage, damage);
  }
  assert.equal(settlement(2570, 0, state).enough, false);
  assert.equal(settlement(2571, 0, state).enough, true);
  assert.equal(roll("1", "fate", { ...state, turnScore: 2471 }).best.settle, true);
  assert.equal(settlement(1000, 100, state).damage, 800);
  assert.equal(settlement(1000, 100, { ...state, turn: 3 }).damage, 1100);
  assert.equal(settlement(1000, 100, { ...state, enemyHp: 900 }).left, 100);
});

test("丰饶打空还差分数：逐一验证 1～1800 生命的最小达标分数", () => {
  for (const turn of [1, 3]) {
    for (const [tube, roll, direct] of [[1, 1, 0], [2, 4, 100], [3, 4, 75], [3, 5, 0]]) {
      for (let enemyHp = 1; enemyHp <= 1800; enemyHp++) {
        const state = { weather: "abundance12", turn, tube, roll, enemyHp };
        const { missingScore } = settlement(0, direct, state);
        assert.equal(settlement(missingScore, direct, state).enough, true);
        if (missingScore > 0) {
          const below = settlement(missingScore - 1, direct, state);
          assert.equal(below.enough, false);
          assert.equal(below.missingScore, 1);
        }
      }
    }
  }
});

test("丰饶多阶段可叠加，第四掷只加一次，建议与终战共用公式", () => {
  for (const tube of [1, 2, 3]) {
    for (const rollNumber of [3, 4, 5]) {
      const state = { weather: "abundance12", turn: 1, tube, roll: rollNumber, enemyHp: 1800 };
      const boss = settlement(2400, 0, state);
      const advisor = all("1", "fate", { ...state, turnScore: 2300 });
      assert.equal(boss.comboHeal, tube >= 2 ? 500 : 0);
      assert.equal(boss.damage, tube === 3 && rollNumber === 4 ? 1890 : 1680);
      assert.equal(advisor.damage, boss.damage);
    }
  }
});

test("衡平分组结算，倾覆未连击保留对手 1 血，律令末回合不能提前收手", () => {
  assert.equal(all("2221", "fate", { weather: "balance1" }).score, 300);
  const tilt = { weather: "tilt2", enemyHp: 80 };
  assert.equal(all("1", "fate", tilt).damage, 79);
  assert.equal(all("1", "fate", tilt).settle, false);
  assert.equal(all("1", "fate", { ...tilt, hasCombo: true }).enough, true);
  assert.equal(roll("152", "fate", { weather: "law1", turn: 4 }).best.settle, false);
});

test("丰饶首次加分、首投改点和布里吉特第二管连击叠加", () => {
  for (const [weather, faces, score] of [["abundance1", "222333", 700], ["abundance2", "23456", 950]]) {
    assert.equal(all(faces, "fate", { weather }).score, score);
    assert.equal(all(faces, "fate", { weather, firstSpent: true }).score, score - 200);
  }
  assert.equal(all("15", "fate", { weather: "abundance1" }).bonus, 0);
  assert.deepEqual(roll("152346", "fate", { weather: "abundance9" }).values, [1, 5, 2, 3, 4, 6]);
  const second = { weather: "abundance10", tube: 2, hasCombo: true };
  // BV1nyU2zzE6N 75～76 秒，三个 1 另加 100 分。
  assert.equal(all("111", "bedrock", { ...second, level: 2, hasCombo: false }).score, 1100);
  assert.equal(all("111", "fate", { ...second, tube: 1 }).score, 1100);
  assert.equal(all("111", "fate", second).score, 1265);
  assert.equal(all("111", "fate", { ...second, firstSpent: true }).score, 1150);
});

test("安布罗司：单 5 也扣分，含 1 和 5 的同组只扣一次，第二管结算按点数去重", () => {
  const first = { weather: "balance10", tube: 1 };
  for (const [faces, score] of [["5", 40], ["1", 80], ["15", 120], ["12345", 400], ["666", 600]]) {
    assert.equal(all(faces, "fate", first).score, score);
  }
  const second = all("155", "fate", { ...first, tube: 2, priorFaces: [3, 3, 1] });
  assert.equal(second.added, 160);
  assert.equal(second.settleBonus, 225);
  assert.equal(second.damage, 385);
});

test("布兰登、乔伊斯、华宴侍者的第二管保留第一管效果", () => {
  const brandon = { weather: "balance12", tube: 2 };
  assert.equal(all("222", "fate", { ...brandon, tube: 1 }).score, 200);
  assert.equal(all("222", "fate", brandon).score, 220);
  assert.equal(all("222", "fate", brandon).selfHit, 100);
  assert.equal(all("333", "fate", brandon).score, 300);
  const joyce = { weather: "law11", tube: 2, turn: 1, elixirNumber: 2 };
  const hit = all("122", "elixir", joyce);
  assert.equal(hit.damage, 285);
  assert.equal(hit.pickReflection, 200);
  assert.equal(hit.reflection, 300);
  assert.equal(all("122", "elixir", { ...joyce, turn: 2 }).damage, 300);
  assert.equal(all("122", "elixir", { ...joyce, tube: 1 }).reflection, 0);
  const attendant = { weather: "balance14", tube: 2, playerHp: 6450, enemyHp: 2400 };
  const result = all("5", "fate", attendant);
  assert.deepEqual([result.comboHeal, result.endHeal, result.enemyEndHeal, result.left], [300, 50, 50, 2350]);
  assert.equal(all("111", "fate", attendant).enemyEndHeal, 120);
  assert.equal(all("1", "fate", { ...attendant, tube: 1 }).endHeal, 0);
  assert.equal(all("1", "fate", { ...attendant, enemyHp: 50 }).enemyEndHeal, 0);
});

test("威吉老妈的 5 变 6 同时影响合法选取、计分和重投概率", () => {
  const state = { weather: "balance6" };
  const single = roll("5", "fate", state);
  assert.deepEqual(single.values, [6]);
  assert.equal(single.best, undefined);
  assert.equal(single.risks[0], 5 / 6);
  assert.equal(all("556", "fate", state).score, 600);
  assert.equal(all("12345", "fate", state), undefined);
  assert.equal(roll("1", "elixir", { ...state, elixirNumber: 6 }).risks[0], 3 / 6);
});

test("丰饶·IV / V / VII：最后一枚保底、7 枚开局、仅单枚连击扩至 8 枚", () => {
  for (const face of ["2", "6"]) {
    const state = { weather: "abundance4" };
    const keep = all(face, "fate", state);
    assert.equal(keep.score, 0);
    assert.equal(keep.reroll, 6);
    assert.equal(roll(face + "3", "fate", state).best, undefined);
    assert.equal(roll(face, "fate", state).risks[0], 2 / 6);
  }
  assert.equal(all("1", "fate", { weather: "abundance5" }).reroll, 7);
  const grow = { weather: "abundance7", pool: 7 };
  assert.equal(all("5", "fate", grow).reroll, 8);
  assert.equal(all("15", "fate", grow).reroll, 7);
  assert.equal(all("1", "fate", { ...grow, pool: 8 }).reroll, 8);
  assert.equal(all("12345611", "fate", grow).reroll, 8);
  assert.equal(roll("1223", "fate", grow).best.reroll, 3);
});

test("倾覆和律令的选取数量限制：只剩一枚必空时不建议继续投", () => {
  const two = { weather: "tilt1" };
  assert.equal(roll("12346", "fate", two).best, undefined);
  const c = roll("552", "fate", two).best;
  assert.equal(c.risk, 1);
  assert.equal(c.settle, true);
  // Only 11, 15, 51 and 55 are legal when two ordinary dice remain.
  assert.equal(roll("1", "fate", two).risks[1], 32 / 36);
  assert.equal(roll("123456", "fate", { weather: "law3" }).choices.every((o) => o.picked.length <= 4), true);
  assert.equal(roll("223344", "fate", { weather: "law3" }).best, undefined);
});

test("结算门槛、第五回合加分和连击加分不追溯至已录入的累计分", () => {
  for (const [weather, before, damage] of [["abundance3", 199, 599], ["abundance3", 200, 300],
    ["burn5", 399, 0], ["burn5", 400, 500]]) {
    assert.equal(all("1", "fate", { weather, turnScore: before }).damage, damage);
  }
  assert.equal(all("2", "elixir", { weather: "burn5", elixirNumber: 2 }).damage, 100);
  assert.equal(all("1", "fate", { weather: "balance3", turn: 4 }).damage, 100);
  assert.equal(all("1", "fate", { weather: "balance3", turn: 5, turnScore: 200 }).damage, 330);
  const before = { weather: "balance7", turnScore: 200 };
  assert.equal(all("1", "fate", before).weatherCombo, 60);
  assert.equal(all("1", "fate", before).damage, 180);
  assert.equal(all("1", "fate", { ...before, hasCombo: true }).damage, 300);
});

test("回血按来源、时机和上限处理，反伤按独立伤害段计算", () => {
  const state = { playerHp: 6000, picksBefore: 2 };
  assert.equal(all("15", "fate", { ...state, weather: "law6" }).pickHeal, 90);
  assert.equal(all("15", "fate", { ...state, weather: "abundance6" }).settleHeal, 45);
  assert.equal(all("15", "fate", { ...state, weather: "abundance6", picksBefore: 1 }).settleHeal, 0);
  assert.equal(all("15", "fate", { ...state, weather: "law6", playerHp: 6495 }).pickHeal, 5);
  assert.equal(all("15", "fate", { weather: "balance5", healAmount: 125 }).damage, 275);
  assert.equal(all("1", "fate", { weather: "law9", enemyMaxHp: 5200, enemyHp: 5100, healAmount: 500 }).left, 5100);
  const reflected = { weather: "abundance8", elixirNumber: 2, playerHp: 200 };
  assert.equal(all("122", "elixir", reflected).reflection, 600);
  assert.equal(all("2", "elixir", reflected).fatalPick, true);
  assert.deepEqual(roll("12", "elixir", reflected).best.picked, [1]);
  assert.equal(all("1", "fate", reflected).fatalSettle, true);
  assert.equal(all("1", "fate", reflected).settle, false);
});

test("律令复活、单段伤害上限与失败条件", () => {
  const revive = { weather: "law4", turn: 3, enemyHp: 100, enemyMaxHp: 3400 };
  assert.equal(all("1", "fate", revive).left, 1700);
  assert.equal(all("1", "fate", revive).enough, false);
  assert.equal(all("1", "fate", { ...revive, turn: 4 }).enough, true);
  const cap = { weather: "law7", enemyMaxHp: 3400, enemyHp: 900 };
  assert.equal(all("111", "fate", cap).damage, 850);
  assert.equal(all("111", "everlight", { ...cap, marks: 4 }).damage, 850);
  assert.equal(all("1112", "elixir", { ...cap, elixirNumber: 2 }).damage, 950);
  assert.equal(roll("1", "fate", { weather: "law1", turn: 5 }).ctx.failed, true);
  assert.equal(roll("1", "fate", { weather: "tilt3", level: 4, playerHp: 849 }).best, undefined);
  assert.ok(roll("1", "fate", { weather: "tilt3", level: 4, playerHp: 850 }).best);
});

test("无徽记估算、标记位置与掷出、选取、行动结束时的自损", () => {
  assert.equal(all("22", "resound", { weather: "tilt4" }), undefined);
  const choices = roll("11", "fate", { weather: "tilt5", penaltyDie: 1 }).choices;
  assert.deepEqual(choices.filter((c) => c.penalized).map((c) => c.score).sort((a, b) => a - b), [30, 130]);
  assert.equal(choices.find((c) => c.mask === 2).score, 100);
  assert.equal(roll("112", "fate", { weather: "tilt6" }).ctx.rollHit, 300);
  assert.equal(all("15", "fate", { weather: "tilt7" }).selfHit, 444);
  assert.equal(all("15", "fate", { weather: "burn6" }).selfHit, 200);
  assert.equal(all("15", "fate", { weather: "burn8" }).selfHit, 0);
  assert.equal(all("5", "fate", { weather: "burn8" }).selfHit, 300);
  assert.equal(all("5", "fate", { weather: "balance2", level: 4 }).endHit, 425);
});

test("衡平·VIII 首次空掷与焚燃·I 额外损血", () => {
  const state = { weather: "balance8" };
  assert.equal(roll("2", "fate", state).ctx.bustPenalty, 500);
  assert.equal(roll("2", "fate", { ...state, turn: 2 }).ctx.freeRetry, true);
  assert.equal(roll("2", "fate", { ...state, turn: 2, bustSpent: true }).ctx.freeRetry, false);
  assert.equal(roll("2", "fate", { ...state, bustSpent: true }).ctx.bustPenalty, 0);
  assert.equal(roll("2", "fate", { weather: "burn1" }).ctx.bustPenalty, 500);
});

test("1～8 枚公平骰：穷举原始点数多重集，核对改点、限选与扩容后的空掷率", () => {
  const factorial = [1, 1, 2, 6, 24, 120, 720, 5040, 40320];
  for (const [badge, weather = "normal", extra] of [
    ["fate"], ["resound"], ["ensemble"], ["elixir"], ["everlight"],
    ["fate", "tilt1"], ["resound", "tilt1"], ["ensemble", "tilt1"], ["elixir", "tilt1", { elixirLeft: 1 }],
    ["fate", "law3"], ["fate", "balance6"], ["ensemble", "balance6"], ["elixir", "balance6", { elixirNumber: 6 }],
    ["fate", "abundance4"], ["fate", "abundance5"], ["fate", "abundance7", { pool: 8 }],
    ["ensemble", "abundance7", { pool: 8 }]
  ]) {
    const state = { badge, weather, elixirNumber: 2, marks: 4, ...extra };
    const risks = advise([3], state).risks;
    const busts = Array(risks.length).fill(0);
    function visit(values, start) {
      for (let face = start; face <= 6; face++) {
        const next = [...values, face];
        const { choices } = advise(next, state);
        if (!choices.length) {
          let weight = factorial[next.length];
          for (const n of new Set(next)) weight /= factorial[next.filter((v) => v === n).length];
          busts[next.length - 1] += weight;
        }
        for (const c of choices) {
          let mask = 0;
          for (const g of c.groups) {
            assert.equal(mask & g.mask, 0);
            mask |= g.mask;
          }
          assert.equal(mask, c.mask);
        }
        if (next.length < risks.length) visit(next, face);
      }
    }
    visit([], 1);
    assert.deepEqual(risks, busts.map((b, i) => b / (6 ** (i + 1))), `${badge} / ${weather}`);
  }
});
