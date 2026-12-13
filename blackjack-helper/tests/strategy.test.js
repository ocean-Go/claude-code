// 策略/计数引擎测试：从 index.html 中取出 <script id="engine"> 直接运行
// 运行：node blackjack-helper/tests/strategy.test.js
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const m = /<script id="engine">([\s\S]*?)<\/script>/.exec(html);
if (!m) throw new Error('engine script not found');
const ctx = { module: { exports: {} } };
vm.createContext(ctx);
vm.runInContext(m[1], ctx);
const BJ = ctx.module.exports;

let pass = 0, fail = 0;
function check(name, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) pass++; else { fail++; console.log('FAIL  ' + name + '\n      got  ' + JSON.stringify(got) + '\n      want ' + JSON.stringify(want)); }
}

// 牌面写法：'A','2'..'10','J','Q','K'；庄家 A 写 'A'
const v = f => BJ.cardValue(f);
const up = f => (f === 'A' ? 11 : +f);
// play(手牌, 庄家, 真数, 期望动作, 期望偏离阈值(null=非偏离), opts)
function play(cards, dealer, tc, want, wantDev, opts) {
  const r = BJ.decide(cards.map(v), up(dealer), tc, opts);
  const name = `${cards.join(',')} vs ${dealer} @TC${tc >= 0 ? '+' : ''}${tc}` + (opts ? ' ' + JSON.stringify(opts) : '');
  check(name, { act: r && r.act, dev: r && r.dev }, { act: want, dev: wantDev === undefined ? null : wantDev });
}
const MAX = { canSplit: false, splitHand: true }; // 已开满3手：不能再分

// ================= 硬牌 =================
play(['5', '3'], '6', 0, 'H');                  // 8 永远要
play(['2', '3', '3'], '5', 0, 'H');             // 多张 8
play(['5', '4'], '3', 0, 'D');                  // 9 对 3–6 加倍
play(['5', '4'], '6', 0, 'D');
play(['5', '4'], '2', 0, 'H');                  // 9 对 2 要（基本）
play(['5', '4'], '7', 0, 'H');
play(['2', '3', '4'], '5', 0, 'H');             // 9 三张不能加倍 → 要
play(['6', '4'], '2', 0, 'D');                  // 10 对 2–9 加倍
play(['6', '4'], '9', 0, 'D');
play(['6', '4'], '10', 0, 'H');
play(['6', '4'], 'A', 0, 'H');
play(['6', '5'], '2', 0, 'D');                  // 11 对 2–10 加倍
play(['6', '5'], '10', 0, 'D');
play(['6', '5'], 'A', 0, 'H');                  // 11 对 A 要
play(['3', '3', '5'], '6', 0, 'H');             // 三张 11 不能加倍 → 要
play(['10', '2'], '4', 0, 'S');                 // 12 对 4–6 停
play(['10', '2'], '6', 0, 'S');
play(['10', '2'], '7', 0, 'H');
play(['10', '2'], 'A', 0, 'H');
play(['10', '3'], '2', 0, 'S');                 // 13–16 对 2–6 停
play(['10', '6'], '6', 0, 'S');
play(['9', '5'], '7', 0, 'H');                  // 14 对 7 要
play(['10', '6'], '8', 0, 'H');
play(['10', '6'], 'A', 0, 'H');
play(['10', '7'], 'A', 0, 'S');                 // ≥17 停
play(['10', '8'], '10', 0, 'S');
play(['5', '5', '10'], '9', 0, 'S');            // 20
play(['5', '6', 'K'], 'A', 0, 'S');             // 三张 21 停
play(['10', '6', '6'], '5', 0, 'BUST');         // 爆牌
play(['A', 'K'], 'A', 0, 'BJ');                 // Blackjack
play(['A', 'K'], '9', 0, 'S', null, { splitHand: true }); // 分牌后的 21 不算 BJ

// ================= 软牌 =================
play(['A', '2'], '5', 0, 'D');                  // A2/A3 对 5–6 加倍
play(['A', '2'], '6', 0, 'D');
play(['A', '2'], '4', 0, 'H');
play(['A', '3'], '6', 0, 'D');
play(['A', '3'], '7', 0, 'H');
play(['A', '4'], '4', 0, 'D');                  // A4/A5 对 4–6 加倍
play(['A', '4'], '3', 0, 'H');
play(['A', '5'], '6', 0, 'D');
play(['A', '5'], '7', 0, 'H');
play(['A', '6'], '3', 0, 'D');                  // A6 对 3–6 加倍
play(['A', '6'], '6', 0, 'D');
play(['A', '6'], '2', 0, 'H');
play(['A', '6'], '7', 0, 'H');
play(['A', '7'], '3', 0, 'D');                  // A7 对 3–6 加倍
play(['A', '7'], '6', 0, 'D');
play(['A', '7'], '2', 0, 'S');                  // 对 2/7/8 停
play(['A', '7'], '7', 0, 'S');
play(['A', '7'], '8', 0, 'S');
play(['A', '7'], '9', 0, 'H');                  // 对 9/10/A 要
play(['A', '7'], '10', 0, 'H');
play(['A', '7'], 'A', 0, 'H');
play(['A', '3', '4'], '4', 0, 'S');             // 软18 三张：不能加倍 → 停
play(['A', '2', '3'], '5', 0, 'H');             // 软16 三张：不能加倍 → 要
play(['A', '8'], '6', 0, 'S');                  // A8/A9 停
play(['A', '9'], '6', 0, 'S');
play(['A', '8'], '10', 0, 'S');
play(['A', '6', '10'], '10', 0, 'S');           // A+6+10 = 硬17 → 停（A 只能算1）
play(['A', '5', '10'], '9', 0, 'H');            // A+5+10 = 硬16 对 9 → 要
play(['A', 'A'], '6', 0, 'H', null, MAX);       // AA 不能再分 → 软12 要

// ================= 对子 =================
play(['A', 'A'], 'A', 0, 'P');                  // AA 永远分
play(['A', 'A'], '10', -5, 'P');
play(['8', '8'], '10', 0, 'P');                 // 88 永远分
play(['8', '8'], 'A', 0, 'P');
play(['10', 'K'], '6', 0, 'S');                 // 10 点对子不分
play(['Q', 'Q'], 'A', 0, 'S');
play(['9', '9'], '2', 0, 'P');                  // 99 对 2–6、8、9 分
play(['9', '9'], '6', 0, 'P');
play(['9', '9'], '8', 0, 'P');
play(['9', '9'], '9', 0, 'P');
play(['9', '9'], '7', 0, 'S');                  // 对 7/10/A 停
play(['9', '9'], '10', 0, 'S');
play(['9', '9'], 'A', 0, 'S');
play(['7', '7'], '2', 0, 'P');                  // 77/22/33 对 2–7 分
play(['7', '7'], '7', 0, 'P');
play(['7', '7'], '8', 0, 'H');
play(['2', '2'], '2', 0, 'P');
play(['2', '2'], '8', 0, 'H');
play(['3', '3'], '7', 0, 'P');
play(['3', '3'], 'A', 0, 'H');
play(['6', '6'], '2', 0, 'P');                  // 66 对 2–6 分
play(['6', '6'], '6', 0, 'P');
play(['6', '6'], '7', 0, 'H');
play(['5', '5'], '9', 0, 'D');                  // 55 当 10 打
play(['5', '5'], '10', 0, 'H');
play(['4', '4'], '5', 0, 'P');                  // 44 对 5–6 分，否则要
play(['4', '4'], '6', 0, 'P');
play(['4', '4'], '4', 0, 'H');
play(['4', '4'], '7', 0, 'H');
play(['8', '8'], '10', -1, 'H', null, MAX);     // 开满3手：88 按硬16 打
play(['9', '9'], '6', 0, 'S', null, MAX);       // 开满3手：99 按硬18 打
play(['6', '6'], '4', -1, 'P');                 // 66 对 4：分牌优先，不走 12 对 4 偏离

// ================= 偏离：每条阈值两侧 =================
// 保险
check('保险 A @+3 买', BJ.insurance(11, 3), { take: true, dev: '≥ +3' });
check('保险 A @+2.9 不买', BJ.insurance(11, 2.9), { take: false, dev: null });
check('保险 非A 不显示', BJ.insurance(10, 6), null);
// 16 对 10：≥0 停
play(['10', '6'], '10', 0, 'S', '≥ 0');
play(['10', '6'], '10', -0.1, 'H');
play(['4', '5', '7'], '10', 0.5, 'S', '≥ 0');   // 多张 16 也适用
// 15 对 10：≥+4 停
play(['10', '5'], '10', 4, 'S', '≥ +4');
play(['10', '5'], '10', 3.9, 'H');
// 16 对 9：≥+5 停
play(['10', '6'], '9', 5, 'S', '≥ +5');
play(['10', '6'], '9', 4.9, 'H');
// 12 对 2：≥+3 停
play(['10', '2'], '2', 3, 'S', '≥ +3');
play(['10', '2'], '2', 2.9, 'H');
// 12 对 3：≥+2 停
play(['10', '2'], '3', 2, 'S', '≥ +2');
play(['10', '2'], '3', 1.9, 'H');
// 12 对 4：<0 要
play(['10', '2'], '4', -0.1, 'H', '< 0');
play(['10', '2'], '4', 0, 'S');
// 12 对 5：≤−2 要
play(['10', '2'], '5', -2, 'H', '≤ −2');
play(['10', '2'], '5', -1.9, 'S');
// 12 对 6：≤−1 要
play(['10', '2'], '6', -1, 'H', '≤ −1');
play(['10', '2'], '6', -0.9, 'S');
// 13 对 2：≤−1 要
play(['10', '3'], '2', -1, 'H', '≤ −1');
play(['10', '3'], '2', -0.9, 'S');
// 13 对 3：≤−2 要
play(['10', '3'], '3', -2, 'H', '≤ −2');
play(['10', '3'], '3', -1.9, 'S');
// 11 对 A：≥+1 加倍
play(['6', '5'], 'A', 1, 'D', '≥ +1');
play(['6', '5'], 'A', 0.9, 'H');
play(['3', '3', '5'], 'A', 5, 'H');             // 三张不能加倍 → 要，且不算偏离
// 10 对 10：≥+4 加倍
play(['6', '4'], '10', 4, 'D', '≥ +4');
play(['6', '4'], '10', 3.9, 'H');
// 10 对 A：≥+4 加倍
play(['6', '4'], 'A', 4, 'D', '≥ +4');
play(['6', '4'], 'A', 3.9, 'H');
// 9 对 2：≥+1 加倍
play(['5', '4'], '2', 1, 'D', '≥ +1');
play(['5', '4'], '2', 0.9, 'H');
// 9 对 7：≥+3 加倍
play(['5', '4'], '7', 3, 'D', '≥ +3');
play(['5', '4'], '7', 2.9, 'H');
// 10 点对子：对 5 ≥+5 分，对 6 ≥+4 分
play(['10', 'J'], '5', 5, 'P', '≥ +5');
play(['10', 'J'], '5', 4.9, 'S');
play(['K', 'K'], '6', 4, 'P', '≥ +4');
play(['K', 'K'], '6', 3.9, 'S');
play(['K', 'K'], '6', 6, 'S', null, MAX);       // 开满3手不能分
play(['10', '10'], '4', 9, 'S');                // 对 4 不分

// ================= 计数 / 下注 =================
check('hilo 2', BJ.hilo(2), 1); check('hilo 6', BJ.hilo(6), 1);
check('hilo 7', BJ.hilo(7), 0); check('hilo 9', BJ.hilo(9), 0);
check('hilo 10', BJ.hilo(10), -1); check('hilo A', BJ.hilo(1), -1);
check('剩余副数 0 张', BJ.decksLeft(0), 6);
check('剩余副数 52 张', BJ.decksLeft(52), 5);
check('剩余副数 100 张', BJ.decksLeft(100), 4.1);  // 212/52=4.077
check('剩余副数 最小0.5', BJ.decksLeft(300), 0.5);
check('剩余副数 超发', BJ.decksLeft(400), 0.5);
check('真数 rc6/52张', BJ.trueCount(6, 52), 1.2);
check('真数 rc-5/0张', BJ.trueCount(-5, 0), -0.8);
check('真数 rc0 无-0', Object.is(BJ.trueCount(0, 10), 0), true);
check('真数 rc10/290张', BJ.trueCount(10, 290), 20);
const U = 5e7;
const bet = tc => { const b = BJ.betAdvice(tc, U); return [b.hands, b.amount, b.leave]; };
check('下注 -1', bet(-1), ['1', '50M', true]);
check('下注 -0.9', bet(-0.9), ['1', '50M', false]);
check('下注 +1.9', bet(1.9), ['1', '50M', false]);
check('下注 +2', bet(2), ['2', '75M', false]);
check('下注 +3', bet(3), ['2–3', '150M', false]);
check('下注 +4', bet(4.5), ['3', '200M', false]);
check('下注 +5', bet(5), ['3', '300M–400M', false]);
check('下注 +9', bet(9), ['3', '300M–400M', false]);
check('金额 5000万', BJ.fmtMoney(5e7), '50M');
check('金额 15亿', BJ.fmtMoney(1.5e9), '1.5B');
check('金额 20亿', BJ.fmtMoney(2e9), '2B');
check('解析 50M', BJ.parseMoney('50m'), 5e7);
check('解析 5000万', BJ.parseMoney('5000万'), 5e7);
check('解析 1.5B', BJ.parseMoney('1.5B'), 1.5e9);
check('解析 1亿', BJ.parseMoney('1亿'), 1e8);
check('解析 纯数字', BJ.parseMoney('100,000,000'), 1e8);
check('解析 非法', Number.isNaN(BJ.parseMoney('abc')), true);

// ================= 单手上限 =================
const capped = (tc, unit, cap) => { const b = BJ.betAdvice(tc, unit, cap); return [b.amount, b.capped, b.totalMax]; };
check('上限 未触及', capped(5, 5e7, 1e9), ['300M–400M', false, 1.2e9]);
check('上限 部分封顶', capped(5, 1.5e8, 1e9), ['900M–1B', true, 3e9]);
check('上限 全部封顶', capped(5, 2e8, 1e9), ['1B', true, 3e9]);
check('上限 刚好等于', capped(4, 2.5e8, 1e9), ['1B', false, 3e9]);
check('上限 省略=不封顶', capped(5, 2e8), ['1.2B–1.6B', false, 4.8e9]);

// ================= 整靴检测 =================
const shoe = (l, m, h) => { const r = BJ.shoeCheck(l, m, h); return [r.over, r.z, r.suspect]; };
check('整靴 刚好上限', shoe(120, 72, 120), [[], null, false]);
check('整靴 小牌超', shoe(121, 0, 0)[0], ['小牌']);
check('整靴 中牌/大牌超', shoe(0, 73, 121)[0], ['中牌', '大牌']);
check('整靴 未过半不算z', shoe(50, 30, 50), [[], null, false]);
check('整靴 过半均衡', shoe(60, 36, 60), [[], 0, false]);
// n=260 时有限牌靴 SD≈5.78：RC +18 → z 3.1（可疑），RC +17 → z 2.9（正常）
check('整靴 z=3.1 可疑', shoe(109, 60, 91), [[], 3.1, true]);
check('整靴 z=2.9 正常', shoe(108, 61, 91), [[], 2.9, false]);
check('整靴 负向可疑', shoe(91, 60, 109), [[], -3.1, true]);

// ================= 版本号 / 更新日志一致性 =================
const mm = /<script id="meta">([\s\S]*?)<\/script>/.exec(html);
const mctx = { module: { exports: {} } };
vm.createContext(mctx);
vm.runInContext(mm[1], mctx);
const META = mctx.module.exports;
const md = fs.readFileSync(path.join(__dirname, '..', 'CHANGELOG.md'), 'utf8');
const mdVersions = [...md.matchAll(/^## \[(\d+\.\d+\.\d+)\] - (\d{4}-\d{2}-\d{2})$/gm)].map(x => x[1] + ' ' + x[2]);
check('版本号格式', /^\d+\.\d+\.\d+$/.test(META.APP_VERSION), true);
check('APP_VERSION = 最新日志版本', META.APP_VERSION, META.CHANGELOG[0].v);
check('页面日志 = CHANGELOG.md', META.CHANGELOG.map(r => r.v + ' ' + r.date), mdVersions);
check('每个版本都有内容', META.CHANGELOG.every(r => r.items.length > 0), true);
const semverDesc = META.CHANGELOG.every((r, i, a) => i === 0 ||
  a[i - 1].v.split('.').map(Number).reduce((c, x, k) => c || x - r.v.split('.').map(Number)[k], 0) > 0);
check('版本号从新到旧递减', semverDesc, true);
const readme = fs.readFileSync(path.join(__dirname, '..', 'README.md'), 'utf8');
check('README 版本号', readme.includes('v' + META.APP_VERSION), true);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
