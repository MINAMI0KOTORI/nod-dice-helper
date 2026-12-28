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
      play: "三至六连的基础分依次为 600、750、900、1250。三对和同点失效，能拆成两组三连时仍可全选。星痕投出 1 时可补顺子。"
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
  const { opponents, ranked, effects } = DiceMatches;
  const { levels } = DiceRules;
  const chapters = ["I", "II", "III", "IV", "V", "VI", "VII"];
  const opponent = () => opponents.find((m) => m.weather === $("#opponent").value);
  const effectMatch = () => opponents.find((m) => m.weather === $("#weather").value);
  const bars = () => effects[$("#weather").value][2] || 1;
  const clearsWithDirect = (c, ctx) => ctx.tube < (effects[ctx.weather][2] || 1) && c.direct >= ctx.enemyHp;
  const isHard = () => Boolean(opponent()?.hard && $("#difficulty").value === "hard");
  const matchHp = () => isHard() ? opponent().hard : effectMatch().hp;
  const digits = (text) => text.normalize("NFKC").replace(/[^1-6]/g, "");
  const maxDice = () => $("#weather").value === "abundance5" ? 7 : $("#weather").value === "abundance7" ? 8 : 6;
  let current;

  function num(id, fallback = 0) {
    const field = $(`#${id}`);
    if (!field.value) return fallback;
    return Math.max(Number(field.min || 0), Math.min(Number(field.max || 99999999), Math.trunc(Number(field.value))));
  }

  function setupMatches() {
    for (const level of levels) {
      for (const field of [$("#fate-level"), $("#boss-level")]) {
        const selected = level.level === 7;
        field.add(new Option(`${level.level} 级 · 满血 ${level.hp}`, level.level, selected, selected));
      }
    }
    function addGroup(select, label, items, text) {
      const group = document.createElement("optgroup");
      group.label = label;
      for (const m of items) group.append(new Option(text(m), m.weather));
      select.append(group);
    }
    addGroup($("#opponent"), "挑战赛", ranked, (m) => `${chapters[m.chapter - 1]} · ${m.name}`);
    for (const [index, chapter] of chapters.entries()) {
      addGroup($("#opponent"), `常规赛 · ${chapter}`, DiceMatches.normal.filter((m) => m.chapter === index + 1),
        (m) => `${chapter} · ${m.name}`);
    }
    $("#weather").add(new Option(effects.normal[0], "normal", true, true));
    for (const series of ["丰饶", "衡平", "倾覆", "律令", "焚燃"]) {
      const items = Object.keys(effects).filter((key) => effects[key][0].startsWith(series));
      addGroup($("#weather"), series, items.map((weather) => ({ weather })), (m) => effects[m.weather][0]);
    }
    for (let i = 1; i <= 6; i++) $("#penalty-die").add(new Option(`方块 ${i}`, i));
    $("#level-table").innerHTML = ranked.map((m, i) => `
      <tr><td>${i + 1} 级</td><td>${fmt(levels[i].hp)}</td><td>Lv.${levels[i].badgeLevel}</td><td>${levels[i].curioSlots}</td>
      <td>${m.name}</td><td>${m.rivalLevel}</td><td>${fmt(m.hp)} × ${effects[m.weather][2] || 1}</td>
      <td>${effects[m.weather][0]}</td></tr>`).join("");
  }

  function syncPlayer(source, reset = false) {
    const level = num(source === "boss-level" ? "boss-level" : "fate-level");
    const max = levels[level - 1].hp;
    const hp = $("#player-hp");
    const full = reset || !hp.max || hp.value === hp.max;
    if (source === "boss-player-hp") hp.value = $("#boss-player-hp").value;
    if (source !== "player-hp" && source !== "boss-player-hp" && full) hp.value = max;
    if (+hp.value > max) hp.value = max;
    $("#boss-player-hp").value = hp.value;
    $("#fate-level").value = $("#boss-level").value = level;
    hp.max = $("#boss-player-hp").max = max;
    $("#player-hp-label").textContent = $("#boss-player-hp-label").textContent = `我的当前生命 / ${fmt(max)}`;
    $("#build-slots").textContent = `命运 ${level} 级 · 1 枚徽记 · 6 枚方块 · ${levels[level - 1].curioSlots} 个收藏品槽`;
    calculateBoss();
  }

  function startMatch() {
    for (const id of ["turn-score", "weather-turn", "roll-count", "heat-energy", "reward-marks"]) {
      const field = $(`#${id}`);
      field.value = field.defaultValue;
    }
    for (const id of ["has-combo", "startrace-ready", "ensemble-spent", "pure-gold-ready"]) {
      $(`#${id}`).checked = false;
    }
    $("#elixir-number").value = 0;
    $("#elixir-left").value = $("#elixir-left").max;
    $("#dice-count").value = 6;
    syncPlayer("fate-level", true);
  }

  function changeMatch(source) {
    const selected = opponent();
    if (source === "opponent") $("#difficulty").value = "easy";
    if (source === "weather" && selected?.weather !== $("#weather").value) $("#opponent").value = "";
    if (source === "opponent" && selected) $("#weather").value = selected.weather;
    const weather = $("#weather").value;
    if (opponent() && ["opponent", "difficulty", "first-match"].includes(source)) startMatch();
    $("#difficulty-field").hidden = !opponent()?.hard;
    $("#tube-field").hidden = bars() === 1;
    $("#weather-tube").options[2].hidden = bars() < 3;
    $("#weather-tube").options[2].disabled = bars() < 3;
    $("#weather-tube").value = 1;
    $("#enemy-max-hp").value = matchHp();
    if (opponent()) $("#enemy-hp").value = matchHp();
    for (const id of ["first-spent", "bust-spent"]) $(`#${id}`).checked = false;
    for (const id of ["picks-before", "heal-amount", "penalty-die"]) $(`#${id}`).value = 0;
    $("#prior-faces").value = "";
    $("#pool").value = 6;
    const size = weather === "abundance5" ? 7 : 6;
    if (num("dice-count") >= 6) $("#dice-count").value = size;
    for (const option of $("#dice-count").options) option.disabled = option.hidden = +option.value > maxDice();
    $("#quick-dice").maxLength = maxDice();
  }

  function matchNotes(ctx) {
    const selected = opponent();
    const m = effectMatch();
    const rival = isHard() ? m.hardLevel : m.rivalLevel;
    const info = [];
    if (selected) {
      info.push(m.ranked ? `挑战赛 ${chapters[m.chapter - 1]}` : `常规赛 · ${isHard() ? "困难" : "简单"}`);
      if (rival) info.push(`对手命运等级 ${rival}`);
      info.push(`${fmt(matchHp())} 生命 × ${bars()} 管`);
      if (m.ranked) {
        info.push(`首战我方 ${m.chapter} 级${m.reward ? `，首胜升至 ${m.chapter + 1} 级` : ""}`);
        if (ctx.level !== m.chapter) info.push(`当前按我方 ${ctx.level} 级${ctx.level < m.chapter ? "预览" : "重打"}`);
      }
    } else if (ctx.weather !== "normal") info.push(`对应对手：${m.name}`);
    $("#match-info").textContent = info.join(" · ");
    $("#match-info").hidden = !info.length;
    $("#weather-description").textContent = effects[ctx.weather][1];
    const unlockedBy = ranked.find((r) => r.reward === ctx.badge);
    const preview = unlockedBy && ctx.level <= unlockedBy.chapter;
    const first = $("#first-match");
    first.hidden = !selected?.ranked || (ctx.level === m.chapter && !preview);
    if (!first.hidden) first.textContent = `首战重置：命运 ${m.chapter} 级 · 满血 ${fmt(levels[m.chapter - 1].hp)}` +
      (unlockedBy && m.chapter <= unlockedBy.chapter ? " · 换命运徽记" : "");
    $("#profile-note").textContent = ctx.weather === "tilt4" ? "按无徽记效果估算" :
      `徽记 Lv.${ctx.badgeLevel} · ` + (preview ? `预览，首胜${unlockedBy.name}后获得` :
        ctx.badge === "fate" ? "命运徽记无特性" : ctx.level < 4 ? "命运 4 级升至 Lv.2" :
        ctx.level < 6 ? "命运 6 级升至 Lv.3" : "已达最高等级");
  }

  function formState() {
    const badge = $("#badge").value;
    const weather = $("#weather").value;
    const level = num("fate-level");
    const hasCombo = $("#has-combo").checked;
    const maxBadge = levels[level - 1].badgeLevel;
    $$("[data-badge]").forEach((el) => { el.hidden = weather === "tilt4" || !el.dataset.badge.split(" ").includes(badge); });
    $$("[data-weather]").forEach((el) => { el.hidden = !el.dataset.weather.split(" ").includes(weather); });
    $("#prior-field").hidden = weather !== "balance10" || num("weather-tube") === 1;
    $("#startrace-ready").disabled = hasCombo;
    $("#ensemble-spent").disabled = maxBadge < 3;
    const fullElixir = $("#elixir-left").value === $("#elixir-left").max;
    $("#elixir-left").max = maxBadge >= 3 ? 4 : 3;
    if (fullElixir) $("#elixir-left").value = $("#elixir-left").max;
    $("#heat-energy").max = maxBadge >= 3 ? 7 : 8;
    $("#enemy-hp").max = weather === "abundance12" ? "1800" : "";
    for (const field of [$("#elixir-left"), $("#heat-energy"), $("#enemy-hp")]) {
      if (field.max && +field.value > +field.max) field.value = field.max;
    }
    return {
      badge, weather, level, hasCombo, turnScore: num("turn-score"), enemyHp: num("enemy-hp", 1),
      playerHp: num("player-hp", 1), enemyMaxHp: num("enemy-max-hp", 1),
      pool: num("pool"), priorFaces: [...digits($("#prior-faces").value)].map(Number),
      penaltyDie: num("penalty-die"), picksBefore: num("picks-before"), healAmount: num("heal-amount"),
      firstSpent: $("#first-spent").checked, bustSpent: $("#bust-spent").checked,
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
    if (ctx.badge === "resound") lines.push("对子按录像面板估分，未另计旧闹钟等收藏品加成。尚未核对卸下全部收藏品后的分值。");
    if (ctx.badge === "elixir") {
      if (!ctx.elixirNumber) lines.push("请先填发光的灵药点数，当前按普通点数计算。");
      else if (!ctx.elixirLeft) lines.push("灵药次数已用完，发光点数按普通点数处理。");
      else if (best?.triggers) lines.push(`灵药触发 ${best.triggers} 次，选取后还剩 ${ctx.elixirLeft - best.triggers} 次。`);
    }
    if (ctx.star && !diceInputs().some((el) => !el.disabled && el.value === "1")) {
      lines.push("桌面没有 1，星痕无法补位。");
    }
    if (ctx.badge === "ensemble") {
      const four = ctx.fourScore ? `${fmt(ctx.fourScore)}（自填）` : "750";
      lines.push(`共舞：三至六连基础分分别为 600、${four}、900、1250。三对和同点失效，能拆成两组顺子时仍可全选。`);
    }
    if (ctx.badge === "flare" && best) {
      lines.push(ctx.blazing ? `炽炎按整桌点数加 ${fmt(best.heatBonus)} 分${ctx.badgeLevel >= 3 ? "，本掷得分再提高 20%" : ""}。` :
        `还差 ${(ctx.badgeLevel >= 3 ? 7 : 8) - ctx.heat} 格进入炽炎。`);
    }
    if (ctx.badge === "everlight") lines.push("已激活标记的即时奖励请计入输入值。纯金仅按一枚投出 2 计算。");
    if (ctx.weather === "abundance12") {
      if (ctx.turn <= 2) lines.push("前两回合扣除累计分数的 30%，扣除量向下取整，直伤另计。");
      if (best?.fourth) lines.push("阶段三第四掷已加 300 分。");
    }
    if (best && clearsWithDirect(best, ctx)) {
      lines.push("选取直伤已足以打空当前管。请先核对游戏是否换管，再按新阶段、剩余生命和累计分重新录入。");
    }
    if (best && !best.remaining && best.comboHeal) {
      const heal = Math.min(ctx.maxHp - ctx.playerHp, best.comboHeal);
      lines.push(`若全选重投，连击最多恢复 ${best.comboHeal} 生命，实际可回 ${fmt(heal)}，预计生命 ${fmt(ctx.playerHp + heal)}。`);
    }
    if (best?.rate && !best.reduced) lines.push(`结算扣除 ${best.rate}%，预计计分 ${fmt(best.points)}。`);
    if (best?.cleared) lines.push("本回合得分不足 500，结算时分数清零，直伤另计。");
    if (best?.weatherCombo) lines.push(`若全选重投，连击时另加约 ${fmt(best.weatherCombo)} 分。`);
    if (best?.pickHeal) lines.push(`本次选取回复 ${fmt(best.pickHeal)} 生命。`);
    if (best?.settleHeal) lines.push(`若结算，预计回复 ${fmt(best.settleHeal)} 生命。`);
    if (best?.endHit) lines.push(`本次行动结束将损失 ${fmt(best.endHit)} 生命。`);
    if (best?.reflection) lines.push(`若结算，预计共受 ${fmt(best.reflection)} 反伤${best.pickReflection ? `，其中选取直伤已触发 ${fmt(best.pickReflection)}` : ""}。`);
    if (best?.fatalSettle) lines.push("预计自损可能耗尽当前生命，请核对结算先后顺序。");
    if (ctx.rollHit) lines.push(`本掷已触发 ${fmt(ctx.rollHit)} 自伤。我的当前生命请填受伤后数值。`);
    if (ctx.weather === "tilt3") lines.push(`生命须保持在 ${fmt(Math.ceil(ctx.maxHp / 5))} 或以上。`);
    if (ctx.weather === "tilt5" && !ctx.penaltyDie) lines.push("当前按未选到标记方块计算。");
    if (ctx.weather === "balance14" && ctx.tube === 2 && best?.left) {
      lines.push(`若本回合就此结束，我方可回 ${fmt(best.endHeal)}，对手可回 ${fmt(best.enemyEndHeal)}，对手预计剩 ${fmt(best.left + best.enemyEndHeal)} 生命。`);
    }
    if (ctx.weather === "law9" && ctx.healAmount) lines.push(`按先回血后结算估算，对手回复 ${fmt(best?.enemyHeal || 0)} 生命。`);
    if (ctx.weather === "law7") lines.push(`本管单次伤害最多 ${fmt(Math.floor(ctx.enemyMaxHp / 4))}。`);
    if (ctx.weather === "balance8" && !ctx.bustSpent) lines.push(ctx.freeRetry ? "首次空掷后可再投一次，表内是单次空掷率。" : "本回合首次空掷会额外受到 500 伤害。");
    if (ctx.weather === "abundance9" && ctx.roll === 1) lines.push("首投请填游戏变换后的点数，工具不会再改一次。");
    if (ctx.weather === "balance1") lines.push("衡平：单方块基础分翻倍，其他组合基础分减半。");
    if (ctx.weather === "balance10" && ctx.tube >= 2 && best) lines.push(`合并此前与本次选取，共 ${best.settleBonus / 75} 种点数。每种只在结算时加一次。`);
    if (best?.risk === 1) lines.push("剩余 1 枚无法满足至少选 2 枚的限制，重投必定空掷。");
    if (ctx.weather === "tilt2" && !ctx.hasCombo) lines.push("倾覆：尚未连击，对手至少保留 1 生命。需先全选并重投。");
    if (ctx.weather === "burn1") lines.push("焚燃：空掷时自己还会受到 500 伤害。");
    if (ctx.weather === "law1") lines.push(ctx.turn < 4 ? `律令：第 4 回合结束前须取胜，含本回合剩 ${5 - ctx.turn} 回合。` :
      ctx.turn === 4 ? "律令：最后一回合，分数不够时必须继续投。" : "律令：已超过 4 回合限制，请核对回合数。");
    if (best?.comboBonus) lines.push("深岩 +450 仅在全选后重投时触发，未计入立即结算。");
    return lines.map((line) => `<div class="small-callout">${line}</div>`).join("");
  }

  function action(c, ctx) {
    if (clearsWithDirect(c, ctx)) return `选 ${dice(c.picked)} 后核对下一管`;
    if (c.settle) return `选 ${dice(c.picked)} 后结算`;
    if (!c.remaining) return `全选 ${dice(c.picked)}，重投 ${c.reroll} 枚触发连击`;
    return `选 ${dice(c.picked)}，重投剩余 ${c.remaining} 枚`;
  }

  function description(c) {
    return c.groups.map((g) => g.label).join(" + ") +
      (c.penalized ? "，含标记方块的组合已减分" : "") +
      (c.bonus ? `，已含首次加分 ${c.bonus}` : "") +
      (c.settleBonus ? `，结算加 ${c.settleBonus} 分` : "") +
      (c.selfHit ? `，选取自损 ${c.selfHit}` : "") +
      (c.direct ? `，直伤 ${fmt(c.direct)}` : "") +
      (c.onSettle ? `，结算额外伤害 ${fmt(c.onSettle)}` : "");
  }

  function renderRecommendation(result) {
    const { ctx, best, choices } = result;
    const content = $("#recommendation-content");
    const incomplete = ctx.badge === "elixir" && !ctx.elixirNumber && ctx.elixirLeft;
    $("#send-boss").hidden = !best || ctx.weather !== "abundance12";
    const status = !best ? (incomplete || ctx.freeRetry ? "warning" : "danger") :
      best.fatalSettle ? "danger" : best.settle && !best.enough ? "warning" : "";
    $("#status-dot").className = `status-dot ${status}`;
    if (ctx.failed || best?.fatalPick) {
      content.innerHTML = `<div class="recommendation-main danger"><h4>${ctx.failed ?
        "当前状态已触发失败条件" : "所有选法都有致命自损风险"}</h4><p>请核对当前生命、回合与特殊效果。</p></div>${notes(result)}`;
      return;
    }
    if (!best) {
      content.innerHTML = `<div class="recommendation-main ${status}">
        <div class="recommendation-label">${incomplete ? "还缺一项" : ctx.freeRetry ? "可再次重投" : "空掷警告"}</div>
        <h4>${incomplete ? "请确认灵药点数" : "当前没有可选方块"}</h4>
        <p>${incomplete ? "发光的方块可能可以单独选取。" : ctx.freeRetry ? "衡平·VIII 允许本回合首次空掷后重投。使用后请勾选已触发。" : "若点数和状态无误，本次为空掷，本回合累计分数清零。"}</p>
      </div>${notes(result)}`;
      return;
    }
    const headline = best.fatalSettle ? "结算自损可能耗尽生命" : clearsWithDirect(best, ctx) ? "选取直伤可打空当前血条" :
      best.revive ? "结算后对手将复活" : best.enough ? "建议结算，可打空当前血条" : best.settle ? "保住分数，建议结算" :
      !best.remaining ? "全选后重投，继续连击" : "保留得分，继续重投";
    const labels = best.enough ? `预计伤害达到对手当前 ${fmt(ctx.enemyHp)} 生命。` :
      `现在结算，对手还剩 ${fmt(best.left)} 生命。`;
    content.innerHTML = `
      <div class="recommendation-main ${status}">
        <div class="recommendation-label">${BADGES[ctx.badge].title} · 徽记 Lv.${ctx.badgeLevel} · ${effects[ctx.weather][0]}</div>
        <h4>${headline}</h4>
        <p class="action-line">${action(best, ctx)}</p>
        <div class="metric-row">
          <div class="metric"><b>${fmt(best.added)}</b><span>本掷新增分数</span></div>
          <div class="metric"><b>${fmt(best.damage)}</b><span>若结算伤害</span></div>
          <div class="metric"><b>${pct(best.risk)}</b><span>若重投空掷率</span></div>
        </div>
        <p>${description(best)}。</p>
        <p>累计 ${fmt(best.base)} 分。${labels}</p>
      </div>
      ${notes(result)}
      <div class="candidate-list">${choices.slice(1).filter((c) => !c.fatalPick && !(c.settle && c.fatalSettle)).slice(0, 3).map((c, i) => `
        <div class="candidate"><strong>备选 ${i + 1} · ${action(c, ctx)}</strong>
          <span>${description(c)} · 若结算 ${fmt(c.damage)} 伤害 · 若重投空掷 ${pct(c.risk)}</span>
        </div>`).join("")}</div>`;
  }

  function renderScoring({ choices, risks, best }) {
    const options = [...choices].sort((a, b) => b.damage - a.damage || b.added - a.added);
    $("#scoring-list").innerHTML = options.slice(0, 10).map((c) => `
      <div class="score-pill ${c.mask === best?.mask ? "special" : ""}">
        <b>+${fmt(c.added)} 分</b><span>${dice(c.picked)} · ${description(c)}</span>
      </div>`).join("") || `<div class="small-callout">按当前输入没有有效组合，请检查点数和流派状态。</div>`;
    $("#risk-rows").innerHTML = risks.map((risk, index) => {
      const tip = risk === 1 ? "必定空掷" : risk === 0 ? "一定有可选组合" : risk >= 0.3 ? "优先保分" : risk >= 0.15 ? "看对手血量" : "低分时可重投";
      return `<tr class="${best?.reroll === index + 1 ? "risk-selected" : ""}">
        <td>${index + 1} 枚</td><td>${pct(risk)}</td><td>${tip}</td></tr>`;
    }).join("");
  }

  function analyzeRoll() {
    const count = num("dice-count");
    const fields = diceInputs();
    if ($("#weather").value === "abundance7" && count > num("pool")) $("#pool").value = count;
    for (const option of $("#penalty-die").options) option.disabled = +option.value > count;
    if (num("penalty-die") > count) $("#penalty-die").value = 0;
    current = DiceRules.advise(fields.slice(0, count).map((field) => +field.value), formState());
    const { ctx, best, values } = current;
    matchNotes(ctx);
    const base = (ctx.badge === "bedrock" ? 150 : 100) *
      (ctx.weather === "balance1" ? 2 : ctx.weather === "balance10" ? 0.8 : 1);
    $("#single-rule").innerHTML = ctx.weather === "tilt1" ? "每次至少选 <b>2</b> 枚" : `单 <b>1</b> ${base} 分 &nbsp; ` +
      (ctx.weather === "balance6" ? "投出 <b>5</b> 变为 6" : `单 <b>5</b> ${base / 2} 分`);
    fields.forEach((field, i) => {
      field.parentElement.hidden = i >= maxDice();
      field.disabled = i >= count;
      if (!field.disabled) field.value = values[i];
      const selected = !best?.fatalPick && Boolean(best?.mask & (1 << i));
      field.parentElement.classList.toggle("is-disabled", field.disabled);
      field.parentElement.classList.toggle("is-picked", selected);
      const marked = ctx.penaltyMask & (1 << i);
      field.previousElementSibling.textContent = `${selected ? "✓ " : ""}${marked ? "标记" : "方块"} ${i + 1}`;
    });
    if (document.activeElement !== $("#quick-dice") || ctx.weather === "balance6") $("#quick-dice").value = values.join("");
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
    const maxHp = levels[num("boss-level") - 1].hp;
    const direct = num("boss-direct");
    const result = DiceRules.settlement(num("boss-score") + num("boss-add-score"), direct, {
      weather: "abundance12", tube, enemyHp: hp, turn: num("boss-turn", 1), roll: num("boss-roll-number", 1)
    });
    const remaining = num("boss-left-dice");
    const heal = !remaining && $("#boss-combo").checked ? result.comboHeal : 0;
    const advice = tube < 3 && direct >= hp ? "若选取直伤已打空本管，先核对换管，再录入新阶段" :
      result.enough ? (tube === 3 ? "结算可打空最后一管" : "优先结算，溢出伤害不会转移") :
      !remaining ? "可全选重投，注意空掷会清零" : remaining <= 2 ? "剩余方块少，优先保分" : "可以考虑继续重投";
    $("#boss-result").innerHTML = `
      <span class="section-kicker">CALCULATION</span>
      <h3>${result.enough ? "结算可打空当前一管" : "本次还打不空当前一管"}</h3>
      <div class="big-number ${result.enough ? "" : "danger"}">${fmt(result.damage)}</div>
      <p>${result.fourth ? "第四掷已加 300 分。" : ""}${result.reduced ? `前两回合扣除 30%（向下取整），本次扣 ${fmt(result.base - result.points)} 分。` : "本回合分数不再降低。"}${direct ? `另计 ${fmt(direct)} 伤害。` : ""}</p>
      <div class="result-list">
        <div><span>当前血条</span><b>第 ${tube} 管 · 还剩 ${fmt(hp)}</b></div>
        <div><span>本回合累计分数</span><b>${fmt(result.base)}</b></div>
        <div><span>若结算当前管剩余</span><b>${fmt(result.left)}</b></div>
        <div><span>打空还差分数</span><b>${fmt(result.missingScore)}</b></div>
        <div><span>若改为连击回血</span><b>${heal ? `+${fmt(Math.min(maxHp - playerHp, heal))}，预计生命 ${fmt(Math.min(maxHp, playerHp + heal))} / ${fmt(maxHp)}` :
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
    $("#first-match").addEventListener("click", () => {
      const level = opponent().chapter;
      $("#fate-level").value = level;
      const unlock = ranked.find((m) => m.reward === $("#badge").value);
      if (unlock && level <= unlock.chapter) $("#badge").value = "fate";
      changeMatch("first-match");
      analyzeRoll();
    });
    $("#quick-dice").addEventListener("focus", (event) => event.target.select());
    $("#quick-dice").addEventListener("blur", (event) => {
      event.target.value = diceInputs().filter((el) => !el.disabled).map((el) => el.value).join("");
    });
    $("#tab-advisor").addEventListener("input", (event) => {
      const id = event.target.id;
      if (["fate-level", "player-hp"].includes(id)) syncPlayer(id);
      if (["opponent", "weather", "difficulty"].includes(id)) changeMatch(id);
      if (id === "weather-tube" && opponent()) $("#enemy-hp").value = matchHp();
      if (id === "pool" && num("dice-count") > num("pool")) $("#dice-count").value = num("pool");
      if (id === "quick-dice") {
        const entry = digits(event.target.value).slice(0, maxDice());
        event.target.value = entry;
        if (!entry) return;
        $("#dice-count").value = entry.length;
        const fields = diceInputs();
        [...entry].forEach((n, index) => { fields[index].value = n; });
      }
      analyzeRoll();
    });
    $("#reset-advisor").addEventListener("click", () => {
      $$("#tab-advisor input, #tab-advisor select").forEach((el) => {
        if (el.type === "checkbox") el.checked = el.defaultChecked;
        else if (el.tagName === "SELECT") el.value = [...el.options].find((o) => o.defaultSelected)?.value ?? el.options[0].value;
        else el.value = el.defaultValue;
      });
      changeMatch("reset");
      syncPlayer("fate-level", true);
      analyzeRoll();
    });
    $("#random-roll").addEventListener("click", () => {
      diceInputs().forEach((field) => { if (!field.disabled) field.value = 1 + Math.floor(Math.random() * 6); });
      if ($("#weather").value === "abundance9" && num("roll-count") === 1) {
        const changed = diceInputs().find((el) => !el.disabled && !["1", "5"].includes(el.value));
        if (changed) changed.value = "5";
      }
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
      if (["boss-level", "boss-player-hp"].includes(event.target.id)) {
        syncPlayer(event.target.id);
        analyzeRoll();
        return;
      }
      if (event.target.id === "boss-combo" && event.target.checked) $("#boss-left-dice").value = "0";
      if (num("boss-left-dice")) $("#boss-combo").checked = false;
      calculateBoss();
    });
    $("#calculate-boss").addEventListener("click", calculateBoss);
    $("#boss-example").addEventListener("click", () => fillBoss({
      tube: 1, turn: 1, "roll-number": 1, "enemy-hp": 1800, score: 0, "add-score": 2700,
      direct: 0, "left-dice": 0
    }));
  }

  $("#dice-inputs").innerHTML = [1, 5, 2, 4, 3, 6, 1, 5].map((face, i) => `
    <label class="dice-input"><span>方块 ${i + 1}</span><select>
      ${[1, 2, 3, 4, 5, 6].map((n) => `<option value="${n}" ${n === face ? "selected" : ""}>${n}</option>`).join("")}
    </select></label>`).join("");
  setupMatches();
  changeMatch("init");
  syncPlayer("fate-level", true);
  renderBuilds();
  bindEvents();
  analyzeRoll();
})();
