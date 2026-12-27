"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { advise, settlement } = require("./rules.js");

function roll(faces, badge = "fate", state = {}) {
  return advise([...faces].map(Number), { badge, ...state });
}

function all(faces, badge, state) {
  return roll(faces, badge, state).choices.find((c) => !c.remaining);
}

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

test("星痕只可替代一次，优先取最高分顺子", () => {
  const star = { startrace: true };
  assert.equal(all("113", "ensemble"), undefined);
  assert.equal(all("113", "ensemble", star).score, 600);
  assert.equal(all("113", "ensemble", { ...star, level: 1 }).score, 500);
  assert.equal(all("113", "ensemble", { ...star, hasCombo: true }), undefined);
  assert.equal(all("114466", "ensemble", star).groups[0].kind, "three-pairs");
  // 134 + 146 would require two substitutions: 1→2 and 1→5.
  assert.equal(all("113446", "ensemble", star), undefined);
  assert.equal(all("12345", "ensemble", star).score, 900);
  assert.equal(all("2346", "ensemble", { ...star, fourScore: 600 }), undefined);
  assert.equal(all("2345", "ensemble", { fourScore: 600 }).score, 720);
});

test("共舞双顺子、额外直伤次数和单点加成范围", () => {
  const result = all("122334", "ensemble");
  assert.equal(result.score, 1200);
  assert.equal(result.direct, 240);
  assert.equal(all("123345", "ensemble", { ensembleSpent: true }).direct, 0);
  assert.equal(all("1345", "ensemble").score, 700);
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

test("丰饶前两回合按整数比例向下取整，直伤不参与减分", () => {
  const state = { weather: "abundance12", turn: 2, tube: 1, roll: 1, enemyHp: 1800 };
  assert.equal(settlement(2700, 0, state).damage, 1890);
  assert.equal(settlement(2571, 0, state).enough, false);
  assert.equal(settlement(2572, 0, state).enough, true);
  assert.equal(settlement(1000, 100, state).damage, 800);
  assert.equal(settlement(1000, 100, { ...state, turn: 3 }).damage, 1100);
  assert.equal(settlement(1000, 100, { ...state, enemyHp: 900 }).left, 100);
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

test("1～6 枚公平骰：穷举点数多重集，验证空掷率与可选组合一致", () => {
  const factorial = [1, 1, 2, 6, 24, 120, 720];
  for (const badge of ["fate", "resound", "ensemble", "elixir", "everlight"]) {
    const state = { badge, elixirNumber: 2, marks: 4 };
    const risks = advise([6], state).risks;
    const busts = Array(6).fill(0);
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
        if (next.length < 6) visit(next, face);
      }
    }
    visit([], 1);
    assert.deepEqual(risks, busts.map((b, i) => b / (6 ** (i + 1))), badge);
  }
});
