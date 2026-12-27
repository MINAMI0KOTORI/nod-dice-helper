(() => {
  "use strict";

  const BADGES = {
    fate: { title: "基础计分" },
    bedrock: {
      title: "单方块 / 1、5 流", color: "#74e2b0",
      dice: "暗金、黑曜×2、橙红、翠蓝、暗绿",
      curios: "机兵模型、旧闹钟、气泡陷阱",
      play: "单 1 得 150，单 5 得 75。命运等级 4 起，四枚及以上的大组合基础分 +20%；等级 6 起，每次连击后再加 450。普通对子不得分。"
    },
    resound: {
      title: "对子流", color: "#d594ff",
      dice: "暗金、黑曜×2、铸铁·一、铸铁·二、暗绿",
      curios: "旧闹钟、赤红钥匙、偏斜裂隙",
      play: "对子可以得分，同点和三对失效。暗金留到最后选，先拿其他对子，再用复制结果争取连击。"
    },
    elixir: {
      title: "灵药直伤流", color: "#f3c77b",
      dice: "桂冠、翡翠·一、深空、青金·一、青金·二、暗绿",
      curios: "流光暂星、旧闹钟、气泡陷阱",
      play: "每回合 2、3、4、6 中一个点数发光。发光点数单选不加分，每枚造成 75 或 100 直伤。桂冠能保底触发灵药，连击后失效。"
    },
    ensemble: {
      title: "顺子流", color: "#7bb8ff",
      dice: "星痕、紫晶·一×2、紫晶·二×2、暗绿",
      curios: "单车模型、萃能晶体、含虫琥珀",
      play: "三连即可计分；星痕投出 1 时可补顺子。对子和同点失效，有顺子就优先结算，别漏掉两组三连。"
    },
    flare: {
      title: "控温 / 炽炎流", color: "#ff8a72",
      dice: "熔浆、灰岩·一、灰岩·二×2、翠蓝、暗绿",
      curios: "静滞外壳、赤红钥匙、虹色糖果",
      play: "每次投掷积累灼热能量，满格进入炽炎。炽炎下按全部投掷点数之和加分，尽量在只差一格时结束回合，下回合用完整桌面爆发。"
    },
    everlight: {
      title: "收益标记流", color: "#f0c35c",
      dice: "纯金、钻石·一、黄玉·一、黄玉·二、卵石·一、卵石·二",
      curios: "燃灭引灯、赤红钥匙、愚人之船",
      play: "按顺序完成四个徽记任务，激活加分、直伤、回血和 2 点强化。任务没做完也能赢，只会少局内收益。"
    }
  };

  const $ = (selector) => document.querySelector(selector);
  const $$ = (selector) => [...document.querySelectorAll(selector)];
  const fmt = (value) => value.toLocaleString("zh-CN");
  const pct = (value) => `${(value * 100).toFixed(1)}%`;
  const dice = (values) => values.join(" · ");
  const diceInputs = () => $$("#dice-inputs select");
  let current;

  function num(id, fallback = 0) {
    const field = $(`#${id}`);
    if (!field.value) return fallback;
    return Math.max(Number(field.min || 0), Math.min(Number(field.max || 99999999), Math.trunc(Number(field.value))));
  }

  function formState() {
    const badge = $("#badge").value;
    const weather = $("#weather").value;
    const level = num("fate-level");
    const hasCombo = $("#has-combo").checked;
    $$("[data-badge]").forEach((el) => { el.hidden = !el.dataset.badge.split(" ").includes(badge); });
    $$("[data-weather]").forEach((el) => { el.hidden = !el.dataset.weather.split(" ").includes(weather); });
    $("#startrace-ready").disabled = hasCombo;
    $("#ensemble-spent").disabled = level < 6;
    const fullElixir = $("#elixir-left").value === $("#elixir-left").max;
    $("#elixir-left").max = level >= 6 ? 4 : 3;
    if (fullElixir) $("#elixir-left").value = $("#elixir-left").max;
    $("#heat-energy").max = level >= 6 ? 7 : 8;
    $("#enemy-hp").max = weather === "abundance12" ? "1800" : "";
    for (const field of [$("#elixir-left"), $("#heat-energy"), $("#enemy-hp")]) {
      if (field.max && +field.value > +field.max) field.value = field.max;
    }
    return {
      badge, weather, level, hasCombo, turnScore: num("turn-score"), enemyHp: num("enemy-hp", 1),
      roll: num("roll-count", 1), tube: num("weather-tube"), turn: num("weather-turn", 1),
      heat: num("heat-energy"), marks: num("reward-marks"), elixirNumber: num("elixir-number"),
      elixirLeft: num("elixir-left"), startrace: $("#startrace-ready").checked,
      fourScore: num("four-score"), ensembleSpent: $("#ensemble-spent").checked,
      pureGold: $("#pure-gold-ready").checked
    };
  }

  function notes({ ctx, best, blockedPairs }) {
    const lines = [];
    if (blockedPairs) lines.push("聚响：三对失效，本次不能把三组不同对子一起选完。");
    if (ctx.badge === "resound") lines.push("对子按笔记录像面板估分，可能包含收藏品加成。");
    if (ctx.badge === "elixir") {
      if (!ctx.elixirNumber) lines.push("请先填发光的灵药点数，当前按普通点数计算。");
      else if (!ctx.elixirLeft) lines.push("灵药次数已用完，发光点数按普通点数处理。");
      else if (best?.triggers) lines.push(`灵药触发 ${best.triggers} 次，选取后还剩 ${ctx.elixirLeft - best.triggers} 次。`);
    }
    if (ctx.star && !diceInputs().some((el) => !el.disabled && el.value === "1")) {
      lines.push("桌面没有 1，星痕无法补位。");
    }
    if (best?.groups.some((g) => g.estimated)) lines.push("四连顺子按 500 基础分估算，请核对游戏分值。");
    if (ctx.badge === "flare" && best) {
      lines.push(ctx.blazing ? `炽炎按整桌点数加 ${fmt(best.heatBonus)} 分${ctx.level >= 6 ? "，本掷得分再提高 20%" : ""}。` :
        `还差 ${(ctx.level >= 6 ? 7 : 8) - ctx.heat} 格进入炽炎。`);
    }
    if (ctx.badge === "everlight") lines.push("已激活标记的即时奖励请计入输入值。纯金仅按一枚投出 2 计算。");
    if (ctx.weather === "abundance12") {
      if (ctx.turn <= 2) lines.push("前两回合分数 ×70%，直伤单独计算。");
      if (best?.fourth) lines.push("阶段三第四掷已加 300 分。");
      if (best && !best.remaining && best.comboHeal) lines.push("若全选重投，连击可恢复 500 生命。");
    }
    if (ctx.weather === "abundance9" && ctx.roll === 1) lines.push("首投请填游戏变换后的点数，工具不会再改一次。");
    if (ctx.weather === "balance1") lines.push("衡平：单方块基础分翻倍，其他组合基础分减半。");
    if (ctx.weather === "tilt2" && !ctx.hasCombo) lines.push("倾覆：尚未连击，对手至少保留 1 生命。需先全选并重投。");
    if (ctx.weather === "burn1") lines.push("焚燃：空掷时自己还会受到 500 伤害。");
    if (ctx.weather === "law1") lines.push(ctx.turn < 4 ? `律令：第 4 回合结束前须取胜，含本回合剩 ${5 - ctx.turn} 回合。` :
      ctx.turn === 4 ? "律令：最后一回合，分数不够时必须继续投。" : "律令：已超过 4 回合限制，请核对回合数。");
    if (best?.comboBonus) lines.push("深岩 +450 仅在全选后重投时触发，未计入立即结算。");
    return lines.map((line) => `<div class="small-callout">${line}</div>`).join("");
  }

  function action(c) {
    if (c.settle) return `选 ${dice(c.picked)} 后结算`;
    if (!c.remaining) return `全选 ${dice(c.picked)}，重投 6 枚触发连击`;
    return `选 ${dice(c.picked)}，重投剩余 ${c.remaining} 枚`;
  }

  function description(c) {
    return c.groups.map((g) => g.label).join(" + ") +
      (c.direct ? `，直伤 ${fmt(c.direct)}` : "") +
      (c.onSettle ? `，结算额外伤害 ${fmt(c.onSettle)}` : "");
  }

  function renderRecommendation(result) {
    const { ctx, best, choices } = result;
    const content = $("#recommendation-content");
    const incomplete = ctx.badge === "elixir" && !ctx.elixirNumber && ctx.elixirLeft;
    $("#send-boss").hidden = !best || ctx.weather !== "abundance12";
    const status = !best ? (incomplete ? "warning" : "danger") : best.settle && !best.enough ? "warning" : "";
    $("#status-dot").className = `status-dot ${status}`;
    if (!best) {
      content.innerHTML = `<div class="recommendation-main ${status}">
        <div class="recommendation-label">${incomplete ? "还缺一项" : "空掷警告"}</div>
        <h4>${incomplete ? "请确认灵药点数" : "当前没有可选方块"}</h4>
        <p>${incomplete ? "发光的方块可能可以单独选取。" : "若点数和状态无误，本次为空掷，本回合累计分数清零。"}</p>
      </div>${notes(result)}`;
      return;
    }
    const headline = best.enough ? "建议结算，可打空当前血条" : best.settle ? "保住分数，建议结算" :
      !best.remaining ? "全选后重投，继续连击" : "保留得分，继续重投";
    const labels = best.enough ? `预计伤害达到对手当前 ${fmt(ctx.enemyHp)} 生命。` :
      `现在结算，对手还剩 ${fmt(best.left)} 生命。`;
    content.innerHTML = `
      <div class="recommendation-main ${status}">
        <div class="recommendation-label">${BADGES[ctx.badge].title} · ${ctx.level < 4 ? "徽记 Lv.1" : ctx.level < 6 ? "徽记 Lv.2" : "徽记 Lv.3"}</div>
        <h4>${headline}</h4>
        <p class="action-line">${action(best)}</p>
        <div class="metric-row">
          <div class="metric"><b>${fmt(best.added)}</b><span>本掷新增分数</span></div>
          <div class="metric"><b>${fmt(best.damage)}</b><span>若结算伤害</span></div>
          <div class="metric"><b>${pct(best.risk)}</b><span>若重投空掷率</span></div>
        </div>
        <p>${description(best)}。</p>
        <p>累计 ${fmt(best.base)} 分。${labels}</p>
      </div>
      ${notes(result)}
      <div class="candidate-list">${choices.slice(1, 4).map((c, i) => `
        <div class="candidate"><strong>备选 ${i + 1} · ${action(c)}</strong>
          <span>${description(c)} · 若结算 ${fmt(c.damage)} 伤害 · 若重投空掷 ${pct(c.risk)}</span>
        </div>`).join("")}</div>`;
  }

  function renderScoring({ choices, risks, best }) {
    const options = [...choices].sort((a, b) => b.damage - a.damage || b.added - a.added);
    $("#scoring-list").innerHTML = options.slice(0, 10).map((c) => `
      <div class="score-pill ${c.mask === best.mask ? "special" : ""}">
        <b>+${fmt(c.added)} 分</b><span>${dice(c.picked)} · ${description(c)}</span>
      </div>`).join("") || `<div class="small-callout">按当前输入没有有效组合，请检查点数和流派状态。</div>`;
    $("#risk-rows").innerHTML = risks.map((risk, index) => {
      const tip = risk === 0 ? "一定有可选组合" : risk >= 0.3 ? "优先保分" : risk >= 0.15 ? "看对手血量" : "低分时可重投";
      return `<tr class="${best?.reroll === index + 1 ? "risk-selected" : ""}">
        <td>${index + 1} 枚</td><td>${pct(risk)}</td><td>${tip}</td></tr>`;
    }).join("");
  }

  function analyzeRoll() {
    const count = num("dice-count");
    const fields = diceInputs();
    const values = fields.slice(0, count).map((field) => +field.value);
    current = DiceRules.advise(values, formState());
    const { ctx, best } = current;
    const base = (ctx.badge === "bedrock" ? 150 : 100) * (ctx.weather === "balance1" ? 2 : 1);
    $("#single-rule").innerHTML = `单 <b>1</b> ${base} 分 &nbsp; 单 <b>5</b> ${base / 2} 分`;
    fields.forEach((field, i) => {
      field.disabled = i >= count;
      const selected = Boolean(best?.mask & (1 << i));
      field.parentElement.classList.toggle("is-disabled", field.disabled);
      field.parentElement.classList.toggle("is-picked", selected);
      field.previousElementSibling.textContent = `${selected ? "✓ " : ""}方块 ${i + 1}`;
    });
    if (document.activeElement !== $("#quick-dice")) $("#quick-dice").value = values.join("");
    renderRecommendation(current);
    renderScoring(current);
  }

  function switchTab(tab) {
    $$(".tab").forEach((button) => button.classList.toggle("is-active", button.dataset.tab === tab));
    $$(".tab-panel").forEach((panel) => panel.classList.toggle("is-active", panel.id === `tab-${tab}`));
  }

  function renderBuilds() {
    $("#build-grid").innerHTML = Object.entries(BADGES).filter(([key]) => key !== "fate").map(([key, build]) => `
      <article class="card build-card" style="--build-color:${build.color}">
        <div class="card-heading compact"><div><span class="build-tag">${$(`#badge option[value="${key}"]`).textContent.split("（")[0]}</span>
          <h3>${build.title}</h3></div></div>
        <p class="build-desc">${build.play}</p>
        <div class="build-line"><b>推荐方块</b><span>${build.dice}</span></div>
        <div class="build-line"><b>推荐收藏品</b><span>${build.curios}</span></div>
        <div class="build-actions"><button class="ghost-button use-build" data-build="${key}">使用此徽记</button></div>
      </article>`).join("");
    $$(".use-build").forEach((button) => button.addEventListener("click", () => {
      $("#badge").value = button.dataset.build;
      switchTab("advisor");
      analyzeRoll();
      window.scrollTo({ top: 0, behavior: "smooth" });
    }));
  }

  function calculateBoss() {
    const tube = num("boss-tube");
    const hp = num("boss-enemy-hp", 1800);
    const playerHp = num("boss-player-hp", 1);
    const direct = num("boss-direct");
    const result = DiceRules.settlement(num("boss-score") + num("boss-add-score"), direct, {
      weather: "abundance12", tube, enemyHp: hp, turn: num("boss-turn", 1), roll: num("boss-roll-number", 1)
    });
    const remaining = num("boss-left-dice");
    const heal = !remaining && $("#boss-combo").checked ? result.comboHeal : 0;
    const need = Math.max(0, hp - direct);
    const target = result.reduced ? Math.ceil(need * 10 / 7) : need;
    const advice = result.enough ? (tube === 3 ? "结算可打空最后一管" : "优先结算，溢出伤害不会转移") :
      !remaining ? "可全选重投，注意空掷会清零" : remaining <= 2 ? "剩余方块少，优先保分" : "可以考虑继续重投";
    $("#boss-result").innerHTML = `
      <span class="section-kicker">CALCULATION</span>
      <h3>${result.enough ? "结算可打空当前一管" : "本次还打不空当前一管"}</h3>
      <div class="big-number ${result.enough ? "" : "danger"}">${fmt(result.damage)}</div>
      <p>${result.fourth ? "第四掷已加 300 分。" : ""}${result.reduced ? "前两回合分数 ×70%。" : "本回合分数不再降低。"}${direct ? `另计 ${fmt(direct)} 伤害。` : ""}</p>
      <div class="result-list">
        <div><span>当前血条</span><b>第 ${tube} 管 · 还剩 ${fmt(hp)}</b></div>
        <div><span>本回合累计分数</span><b>${fmt(result.base)}</b></div>
        <div><span>若结算当前管剩余</span><b>${fmt(result.left)}</b></div>
        <div><span>打空还差分数</span><b>${fmt(Math.max(0, target - result.base))}</b></div>
        <div><span>若改为连击回血</span><b>${heal ? `+500，预计生命 ${fmt(playerHp + heal)}（未计上限）` :
          tube === 1 ? "阶段一无回血" : remaining ? "需要先全选" : "勾选左侧查看"}</b></div>
        <div><span>建议</span><b>${advice}</b></div>
      </div>
      ${playerHp < 1200 ? `<div class="small-callout">生命低于 1200，注意对手下一回合的爆发。</div>` : ""}`;
  }

  function fillBoss(fields) {
    for (const [key, value] of Object.entries(fields)) $(`#boss-${key}`).value = value;
    $("#boss-combo").checked = fields["left-dice"] === 0 && fields.tube >= 2;
    calculateBoss();
  }

  function bindEvents() {
    $$(".tab").forEach((button) => button.addEventListener("click", () => switchTab(button.dataset.tab)));
    $("#analyze").addEventListener("click", analyzeRoll);
    $("#quick-dice").addEventListener("focus", (event) => event.target.select());
    $("#quick-dice").addEventListener("blur", (event) => {
      event.target.value = diceInputs().filter((el) => !el.disabled).map((el) => el.value).join("");
    });
    $("#tab-advisor").addEventListener("input", (event) => {
      if (event.target.id === "quick-dice") {
        const digits = event.target.value.normalize("NFKC").replace(/[^1-6]/g, "").slice(0, 6);
        event.target.value = digits;
        if (!digits) return;
        $("#dice-count").value = digits.length;
        const fields = diceInputs();
        [...digits].forEach((n, index) => { fields[index].value = n; });
      }
      analyzeRoll();
    });
    $("#reset-advisor").addEventListener("click", () => {
      $$("#tab-advisor input, #tab-advisor select").forEach((el) => {
        if (el.type === "checkbox") el.checked = el.defaultChecked;
        else if (el.tagName === "SELECT") el.value = [...el.options].find((o) => o.defaultSelected)?.value ?? el.options[0].value;
        else el.value = el.defaultValue;
      });
      analyzeRoll();
    });
    $("#random-roll").addEventListener("click", () => {
      diceInputs().forEach((field) => { if (!field.disabled) field.value = 1 + Math.floor(Math.random() * 6); });
      analyzeRoll();
    });
    $("#send-boss").addEventListener("click", () => {
      const { ctx, best } = current;
      fillBoss({
        tube: ctx.tube, turn: ctx.turn, "roll-number": ctx.roll, "enemy-hp": Math.min(1800, ctx.enemyHp),
        score: ctx.turnScore, "add-score": best.score, direct: best.direct + best.onSettle, "left-dice": best.remaining
      });
      switchTab("boss");
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
    $(".boss-form").addEventListener("input", (event) => {
      if (event.target.id === "boss-combo" && event.target.checked) $("#boss-left-dice").value = "0";
      if (num("boss-left-dice")) $("#boss-combo").checked = false;
      calculateBoss();
    });
    $("#calculate-boss").addEventListener("click", calculateBoss);
    $("#boss-example").addEventListener("click", () => fillBoss({
      tube: 1, turn: 1, "roll-number": 1, "enemy-hp": 1800, score: 0, "add-score": 2700,
      direct: 0, "left-dice": 0, "player-hp": 5750
    }));
  }

  $("#dice-inputs").innerHTML = [1, 5, 2, 4, 3, 6].map((face, i) => `
    <label class="dice-input"><span>方块 ${i + 1}</span><select>
      ${[1, 2, 3, 4, 5, 6].map((n) => `<option value="${n}" ${n === face ? "selected" : ""}>${n}</option>`).join("")}
    </select></label>`).join("");
  renderBuilds();
  bindEvents();
  analyzeRoll();
  calculateBoss();
})();
