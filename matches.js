// Opponent HP is per bar. The player's own Fate Level is independent on rematches.
const DiceMatches = (() => {
  "use strict";

  // Keys use the printed effect numbers, including gaps in each series.
  const effects = {
    normal: ["无特殊效果", "按通常规则计算。"],
    abundance1: ["丰饶·I", "每回合首次选取对子、三对或同点，额外加 200 分。"],
    abundance2: ["丰饶·II", "每回合首次选取顺子，额外加 200 分。"],
    abundance3: ["丰饶·III", "结算时不足 300 分，额外加 300 分。"],
    abundance4: ["丰饶·IV", "只剩 1 枚时投出 2 或 6，也可单选，基础分为 0。"],
    abundance5: ["丰饶·V", "开局双方各多一枚苍白方块，连击后重投 7 枚。"],
    abundance6: ["丰饶·VI", "本回合成功选取至少 3 次，结算时回复分数的 30%。"],
    abundance7: ["丰饶·VII", "仅剩 1 枚时投出并触发连击，本回合多 1 枚苍白方块，上限 8 枚。"],
    abundance8: ["丰饶·VIII", "一方每次受伤，另一方同时受到 200 伤害，不再连锁触发。"],
    abundance9: ["丰饶·IX", "每回合首投将一个非 1、5 点改为 5。请录入画面上的最终点数。"],
    abundance10: ["丰饶·X", "每回合首次选取对子、三对或同点加 100 分。第 2 管起，连击后本回合得分提高 15%。", 2],
    abundance12: ["丰饶·XII", "前两回合减分 30%。第 2 管起连击回血 500；第 3 管每回合第 4 掷加 300 分。", 3],
    balance1: ["衡平·I", "单方块基础分翻倍，其余组合基础分减半。"],
    balance2: ["衡平·II", "行动结束时损失自身生命上限的 10%。"],
    balance3: ["衡平·III", "从第 5 回合起，所有得分提高 30%。"],
    balance4: ["衡平·IV", "开局随机分配双方的非传说方块。请按实际方块录入。"],
    balance5: ["衡平·V", "回血改为对手受到等量伤害。请填本次将触发的回血量。"],
    balance6: ["衡平·VI", "所有投出的 5 都变为 6，重投概率也按改点后计算。"],
    balance7: ["衡平·VII", "未连击时结算减分 40%；触发连击时额外获得当前分数的 20%。"],
    balance8: ["衡平·VIII", "每回合首次空掷：偶数回合可重投一次，奇数回合自受 500 伤害。"],
    balance9: ["衡平·IX", "开局双方各随机交换一枚非传说方块。请按实际方块录入。"],
    balance10: ["衡平·X", "含 1 或 5 的组合基础分降低 20%，同组只扣一次。第 2 管起，结算时本回合每选过一种点数加 75 分。", 2],
    balance12: ["衡平·XII", "选取同点、三对或对子时自受 100 伤害。第 2 管起，含偶数点的组合基础分提高 10%。", 2],
    balance14: ["衡平·XIV", "触发连击回复 300 生命。第 2 管起，每回合结束双方再回复 5% 生命。", 2],
    tilt1: ["倾覆·I", "每次至少选 2 枚。若只能选一枚，则为空掷。"],
    tilt2: ["倾覆·II", "本回合连击前对手至少保留 1 生命。"],
    tilt3: ["倾覆·III", "我方生命低于上限的 20% 时直接失败。"],
    tilt4: ["倾覆·IV", "对手无视我方徽记及收藏品。按无徽记加成估算，请核对实际可选组合。"],
    tilt5: ["倾覆·V", "每回合开始随机标记一枚非传说方块，含该枚的组合基础分降低 70%。"],
    tilt6: ["倾覆·VI", "每投出一个 1，自身受到 150 伤害。"],
    tilt7: ["倾覆·VII", "一次选取偶数枚方块，自身受到 444 伤害。"],
    law1: ["律令·I", "第 4 回合结束后我方失败。"],
    law3: ["律令·III", "每次最多选 4 枚方块。"],
    law4: ["律令·IV", "前 3 回合击败对手时，对手复活并恢复本阶段生命上限的 50%。"],
    law6: ["律令·VI", "每次选取回复所选点数总和 × 15 的生命。"],
    law7: ["律令·VII", "单次伤害上限为对手本阶段生命上限的 25%。"],
    law9: ["律令·IX", "我方回血时对手也回复等量生命。已发生的回血请直接计入当前生命。"],
    law11: ["律令·XI", "奇数回合得分降低 15%。第 2 管起，一方每次受伤，另一方受到 100 伤害，不再连锁触发。", 2],
    burn1: ["焚燃·I", "空掷时自己额外受到 500 伤害。"],
    burn3: ["焚燃·III", "每次重投有 30% 概率使累计分数减半。请按触发后的实际累计分录入。"],
    burn5: ["焚燃·V", "结算时不足 500 分则清零。"],
    burn6: ["焚燃·VI", "每次选取自受 200 伤害。"],
    burn8: ["焚燃·VIII", "一次只选 1 枚时自受 300 伤害。"]
  };

  // The number on the right of the in-game opponent screen can differ from
  // the chapter on the left. Only show rival levels seen in the recording.
  const ranked = [
    ["艾莉盖特", "abundance9", 2000, 2, "bedrock"],
    ["“绝境反击”布里吉特", "abundance10", 1250, 3, "resound"],
    ["安布罗司", "balance10", 1700, 4, "elixir"],
    ["“追猎命运”布兰登", "balance12", 1900, 5, "ensemble"],
    ["“乱投一气”乔伊斯", "law11", 2100, 6, "flare"],
    ["华宴侍者", "balance14", 2400, 7, "everlight"],
    ["曼弗雷德", "abundance12", 1800, "？"]
  ].map(([name, weather, hp, rivalLevel, reward], i) =>
    ({ name, weather, hp, rivalLevel, reward, chapter: i + 1, ranked: true }));

  // Normal matches in the order of the in-game tabs. Difficulty changes HP.
  const normal = [
    [1, "米米", "normal", 1600, 3400, 1, 4],
    [1, "“巧手”塞维尼", "abundance5", 1600, 3400],
    [1, "“瘦子”怀亚特", "burn1", 2200, 4000],
    [2, "马仪", "tilt7", 2200, 4000],
    [2, "迪伦", "burn5", 2200, 4000],
    [2, "威吉老妈", "balance6", 2800, 4600, null, 6],
    [3, "文森特·琼斯", "tilt1", 2800, 4600],
    [3, "冷漠的杰西卡", "burn8", 2800, 4600, 3],
    [3, "“十分钟快修”德雷斯", "law4", 3400, 5200],
    [3, "文崔斯", "law1", 2800, 4600],
    [4, "“磐石”布朗特", "law7", 3400, 5200],
    [4, "荒野行者", "law3", 3400, 5200],
    [4, "老弗朗索瓦（弗朗索瓦兹）", "balance2", 3400, 5200],
    [4, "“乌鸫”", "balance4", 4000, 5800],
    [4, "热心的机械师", "abundance1", 3400, 5200],
    [4, "“逆刃”", "tilt5", 3400, 5200],
    [5, "淘金客猎手", "abundance2", 4000, 5800],
    [5, "开心的雷迪欧", "burn3", 4000, 5800],
    [5, "“灰脚”", "burn6", 4000, 5800],
    [5, "认真的淘金客", "tilt6", 4000, 5800],
    [5, "“致命精准”芙蕾雅", "law6", 4600],
    [5, "“锯齿”", "abundance8", 4000, 5800],
    [6, "活泼的淘金客", "abundance6", 4600],
    [6, "“群山”", "balance9", 4600],
    [6, "沉默的男人", "balance8", 4600],
    [6, "格里宾", "balance5", 4600],
    [6, "“短刀”", "abundance3", 5200],
    [6, "“齿轮”耶格尔", "tilt3", 4600],
    [6, "梅尔", "balance1", 4600],
    [7, "精明的女士", "abundance4", 5200],
    [7, "乔瓦娜·翡萨烈", "tilt2", 5200],
    [7, "贝拉克", "abundance7", 5200],
    [7, "米耶尔", "balance7", 5200],
    [7, "塔希娅", "tilt4", 5200],
    [7, "威吉老爹", "law9", 5200],
    [7, "憨厚的淘金客", "balance3", 5200]
  ].map(([chapter, name, weather, hp, hard, rivalLevel, hardLevel]) =>
    ({ chapter, name, weather, hp, hard, rivalLevel, hardLevel }));
  const opponents = [...ranked, ...normal];
  return { effects, ranked, normal, opponents };
})();

if (typeof module !== "undefined") module.exports = DiceMatches;
