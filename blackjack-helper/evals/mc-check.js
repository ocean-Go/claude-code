// 用真实有限牌靴核对计算器（evals/oracle.js）的偏离转折点，和它的近似方法完全不同：
// 6 副牌随机发掉一部分，按剩余牌的 Hi-Lo 真数分档；对同一局面比较两种打法（同一副牌、同一顺序）。
// 用法：node blackjack-helper/evals/mc-check.js <玩家牌1> <玩家牌2> <庄家明牌> <打法A> <打法B> <剩余张数> <种子>
//   牌：1=A，10=10/J/Q/K；打法：S 停 / H 要 / D 加倍。输出每档真数下 (B − A) 的期望差 ± 标准误。
//   例：node blackjack-helper/evals/mc-check.js 10 6 1 H S 156 1   （16 对 A：停 − 要）
const [p1, p2, up, A, B, N, seed] = process.argv.slice(2).map((x, i) => i >= 3 && i <= 4 ? x : +x);
let s = seed >>> 0; const rnd = () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
const full = []; for (let d = 0; d < 6; d++) for (let r = 1; r <= 13; r++) for (let k = 0; k < 4; k++) full.push(Math.min(r, 10));
const hl = c => (c >= 2 && c <= 6 ? 1 : c === 10 || c === 1 ? -1 : 0);
const best = (h, a) => (a && h + 10 <= 21 ? h + 10 : h);
function dealer(cards, i) { // cards[i] 是底牌
  let h = up, a = up === 1;
  while (true) { const t = best(h, a); if (t >= 17) return t; const c = cards[i++]; h += c; a = a || c === 1; }
}
function play(act, cards) {
  let h = p1 + p2, a = p1 === 1 || p2 === 1, i = 0, m = 1;
  // cards[0] 是庄家底牌（偷看后已知不是 BJ），玩家从 cards[1] 起抽
  i = 1;
  if (act === 'H') { while (true) { const c = cards[i++]; h += c; a = a || c === 1; const t = best(h, a); if (t > 21) return -1; if (t >= 17 || (t >= 13 && !a && up >= 2 && up <= 6)) break; if (a && t >= 19) break; if (a && t === 18 && up >= 2 && up <= 8) break; } }
  else if (act === 'D') { const c = cards[i++]; h += c; a = a || c === 1; m = 2; if (best(h, a) > 21) return -2; }
  const pt = best(h, a);
  // 庄家：底牌 + 之后的牌（接在玩家抽过的牌后面）
  const dc = [cards[0]].concat(cards.slice(i));
  const dt = dealer(dc, 0);
  if (dt > 21 || pt > dt) return m; if (pt < dt) return -m; return 0;
}
const bins = {};
const rem = N;
for (let it = 0; it < 400000; it++) {
  for (let j = full.length - 1; j > 0; j--) { const k = Math.floor(rnd() * (j + 1)); const t = full[j]; full[j] = full[k]; full[k] = t; }
  // 剩余牌 = 前 rem 张；先确保包含 p1 p2 up，拿出来
  const left = full.slice(0, rem), gone = full.slice(rem);
  let rc = 0; for (const c of gone) rc += hl(c);
  const pick = [p1, p2, up]; let ok = true;
  for (const c of pick) { const x = left.indexOf(c); if (x < 0) { ok = false; break; } left.splice(x, 1); }
  if (!ok) continue;
  rc += hl(p1) + hl(p2) + hl(up);                       // 这三张已看到
  const tc = rc / ((left.length) / 52);
  const bin = Math.floor(tc);
  if (bin < -2 || bin > 10) continue;
  const b = bins[bin] || (bins[bin] = [0, 0, 0]);
  for (let t = 0; t < 60; t++) {
    for (let j = left.length - 1; j > 0; j--) { const k = Math.floor(rnd() * (j + 1)); const x = left[j]; left[j] = left[k]; left[k] = x; }
    if ((up === 1 && left[0] === 10) || (up === 10 && left[0] === 1)) continue; // 偷看：庄家没有 BJ
    const d = play(B, left) - play(A, left);
    b[0]++; b[1] += d; b[2] += d * d;
  }
}
for (const k of Object.keys(bins).map(Number).sort((x, y) => x - y)) {
  const [n, s1, s2] = bins[k]; const m = s1 / n, se = Math.sqrt((s2 / n - m * m) / n);
  console.log(`真数 ${k >= 0 ? '+' : ''}${k}  n=${n}  ${B}−${A} = ${(m * 100).toFixed(2)}% ± ${(se * 100).toFixed(2)}`);
}
