// 期望值计算器（评测用的「标准答案」），和 App 的策略引擎完全独立。
// 规则：6 副牌、庄家软 17 停、明牌 A/10 偷看底牌、BJ 3:2、任意两张可加倍、分牌后可加倍、
//       只能分一次（最多 2 手）、分 A 每手只发一张、不能投降。
// 方法：给定剩余牌的组成，先去掉玩家的两张牌和庄家明牌，之后每张牌按这个比例抽（无限牌近似）。
//       庄家明牌 A 时底牌不是 10，明牌 10 时底牌不是 A（偷看后已知庄家没有 BJ）。
// 牌用 1–10 表示：1 = A，10 = 10/J/Q/K。
'use strict';

// 剩余 D 副牌、Hi-Lo 真数 tc 时每种牌的张数：
// 真数 tc 表示每副剩余牌里大牌（10/A）比小牌（2–6）多 tc 张，平均分到各点数上。
function shoeCounts(tc, D) {
  const c = new Array(11).fill(0);
  for (let r = 1; r <= 10; r++) {
    let base = r === 10 ? 16 : 4, shift = 0;
    if (r >= 2 && r <= 6) shift = -tc / 10;
    else if (r === 1) shift = tc / 10;
    else if (r === 10) shift = 4 * tc / 10;
    c[r] = Math.max(0, D * (base + shift));
  }
  return c;
}

function probs(counts, remove) {
  const c = counts.slice();
  for (const r of remove) c[r] = Math.max(0, c[r] - 1);
  const n = c.reduce((a, b) => a + b, 0);
  return c.map(x => x / n);
}

const best = (hard, ace) => (ace && hard + 10 <= 21 ? hard + 10 : hard);

// 庄家最终点数分布：[17, 18, 19, 20, 21, 爆]，已按偷看规则排除庄家 BJ
function dealerDist(q, up) {
  const memo = new Map();
  function go(hard, ace) {
    const t = best(hard, ace);
    if (t > 21) return [0, 0, 0, 0, 0, 1];
    if (t >= 17) { const r = [0, 0, 0, 0, 0, 0]; r[t - 17] = 1; return r; } // 软 17 也停
    const key = hard * 2 + (ace ? 1 : 0);
    if (memo.has(key)) return memo.get(key);
    const r = [0, 0, 0, 0, 0, 0];
    for (let c = 1; c <= 10; c++) {
      if (!q[c]) continue;
      const sub = go(hard + c, ace || c === 1);
      for (let i = 0; i < 6; i++) r[i] += q[c] * sub[i];
    }
    memo.set(key, r);
    return r;
  }
  // 底牌：排除会构成 BJ 的那张
  const r = [0, 0, 0, 0, 0, 0];
  let w = 0;
  for (let c = 1; c <= 10; c++) {
    if (!q[c]) continue;
    if ((up === 1 && c === 10) || (up === 10 && c === 1)) continue;
    w += q[c];
    const sub = go(up + c, up === 1 || c === 1);
    for (let i = 0; i < 6; i++) r[i] += q[c] * sub[i];
  }
  return r.map(x => x / w);
}

// 一个局面下各动作的期望值（以 1 单位初始注计）
// 返回函数 ev(cards, {canDouble, canSplit}) → {S, H, D?, P?}
function evaluator(q, up) {
  const dd = dealerDist(q, up);
  const standT = new Array(32).fill(0);
  for (let T = 4; T <= 31; T++) {
    if (T > 21) { standT[T] = -1; continue; }
    let e = dd[5];
    for (let i = 0; i < 5; i++) { const d = 17 + i; e += d < T ? dd[i] : d > T ? -dd[i] : 0; }
    standT[T] = e;
  }
  const stand = (hard, ace) => standT[Math.min(31, best(hard, ace))];
  const hitMemo = new Map();
  function hit(hard, ace) { // 要一张后按最优继续（只能要牌/停牌）
    const key = hard * 2 + (ace ? 1 : 0);
    if (hitMemo.has(key)) return hitMemo.get(key);
    let e = 0;
    for (let c = 1; c <= 10; c++) {
      if (!q[c]) continue;
      const h = hard + c, a = ace || c === 1;
      e += q[c] * (best(h, a) > 21 ? -1 : Math.max(stand(h, a), hit(h, a)));
    }
    hitMemo.set(key, e);
    return e;
  }
  function dbl(hard, ace) {
    let e = 0;
    for (let c = 1; c <= 10; c++) if (q[c]) e += q[c] * stand(hard + c, ace || c === 1);
    return 2 * e;
  }
  // 分牌后的一手：先补一张，之后可加倍（DAS），不能再分；分 A 只发一张
  function splitHand(p) {
    let e = 0;
    for (let c = 1; c <= 10; c++) {
      if (!q[c]) continue;
      const h = p + c, a = p === 1 || c === 1;
      e += q[c] * (p === 1 ? stand(h, a) : Math.max(stand(h, a), hit(h, a), dbl(h, a)));
    }
    return e;
  }
  return function ev(cards, opt) {
    opt = opt || {};
    const hard = cards.reduce((a, b) => a + b, 0), ace = cards.includes(1);
    const r = { S: stand(hard, ace), H: best(hard, ace) >= 21 ? -Infinity : hit(hard, ace) };
    if (opt.canDouble) r.D = dbl(hard, ace);
    if (opt.canSplit && cards.length === 2 && cards[0] === cards[1]) r.P = 2 * splitHand(cards[0]);
    return r;
  };
}

// 整局期望（开局两张牌 + 庄家明牌全部按最优打法，含 BJ 3:2 和偷看），用来自检计算器
function roundEV(counts) {
  const q0 = probs(counts, []);
  let total = 0;
  for (let up = 1; up <= 10; up++) {
    for (let a = 1; a <= 10; a++) for (let b = a; b <= 10; b++) {
      const q = probs(counts, [a, b, up]);
      const w = q0[up] * q0[a] * q0[b] * (a === b ? 1 : 2);
      const pDealerBJ = up === 1 ? q[10] : up === 10 ? q[1] : 0;
      const playerBJ = (a === 1 && b === 10);
      let e;
      if (playerBJ) e = (1 - pDealerBJ) * 1.5;
      else {
        const r = evaluator(q, up)([a, b], { canDouble: true, canSplit: true });
        e = pDealerBJ * -1 + (1 - pDealerBJ) * Math.max(...Object.values(r));
      }
      total += w * e;
    }
  }
  return total;
}

module.exports = { shoeCounts, probs, dealerDist, evaluator, roundEV };
