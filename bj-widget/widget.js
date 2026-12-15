// 21点 Hi-Lo 计数：6 副牌，真数 = 流水 ÷ 剩余副数（与 bj-helper 同算法），下注按 1–12 梯度。
const DECKS = 6, CARDS = DECKS * 52;
const RAMP = [["≤+1", 1], ["+2", 2], ["+3", 4], ["+4", 6], ["+5", 8], ["≥+6", 12]];
const P = (light, dark) => ({ light, dark });
const INK = "#FFFFFF", FELT = P("#0E4D33", "#0A3524"), WELL = P("#1C6E4A", "#155A3B"), GOLD = P("#F2C14E", "#E9B949"), DARK = "#0A3524", TRACK = "#FFFFFF26", EDGE = "#FFFFFF40";
const MINUS = "−";
const sign = (n, d = 0) => (n > 0 ? "+" : n < 0 ? MINUS : "") + Math.abs(n).toFixed(d);
const calc = s => {
  const dealt = Math.min(s.dealt, CARDS), decks = Math.max(0.5, Math.round((CARDS - dealt) / 52 * 10) / 10);
  const tc = Math.round(s.rc / decks * 10) / 10, f = Math.floor(tc + 1e-9), tier = f <= 1 ? 0 : Math.min(5, f - 1);
  return { dealt, decks, tc, tier, bet: RAMP[tier][1], ins: tc >= 3, full: dealt >= CARDS };
};

// from parts.js, as it is
const FULL = { maxWidth: "infinity", maxHeight: "infinity" };
const system = ({ ground = { light: "#FFFFFF", dark: "#1F1F1F" }, well = { light: "#F4F4F4", dark: "#2C2C2C" }, ink = { light: "#1A1A1A", dark: "#EFEFEF" }, gray = { light: "#1A1A1AB3", dark: "#EFEFEFB3" }, accent = ink, muted = { light: "#1A1A1A9E", dark: "#EFEFEF8C" } } = {}) => {
  const t = (s, font, weight, o = {}) => Text(String(s), { font, weight, color: ink, lineLimit: 1, ...o }), pill = (label, color, { icon, font = 15, ...o }) => HStack({ spacing: 6, clip: "capsule", ...o }, icon ? Icon(icon, { font: 17, weight: "semibold", color }) : null, t(label, font, "semibold", { color, padding: { trailing: icon ? 4 : 0 } }));
  return { ground, well, ink, gray, accent, muted, t, second: (s, font = 15, o = {}) => t(s, font, "regular", { color: gray, ...o }),
    main: (label, action, args, o = {}) => Button({ action, args }, pill(label, ground, { height: 40, padding: { horizontal: 16 }, background: ink, ...o })),
    quiet: (label, action, args, o = {}) => Button({ action, args }, pill(label, ink, { height: 32, padding: { horizontal: 12 }, border: { color: { color: ink, opacity: 0.2 }, width: 1 }, ...o })),
    round: (icon, label, action, args, o = {}) => Button({ action, args }, Icon(icon, { label, font: 17, color: gray, width: 32, height: 32, ...o })),
    tile: (name, o = {}) => Icon(name, { font: 20, color: accent, width: 36, height: 36, background: well, cornerRadius: 12, ...o }),
    hero: (label, value, font = 34, o = {}) => VStack({ align: "leading", spacing: 2 }, t(label, 15, "regular", { color: gray }), t(value, font, "bold", { contentTransition: "numericText", accentable: true, ...o })),
    pair: (title, line, font = 15, o = {}) => VStack({ align: "leading", spacing: font > 13 ? 6 : 4, maxWidth: "infinity", frameAlign: "leading" }, t(title, font, "semibold", o), line ? t(line, font, "regular", { color: gray, ...o }) : null),
    chip: (value, font = 15, o = {}) => t(value, font, "bold", { color: ground, background: accent, cornerRadius: 10, height: 36, padding: { horizontal: 8 }, ...o }),
    box: (o, ...kids) => VStack({ align: "leading", spacing: 6, padding: 12, background: well, cornerRadius: 16, ...o }, kids),
    root: { containerBackground: { linear: [ground, ground] }, tint: accent, color: ink, lineGap: 3, padding: 4, ...FULL } }; };

const { t, second, root } = system({ ground: FELT, well: WELL, ink: INK, gray: "#FFFFFFB8", accent: GOLD, muted: "#FFFFFF99" });

widget = {
  layout: 2,
  initialState: { rc: 0, dealt: 0, hist: [] },
  actions: {
    card(ctx, a) { const s = ctx.state; if (s.dealt >= CARDS) return; s.rc += a.v; s.dealt += 1; s.hist = [...s.hist.slice(-99), a.v]; },
    undo(ctx) { const s = ctx.state; if (!s.hist.length) return; const v = s.hist[s.hist.length - 1]; s.hist = s.hist.slice(0, -1); s.rc -= v; s.dealt = Math.max(0, s.dealt - 1); },
    shoe(ctx) { const s = ctx.state; s.rc = 0; s.dealt = 0; s.hist = []; },
  },
  render(ctx) {
    const f = ctx.family, s = ctx.state, c = calc(s), W = ctx.width;
    const tcText = (font, o = {}) => t(sign(c.tc, 1), font, "bold", { contentTransition: "numericText", accentable: true, minScale: 0.6, ...o });
    const betLine = "下注 " + c.bet + " 单位";
    // 下注圈：金色圈随下注单位填满（1–12），圈里是真数
    const ring = (d, w, ...middle) => ZStack({ width: d, height: d, label: "真数 " + sign(c.tc, 1) + "，" + betLine },
      Circle({ stroke: TRACK, lineWidth: w, width: d - w, height: d - w }),
      Circle({ trim: [0, c.bet / 12], stroke: GOLD, lineWidth: w, lineCap: "round", rotation: -90, width: d - w, height: d - w, accentable: true }),
      VStack({ spacing: 2, width: d - 2 * w - 12 }, middle));
    const key = (v, label, font, h) => Button({ action: "card", args: { v }, hidden: c.full }, Text(label, { font, weight: "semibold", color: INK, lineLimit: 1, maxWidth: "infinity", height: h, background: WELL, clip: "capsule" }));
    const keys = (font, h, long, margin) => HStack({ spacing: 8, maxWidth: "infinity", margin },
      key(1, long ? "2–6 +1" : "2–6", font, h), key(0, long ? "7–9 0" : "7–9", font, h), key(-1, long ? "10–A " + MINUS + "1" : "10–A", font, h));
    const icon = (name, label, action, hidden = false) => Button({ action, hidden }, Icon(name, { label, font: 17, weight: "semibold", color: INK, width: 32, height: 32, border: { color: EDGE, width: 1 }, clip: "circle" }));
    const undo = icon("arrow-bend-up-left", "撤销", "undo", !s.hist.length), shoe = icon("shuffle", "新牌靴", "shoe");
    const coin = d => ZStack({ width: d, height: d }, Circle({ fill: GOLD }), Circle({ stroke: DARK, lineWidth: d * 0.12, dash: [d * 0.2, d * 0.2], width: d * 0.72, height: d * 0.72 }));
    const card = { ...root, spacing: 0, align: "leading" };

    if (f === "small") {
      // 小号只看：真数 + 下注筹码；计数键在中号及以上
      return VStack(card,
        HStack({ spacing: 0, align: "top" },
          VStack({ align: "leading", spacing: 2, maxWidth: "infinity", frameAlign: "leading" }, second("21点 真数", 15), tcText(34)),
          HStack({ margin: { top: -4, trailing: -4 } }, shoe)),
        Spacer({ minLength: 8 }),
        HStack({ spacing: 8, align: "center" },
          ZStack({ width: 36, height: 36, label: betLine }, coin(36), Text(String(c.bet), { font: 13, weight: "bold", color: DARK })),
          VStack({ align: "leading", spacing: 4, maxWidth: "infinity", frameAlign: "leading" }, t(betLine, 13, "semibold"), second("剩 " + c.decks + " 副", 13))));
    }

    if (f === "medium") {
      const d = 114;
      return HStack({ ...card, spacing: 16, align: "center" },
        ring(d, 6, second("真数", 15), tcText(34)),
        VStack({ spacing: 0, ...FULL },
          HStack({ spacing: 8, align: "top" },
            VStack({ align: "leading", spacing: 6, maxWidth: "infinity", frameAlign: "leading" }, t(betLine, 15, "semibold"), second("流水 " + sign(s.rc), 15), second("剩 " + c.decks + " 副", 15)),
            HStack({ spacing: 8, margin: { top: -4, trailing: -4 } }, undo, shoe)),
          Spacer({ minLength: 8 }), keys(15, 40, false, { trailing: -4, bottom: -4 })));
    }

    // large, extraLarge, extraWide
    const wide = f === "extraWide", d = wide ? 170 : 130;
    const top = HStack({ spacing: 16, align: "center", maxWidth: "infinity" },
      ring(d, 8, second("真数", 15), tcText(wide ? 48 : 34)),
      VStack({ align: "leading", spacing: 6, maxWidth: "infinity", frameAlign: "leading" },
        t(betLine, 17, "semibold"), second("流水 " + sign(s.rc), 15), second(c.ins ? "保险：可买" : "保险：不买", 15)),
      VStack({ spacing: 8, margin: { trailing: -4 }, frameAlign: "top", maxHeight: "infinity" }, undo, shoe, Spacer({ minLength: 0 })));
    const chip = ([label, n], i) => { const on = i === c.tier, cd = 40;
      return VStack({ spacing: 4 },
        ZStack({ width: cd, height: cd, label: label + " 下注 " + n + (on ? "，当前" : "") },
          Circle({ fill: on ? GOLD : WELL, accentable: on }), Circle({ stroke: on ? DARK : EDGE, lineWidth: 3, dash: [5, 5], width: cd - 8, height: cd - 8 }),
          Text(String(n), { font: 15, weight: "bold", color: on ? DARK : INK })),
        (on ? t : second)(label, 13, on ? "semibold" : "regular", { fixedSize: true })); };
    const chips = HStack({ spacing: 0, maxWidth: "infinity" }, RAMP.map((r, i) => [chip(r, i), i < 5 ? Spacer({ minLength: 4 }) : null]));
    const bw = wide ? (W - 40 - 32) / 2 : W - 40;
    const bar = VStack({ spacing: 6, maxWidth: "infinity" },
      HStack(second("已发 " + c.dealt + " / " + CARDS + " 张", 13), Spacer(), second("剩 " + c.decks + " 副", 13)),
      ZStack({ align: "leading", clip: "capsule", height: 10, width: bw, label: "牌靴已发 " + c.dealt + " 张" },
        Rectangle({ fill: TRACK }), Rectangle({ fill: GOLD, width: Math.max(0, c.dealt / CARDS * bw) })));
    const row = (a, b) => HStack({ maxWidth: "infinity", height: 24 }, second(a, 15), Spacer(), t(b, 15, "semibold"));
    const table = VStack({ align: "leading", spacing: 2, maxWidth: "infinity" },
      t("Hi-Lo 点数", 17, "semibold", { padding: { bottom: 6 } }),
      row("2 3 4 5 6", "+1"), row("7 8 9", "0"), row("10 J Q K A", MINUS + "1"),
      row("真数 = 流水 ÷ 剩余副数", ""), row("保险", "真数 ≥ +3"));
    const gap = Spacer({ minLength: 16 });
    const bottomKeys = keys(15, 44, true, { horizontal: -4, bottom: -4 });

    if (wide) return HStack({ ...root, spacing: 32, align: "top" },
      VStack({ spacing: 0, ...FULL, align: "leading" }, top, gap, chips),
      VStack({ spacing: 0, ...FULL, align: "leading" }, bar, gap, table, gap, bottomKeys));
    return VStack(card, top, gap, chips, gap, bar, f === "extraLarge" ? [gap, table] : null, gap, bottomKeys);
  },
  leftOut: { small: ["card", "undo"] },
  extraWide: ctx => widget.render(ctx),
  lockScreen: {
    circular: ctx => { const c = calc(ctx.state); return VStack({ spacing: 0 }, Text("真数", { font: 13, color: "secondary" }), Text(sign(c.tc, 1), { font: 20, weight: "bold", lineLimit: 1, minScale: 0.6 })); },
    rectangular: ctx => { const c = calc(ctx.state); return VStack({ align: "leading", spacing: 0, maxWidth: "infinity", frameAlign: "leading" },
      Text("21点 计数", { font: 15, weight: "semibold", lineLimit: 1 }),
      Text("真数 " + sign(c.tc, 1) + " · 下注 " + c.bet, { font: 15, lineLimit: 1, minScale: 0.6 }),
      Text("流水 " + sign(ctx.state.rc) + " · 剩 " + c.decks + " 副", { font: 15, lineLimit: 1, minScale: 0.6 })); },
    inline: ctx => { const c = calc(ctx.state); return Text("真数 " + sign(c.tc, 1) + " · 下注 " + c.bet + " 单位", { lineLimit: 1 }); },
  },
};
