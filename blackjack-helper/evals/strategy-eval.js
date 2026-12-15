// 策略评测：拿 App 的打法建议和独立的期望值计算器（oracle.js）逐格比较
// 运行：node blackjack-helper/evals/strategy-eval.js   （结果写到 evals/REPORT.md，不合格时退出码 1）
//
// 评三件事：
//   1. 基本策略：真数 0 时，每个「手牌 × 庄家明牌」格子，App 的打法和最优打法是否一致
//   2. 偏离打法：App 每条偏离的真数阈值，和计算器算出的「从这个真数起改打更好」是否接近
//   3. 总体：按实际真数出现的频率加权，App 打法比「按点数的最优打法」平均每手少赚多少
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const O = require('./oracle.js');

// ---------- 取出 App 的策略引擎 ----------
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const m = /<script id="engine">([\s\S]*?)<\/script>/.exec(html);
const ctx = { module: { exports: {} } };
vm.createContext(ctx);
vm.runInContext(m[1], ctx);
const BJ = ctx.module.exports;
const metaSrc = /<script id="meta">([\s\S]*?)<\/script>/.exec(html);
const meta = {}; vm.createContext(meta); vm.runInContext(metaSrc[1], meta);

// ---------- 设置 ----------
const D = 3;               // 评测时假设剩余 3 副牌（牌靴中段）
const CLOSE = 0.001;       // 两种打法期望差 < 0.1% 视为「差不多」，不算错
const BASIC_FAIL = 0.002;  // 真数 0 时 App 打法比最优少 ≥ 0.2% 判为不合格
const IDX_WARN = 1, IDX_FAIL = 2;   // 偏离阈值偏差：> 1 提示，> 2 不合格
// 开局真数频率（6 副牌、切在 3/4 的整靴模拟，1 亿局）；代表真数取档中间
const TC_FREQ = [[-6.5, 2.49, '≤ −6'], [-4.5, 2.22, '−5'], [-3.5, 3.71, '−4'], [-2.5, 6.71, '−3'], [-1.5, 12.09, '−2'],
  [-0.5, 19.56, '−1'], [0.5, 25.86, '0'], [1.5, 12.18, '+1'], [2.5, 6.68, '+2'], [3.5, 3.79, '+3'], [4.5, 2.00, '+4'],
  [5.5, 1.30, '+5'], [6.5, 0.66, '+6'], [7.5, 0.36, '+7'], [8.5, 0.39, '≥ +8']];
// 注意：App 真数按向下取整分档，频率表的档 [k, k+1) 用 k+0.5 代表

const UPS = [2, 3, 4, 5, 6, 7, 8, 9, 10, 1];      // 1 = A
const upName = u => (u === 1 ? 'A' : String(u));
const appUp = u => (u === 1 ? 11 : u);
const ACT = { H: '要', S: '停', D: '加倍', P: '分' };

// App 的动作；加倍不可时 App 会给退路（H 或 S），这里只评两张牌的格子
function appAct(cards, up, tc, noDev) {
  const r = BJ.decide(cards, appUp(up), tc, { noDev: noDev });
  return r.act;
}

// 格子：两张牌的组合按「硬 N / 软 N / 对子」归类
function cells() {
  const out = [];
  for (let a = 1; a <= 10; a++) for (let b = a; b <= 10; b++) {
    if (a === 1 && b === 10) continue;                        // BJ 不用决策
    let name, key;
    if (a === b) { name = (a === 1 ? 'A' : a) + ',' + (a === 1 ? 'A' : b); key = 'P' + a; }
    else if (a === 1) { name = '软 ' + (11 + b); key = 'S' + (11 + b); }
    else { name = '硬 ' + (a + b); key = 'H' + (a + b); }
    out.push({ a, b, key, name });
  }
  return out;
}
const CELLS = cells();
const ORDER = k => ({ H: 0, S: 1, P: 2 }[k[0]] * 100 + +k.slice(1));

// 一个真数下所有格子的期望值：groups[key][up] = {w, ev: {S,H,D,P}, app, appBasic, comps}
function evalAt(tc) {
  const counts = O.shoeCounts(tc, D);
  const q0 = O.probs(counts, []);
  const groups = {};
  for (const up of UPS) for (const c of CELLS) {
    const q = O.probs(counts, [c.a, c.b, up]);
    const ev = O.evaluator(q, up)([c.a, c.b], { canDouble: true, canSplit: true });
    const w = q0[up] * q0[c.a] * q0[c.b] * (c.a === c.b ? 1 : 2);
    const g = (groups[c.key] = groups[c.key] || { name: c.name, ups: {} });
    const u = (g.ups[up] = g.ups[up] || { w: 0, ev: {}, app: new Set(), appBasic: new Set(), loss: 0, lossBasic: 0 });
    u.w += w;
    for (const k in ev) u.ev[k] = (u.ev[k] || 0) + w * ev[k];
    const act = appAct([c.a, c.b], up, tc, false), actB = appAct([c.a, c.b], up, tc, true);
    u.app.add(act); u.appBasic.add(actB);
    u.items = u.items || []; u.items.push({ w, ev, act, actB });
  }
  // 归一化成格子平均期望；算 App 相对「按点数最优」的损失
  for (const k in groups) for (const up in groups[k].ups) {
    const u = groups[k].ups[up];
    for (const a in u.ev) u.ev[a] /= u.w;
    u.best = Object.keys(u.ev).reduce((x, y) => (u.ev[y] > u.ev[x] ? y : x));
    for (const it of u.items) {
      u.loss += it.w * (u.ev[u.best] - u.ev[it.act]) ;
      u.lossBasic += it.w * (u.ev[u.best] - u.ev[it.actB]);
    }
    u.loss /= u.w; u.lossBasic /= u.w;
  }
  return groups;
}

const lines = [];
const out = s => lines.push(s);
let failures = 0, warnings = 0;
const pct = (x, d = 2) => (x * 100 >= 0 ? '+' : '') + (x * 100).toFixed(d) + '%';

out('# 策略评测报告');
out('');
out(`App 版本 v${meta.APP_VERSION} · 运行 \`node blackjack-helper/evals/strategy-eval.js\` 生成`);
out('');
out('标准答案来自 `evals/oracle.js`：按 App 的规则（6 副牌、软 17 停、偷看、可分后加倍、只能分一次、分 A 一张、不能投降）精确计算每种打法的期望值，与 App 引擎完全独立。评测假设剩余 3 副牌。');
out('');

// ---------- 0. 计算器自检 ----------
const r0 = O.roundEV(O.shoeCounts(0, 6));
const selfOK = r0 > -0.0055 && r0 < -0.0030;
if (!selfOK) failures++;
out('## 0. 计算器自检');
out('');
out(`6 副牌开局、全部按最优打法的整局期望：**${pct(r0, 3)}**（同规则公开数值约 −0.40% ~ −0.45%）→ ${selfOK ? '✅ 通过' : '❌ 不合格'}`);
out('');

// ---------- 1. 基本策略（真数 0） ----------
const G0 = evalAt(0);
out('## 1. 基本策略（真数 0，App 选「仅基本策略」）');
out('');
const basicIssues = [];
let basicCells = 0, basicMatch = 0, basicClose = 0;
for (const k of Object.keys(G0).sort((x, y) => ORDER(x) - ORDER(y))) for (const up of UPS) {
  const u = G0[k].ups[up];
  basicCells++;
  const app = [...u.appBasic];
  if (app.length === 1 && app[0] === u.best) { basicMatch++; continue; }
  const gap = u.lossBasic;
  const sev = gap >= BASIC_FAIL ? 'fail' : gap >= CLOSE ? 'warn' : 'close';
  if (sev === 'close') { basicClose++; continue; }
  if (sev === 'fail') failures++; else warnings++;
  basicIssues.push({ cell: G0[k].name + ' 对 ' + upName(up), app: app.map(a => ACT[a]).join('/'), best: ACT[u.best], gap, sev,
    evs: Object.entries(u.ev).map(([a, v]) => ACT[a] + ' ' + pct(v)).join('，') });
}
out(`共 ${basicCells} 格：完全一致 ${basicMatch} 格，差距 < 0.1% 的「差不多」格 ${basicClose} 格，其余 ${basicIssues.length} 格。`);
out('');
if (basicIssues.length) {
  out('| 格子 | App | 最优 | App 少赚 | 各打法期望 | 结论 |');
  out('|---|---|---|---|---|---|');
  for (const i of basicIssues) out(`| ${i.cell} | ${i.app} | ${i.best} | ${pct(i.gap)} | ${i.evs} | ${i.sev === 'fail' ? '❌ 不合格' : '⚠️ 提示'} |`);
  out('');
}

// ---------- 2. 偏离阈值 ----------
// 从 App 里扫出每条偏离：同一格子在真数 -10..+10 上，什么时候 act 和 basic 不同
out('## 2. 偏离打法的真数阈值');
out('');
const probe = [];
for (const c of CELLS) for (const up of UPS) {
  const seen = new Map();
  for (let t = -10; t <= 10; t = Math.round((t + 0.1) * 10) / 10) {
    const r = BJ.decide([c.a, c.b], appUp(up), t, {});
    if (r.dev) { const key = r.basic + '>' + r.act; if (!seen.has(key)) seen.set(key, { dev: r.dev, from: r.basic, to: r.act }); }
  }
  for (const s of seen.values()) probe.push(Object.assign({ c, up }, s));
}
// 同一格子（按点数）只保留一个组合做代表，但期望按该格全部组合加权
const devs = [];
const seenCell = new Set();
for (const p of probe) {
  const key = p.c.key + '|' + p.up + '|' + p.from + p.to;
  if (seenCell.has(key)) continue;
  seenCell.add(key);
  const ge = /≥/.test(p.dev), idx = parseFloat(p.dev.replace(/[^\d.\-−+]/g, '').replace('−', '-'));
  const members = CELLS.filter(x => x.key === p.c.key);
  // 计算器：改打法相对原打法的期望差 Δ(tc)，在真数 -8..+12 上找过零点
  const delta = tc => {
    const counts = O.shoeCounts(tc, D);
    const q0 = O.probs(counts, []);
    let s = 0, w = 0;
    for (const x of members) {
      const q = O.probs(counts, [x.a, x.b, p.up]);
      const ev = O.evaluator(q, p.up)([x.a, x.b], { canDouble: true, canSplit: true });
      const wx = q0[x.a] * q0[x.b] * (x.a === x.b ? 1 : 2);
      s += wx * (ev[p.to] - ev[p.from]); w += wx;
    }
    return s / w;
  };
  let cross = null;
  let prev = delta(-8);
  for (let t = -8; t < 12; t = Math.round((t + 0.1) * 10) / 10) {
    const nt = Math.round((t + 0.1) * 10) / 10, cur = delta(nt);
    if ((prev <= 0 && cur > 0) || (prev >= 0 && cur < 0)) { cross = t + 0.1 * prev / (prev - cur); break; }
    prev = cur;
  }
  devs.push({ cell: p.c.name + ' 对 ' + upName(p.up), from: p.from, to: p.to, dev: p.dev, ge, idx, cross });
}
// 保险
{
  let idx = null;
  for (let t = -10; t <= 10; t = Math.round((t + 0.1) * 10) / 10) if (BJ.insurance(11, t).take) { idx = t; break; }
  // 保险划算：底牌是 10 的概率 ≥ 1/3（去掉明牌 A）
  let cross = null;
  for (let t = -8; t < 12; t = Math.round((t + 0.01) * 100) / 100) {
    const q = O.probs(O.shoeCounts(t, D), [1]);
    if (q[10] >= 1 / 3) { cross = t; break; }
  }
  devs.push({ cell: '保险（庄家明牌 A）', from: '不买', to: '买', dev: '≥ +' + idx, ge: true, idx, cross, ins: true });
}
out('App 的阈值写法是「真数 ≥ N 改打」（或「≤ N」）。计算器给出改打法开始更划算的真数 x。公开的 Hi-Lo 指数是按整靴模拟取整的，和这种按组成算的 x 差 1 左右属正常。');
out('');
out(`判定：|App 阈值 − x| ≤ ${IDX_WARN} ✅，≤ ${IDX_FAIL} ⚠️，更大 ❌。`);
out('');
out('| 格子 | 改打 | App 阈值 | 计算器 x | 偏差 | 结论 |');
out('|---|---|---|---|---|---|');
for (const d of devs) {
  const from = d.ins ? d.from : ACT[d.from], to = d.ins ? d.to : ACT[d.to];
  let verdict, diff = null;
  if (d.cross === null) { verdict = '❌ 计算器在 −8 ~ +12 内找不到转折点'; failures++; }
  else {
    diff = d.idx - d.cross;
    const a = Math.abs(diff);
    if (a <= IDX_WARN) verdict = '✅';
    else if (a <= IDX_FAIL) { verdict = '⚠️'; warnings++; }
    else { verdict = '❌'; failures++; }
  }
  out(`| ${d.cell} | ${from} → ${to} | ${d.dev} | ${d.cross === null ? '—' : (d.cross >= 0 ? '+' : '') + d.cross.toFixed(1)} | ${diff === null ? '—' : (diff >= 0 ? '+' : '') + diff.toFixed(1)} | ${verdict} |`);
}
out('');

// ---------- 3. 总体：按真数频率加权 ----------
out('## 3. 总体（按真数出现频率加权）');
out('');
let lossDev = 0, lossBasic = 0, wsum = 0;
const perTc = [];
const missed = new Map();
for (const [tc, f, lab] of TC_FREQ) {
  const G = evalAt(tc);
  let ld = 0, lb = 0, w = 0;
  for (const k in G) for (const up in G[k].ups) {
    const u = G[k].ups[up];
    ld += u.w * u.loss; lb += u.w * u.lossBasic; w += u.w;
    // 记下 App（含偏离）仍不是最优、而且差得较多的格子
    if (u.loss >= CLOSE && Math.abs(tc) <= 6) {
      const key = G[k].name + ' 对 ' + upName(+up);
      const e = missed.get(key) || { key, app: [...u.app].map(a => ACT[a]).join('/'), best: ACT[u.best], tcs: [], gain: 0 };
      e.tcs.push(lab); e.gain += f / 100 * u.w * u.loss; missed.set(key, e);
    }
  }
  ld /= w; lb /= w;
  perTc.push([lab, f, lb, ld]);
  lossDev += f * ld; lossBasic += f * lb; wsum += f;
}
lossDev /= wsum; lossBasic /= wsum;
const captured = lossBasic > 0 ? 1 - lossDev / lossBasic : 1;
out('「按点数的最优」= 每个真数下、每格都选期望最高的打法（不看具体是哪几张牌组成）。下表是 App 比它平均每手少赚多少（占初始注）。');
out('');
out('| 真数档 | 出现频率 | 仅基本策略 少赚 | 基本 + 偏离 少赚 |');
out('|---|---|---|---|');
for (const [lab, f, lb, ld] of perTc) {
  out(`| ${lab} | ${f.toFixed(1)}% | ${(lb * 100).toFixed(3)}% | ${(ld * 100).toFixed(3)}% |`);
}
out('');
out(`- 加权平均：仅基本策略每手少赚 **${(lossBasic * 100).toFixed(3)}%**，基本 + 偏离少赚 **${(lossDev * 100).toFixed(3)}%**`);
out(`- 偏离打法拿回了按点数打法可多赚部分的 **${(captured * 100).toFixed(0)}%**`);
out('');
const missList = [...missed.values()].sort((a, b) => b.gain - a.gain).slice(0, 10);
if (missList.length) {
  out('真数在 −6 ~ +6 之间，App 仍比最优差 ≥ 0.1% 的格子（按对总期望的影响排序，前 10 个）。这些是还能再加的偏离候选，仅供参考，不算不合格：');
  out('');
  out('| 格子 | App | 最优 | 出现在真数 | 对每手期望的影响 |');
  out('|---|---|---|---|---|');
  for (const e of missList) out(`| ${e.key} | ${e.app} | ${e.best} | ${e.tcs.join(' ')} | ${(e.gain * 100).toFixed(4)}% |`);
  out('');
}

// ---------- 结论 ----------
out('## 结论');
out('');
out(failures ? `❌ **不合格 ${failures} 项**，提示 ${warnings} 项` : `✅ **全部合格**，提示 ${warnings} 项`);
out('');

const report = lines.join('\n');
fs.writeFileSync(path.join(__dirname, 'REPORT.md'), report);
console.log(report);
process.exit(failures ? 1 : 0);
