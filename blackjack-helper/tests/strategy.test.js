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

// ================= 软 17 停的补充偏离（I18 之外 8 条） =================
play(['5', '3'], '6', 1.5, 'D', '≥ +1.5');  play(['5', '3'], '6', 1.4, 'H');
play(['A', '6'], '2', 1, 'D', '≥ +1');  play(['A', '6'], '2', 0.9, 'H');
play(['A', '8'], '4', 3, 'D', '≥ +3');  play(['A', '8'], '4', 2.9, 'S');
play(['A', '8'], '5', 1, 'D', '≥ +1');  play(['A', '8'], '5', 0.9, 'S');
play(['A', '8'], '6', 1, 'D', '≥ +1');  play(['A', '8'], '6', 0.9, 'S');
play(['A', '9'], '5', 5, 'D', '≥ +5');  play(['A', '9'], '5', 4.9, 'S');
play(['A', '9'], '6', 5, 'D', '≥ +5');  play(['A', '9'], '6', 4.9, 'S');
play(['9', '9'], '7', 3, 'P', '≥ +3');  play(['9', '9'], '7', 2.9, 'S');
play(['10', '6'], 'A', 5, 'H'); play(['10', '6'], 'A', 9, 'H'); // v4.0.0 删掉了 16 对 A 停牌偏离：一律要牌
play(['5', '3'], '5', 5, 'H');            // 8 只对 6 加倍
play(['4', '4'], '6', 3, 'P');            // 44 对 6 照样分牌
play(['4', '4'], '6', 3, 'D', '≥ +1.5', MAX); // 不能再分时按 8 点：加倍
play(['9', '9'], '7', 3, 'S', null, MAX);   // 不能再分时 18 停
play(['8', '8'], 'A', 6, 'P');            // 88 永远分
play(['A', '8'], '6', 1, 'S', null, { noDev: true });
check('A8 对 6 @+2 三张牌不能加倍 → 停', BJ.decide([1, 2, 6], 6, 2).act, 'S');
check('A6 对 2 @+2 三张牌不能加倍 → 要', BJ.decide([1, 3, 3], 2, 2).act, 'H');
check('16 对 A 三张牌 @+5 → 要', BJ.decide([10, 3, 3], 11, 5).act, 'H');
check('仅基本策略时 16 对 A @+6 仍要牌', BJ.decide([10, 6], 11, 6, { noDev: true }).act, 'H');

// 不能加倍时（已经补过牌，或判断“还要不要牌”）：加倍格退回补牌/停牌
const nd = (cards, up, tc) => { const r = BJ.decide(cards.map(BJ.cardValue), BJ.cardValue(up), tc, { noDouble: true }); return r && r.act; };
check('A7 对 6 能加倍时加倍', BJ.decide(['A', '7'].map(BJ.cardValue), 6, 0).act, 'D');
check('A7 对 6 不能加倍 → 停牌', nd(['A', '7'], '6', 0), 'S');
check('11 对 6 不能加倍 → 补牌', nd(['5', '6'], '6', 0), 'H');
check('A6 对 4 不能加倍 → 补牌', nd(['A', '6'], '4', 0), 'H');

// ================= 偏离：每条阈值两侧 =================
// 保险
check('保险 A @+3 买', BJ.insurance(11, 3), { take: true, dev: '≥ +3' });
check('保险 A @+2.9 不买', BJ.insurance(11, 2.9), { take: false, dev: null });
check('保险 非A 不显示', BJ.insurance(10, 6), null);
// 16 对 10：≥+1.5 停（v5.0.0 起，原 I18 是 ≥0）
play(['10', '6'], '10', 1.5, 'S', '≥ +1.5');
play(['10', '6'], '10', 1.4, 'H');
play(['10', '6'], '10', 0, 'H');
play(['4', '5', '7'], '10', 2, 'S', '≥ +1.5');   // 多张 16 也适用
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
check('下注 +2', bet(2), ['1', '75M', false]);
check('下注 +3', bet(3), ['1', '150M', false]);
check('下注 +4', bet(4.5), ['1', '200M', false]);
check('下注 +5', bet(5), ['1', '300M–400M', false]);
check('下注 +9', bet(9), ['1', '300M–400M', false]);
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
check('上限 未触及', capped(5, 5e7, 1e9), ['300M–400M', false, 4e8]);
check('上限 部分封顶', capped(5, 1.5e8, 1e9), ['900M–1B', true, 1e9]);
check('上限 全部封顶', capped(5, 2e8, 1e9), ['1B', true, 1e9]);
check('上限 刚好等于', capped(4, 2.5e8, 1e9), ['1B', false, 1e9]);
check('上限 省略=不封顶', capped(5, 2e8), ['1.2B–1.6B', false, 1.6e9]);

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

// ================= 庄家点数 =================
const dh = (up, f) => { const d = BJ.dealerHand(up, f); return [d.total, d.soft, d.bj, d.bust, d.done]; };
check('庄家 只有明牌', dh(10, []), [10, false, false, false, false]);
check('庄家 A+K = BJ', dh(11, ['K']), [21, true, true, false, true]);
check('庄家 软17 停（S17）', dh(11, ['6']), [17, true, false, false, true]);
check('庄家 16 继续', dh(10, ['6']), [16, false, false, false, false]);
check('庄家 爆牌', dh(10, ['6', 'Q']), [26, false, false, true, true]);
check('庄家 三张21 不是BJ', dh(7, ['7', '7']), [21, false, false, false, true]);

// ================= 本局结算 =================
const H = (cards, o) => Object.assign({ cards: cards, dbl: false, split: false }, o || {});
const st = (up, dealer, hands, o) => BJ.settle(Object.assign({ up: up, dealer: dealer, hands: hands, ins: false, stake: 100 }, o || {}));
const sres = r => [r.ready, r.hands.map(x => x && x.o), r.net];
check('结算 赢', sres(st(10, ['7'], [H(['10', '9'])])), [true, ['win'], 100]);
check('结算 输', sres(st(10, ['9'], [H(['10', '8'])])), [true, ['lose'], -100]);
check('结算 平', sres(st(10, ['8'], [H(['10', '8'])])), [true, ['push'], 0]);
check('结算 庄家爆', sres(st(6, ['10', '9'], [H(['10', '2'])])), [true, ['win'], 100]);
check('结算 我爆（庄家没打完也算）', sres(st(6, [], [H(['10', '6', 'K'])])), [true, ['bust'], -100]);
check('结算 加倍赢 ×2', sres(st(6, ['10', '2'], [H(['5', '6', '9'], { dbl: true })])), [true, ['win'], 200]);
check('结算 加倍输 ×2', sres(st(10, ['10'], [H(['5', '6', '2'], { dbl: true })])), [true, ['lose'], -200]);
check('结算 BJ 3:2（明牌6，立刻赔）', sres(st(6, [], [H(['A', 'K'])])), [true, ['bj'], 150]);
check('结算 BJ 明牌10 等底牌', st(10, [], [H(['A', 'K'])]).ready, false);
check('结算 BJ 明牌10 底牌7', sres(st(10, ['7'], [H(['A', 'K'])])), [true, ['bj'], 150]);
check('结算 庄家BJ 我输1注', sres(st(11, ['K'], [H(['10', '9'])])), [true, ['lose'], -100]);
check('结算 双方BJ 平', sres(st(10, ['A'], [H(['A', 'Q'])])), [true, ['push'], 0]);
check('结算 分牌21 不是BJ', sres(st(10, ['7'], [H(['A', 'K'], { split: true }), H(['A', '5'], { split: true })])),
  [true, ['win', 'lose'], 0]);
check('结算 庄家没到17 不结算', st(10, ['5'], [H(['10', '9'])]).ready, false);
check('结算 手牌不足两张 不结算', st(10, ['7'], [H(['10', '9']), H(['8'])]).ready, false);
check('结算 没选明牌', st(0, [], [H(['10', '9'])]).ready, false);
check('结算 两手一赢一输', sres(st(10, ['8'], [H(['10', '9']), H(['10', '7'])])), [true, ['win', 'lose'], 0]);
// 保险：半注，赔 2:1
check('保险 庄家BJ：保险赢 +1注，主注输', [st(11, ['K'], [H(['10', '9'])], { ins: true }).insNet, st(11, ['K'], [H(['10', '9'])], { ins: true }).net], [100, 0]);
check('保险 庄家没BJ：输半注', [st(11, ['7'], [H(['10', '9'])], { ins: true }).insNet, st(11, ['7'], [H(['10', '9'])], { ins: true }).net], [-50, 50]);
check('保险 只看明牌不结算', st(11, [], [H(['10', '9'])], { ins: true }).ready, false);
check('保险 两个位置×2', st(11, ['7'], [H(['10', '9']), H(['10', '8'])], { ins: true }).insNet, -100);
check('保险 分牌后仍算 1 个位置', st(11, ['7', '10'], [H(['8', '10'], { split: true }), H(['8', '9'], { split: true })], { ins: true }).insNet, -50);
check('保险 1 个位置 + 1 个分牌位置', st(11, ['7', '10'], [H(['10', '9']), H(['8', '10'], { split: true }), H(['8', '9'], { split: true })], { ins: true }).insNet, -100);
check('保险 明牌不是A 不算', st(10, ['7'], [H(['10', '9'])], { ins: true }).insNet, 0);

// ================= 下注策略 =================
check('优势 真数0', BJ.edgeAt(0), -0.4);
check('优势 真数+2', BJ.edgeAt(2), 0.6);
check('策略列表 id 唯一', new Set(BJ.BET_STRATS.map(x => x.id)).size, BJ.BET_STRATS.length);
check('策略 未知id 回到默认', BJ.betStrat('nope').id, 'ramp');
const plan = (id, tc, o) => BJ.betPlan(id, Object.assign({ tc: tc, unit: 5e7, cap: 1e9, bankroll: 5e9, outcomes: [] }, o || {}));
const pu = p => [p.hMin, p.hMax, p.uMin, p.uMax, p.sit, p.leave];
check('半凯利 本金 100 单位 提醒', [plan('kelly', 3).bankUnits, !!plan('kelly', 3).warn], [100, true]);
check('半凯利 本金 1000 单位 不提醒', plan('kelly', 3, { bankroll: 5e10 }).warn, undefined);
check('其他策略 没有本金提醒', plan('ramp', 3).warn, undefined);
check('原定档位 +2 = 1手×1.5', pu(plan('tiers', 2)), [1, 1, 1.5, 1.5, false, false]);
check('原定档位 每档都只开 1 手', BJ.TIERS.every(t => t.hMin === 1 && t.hMax === 1), true);
check('原定档位 -1 建议换桌', plan('tiers', -1).leave, true);
check('原定档位 和 betAdvice 一致', plan('tiers', 5).totalMax, BJ.betAdvice(5, 5e7, 1e9).totalMax);
// 1-12 梯度：真数 ≤+1 → 1，+2 → 2，+3 → 4，+4 → 6，+5 → 8，≥+6 → 12
check('梯度 +1.9 = 1', plan('ramp', 1.9).uMax, 1);
check('梯度 +2 = 2', plan('ramp', 2).uMax, 2);
check('梯度 +3 = 4', plan('ramp', 3).uMax, 4);
check('梯度 +5.9 = 8', plan('ramp', 5.9).uMax, 8);
check('梯度 +6 = 12', plan('ramp', 6).uMax, 12);
check('梯度 -3 仍坐着打 1 单位', pu(plan('ramp', -3)), [1, 1, 1, 1, false, true]);
check('梯度 只开 1 手', plan('ramp', 8).hMax, 1);
check('梯度 封顶', [plan('ramp', 6, { unit: 1e8 }).perHand, plan('ramp', 6, { unit: 1e8 }).capped], [1e9, true]);
check('跳入跳出 +0.9 观望', [plan('wong', 0.9).sit, plan('wong', 0.9).totalMax], [true, 0]);
check('跳入跳出 +1 下 1 单位', [plan('wong', 1).sit, plan('wong', 1).uMax], [false, 1]);
check('跳入跳出 +4 = 6', plan('wong', 4).uMax, 6);
// 半凯利：优势 e，本金 B，下注 = B·e/1.32/2，按 0.5 单位取整，最少 1 单位
check('半凯利 没优势 = 1 单位', plan('kelly', 0).uMax, 1);
check('半凯利 +2：5B×0.6%/1.32/2 = 11.36M → 1 单位', plan('kelly', 2).uMax, 1);
check('半凯利 +6：5B×2.6%/1.32/2 = 49.2M → 1 单位（不到 1 按 1）', plan('kelly', 6).uMax, 1);
check('半凯利 本金 50B +6 → 9.5 单位', plan('kelly', 6, { bankroll: 5e10 }).uMax, 9.5);
check('半凯利 本金 500B +6 不超上限', [plan('kelly', 6, { bankroll: 5e11 }).uMax, plan('kelly', 6, { bankroll: 5e11 }).perHand], [98, 1e9]);
check('平注 永远 1 单位', [plan('flat', 6).uMax, plan('flat', -3).leave], [1, false]);
check('加码法 不建议换桌', plan('martingale', -3).leave, false);
const pg = (id, o, max) => BJ.progUnits(id, o.split(''), max || 20).u;
check('马丁 输输输 = 8', pg('martingale', 'LLL'), 8);
check('马丁 赢了回 1', pg('martingale', 'LLLW'), 1);
check('马丁 平局不变', pg('martingale', 'LLP'), 4);
check('马丁 超上限重置', pg('martingale', 'LLLLL', 20), 1);
check('帕罗利 赢赢 = 4', pg('paroli', 'WW'), 4);
check('帕罗利 三连胜收手', pg('paroli', 'WWW'), 1);
check('帕罗利 输回 1', pg('paroli', 'WWL'), 1);
check('1-3-2-6 序列', ['', 'W', 'WW', 'WWW', 'WWWW', 'WL'].map(o => pg('p1326', o)), [1, 3, 2, 6, 1, 1]);
check('达朗贝尔 输输赢', pg('dalembert', 'LLW'), 2);
check('达朗贝尔 最少 1', pg('dalembert', 'WWW'), 1);
check('斐波那契 输4次 = 5', pg('fibonacci', 'LLLL'), 5);
check('斐波那契 赢退两步', pg('fibonacci', 'LLLLW'), 2);
// 奥斯卡：输注不变，赢 +1，但不超过本轮差额；到 +1 重开
check('奥斯卡 赢一局就重开', pg('oscar', 'W'), 1);
check('奥斯卡 输输 仍 1', pg('oscar', 'LL'), 1);
check('奥斯卡 输输赢 = 2', pg('oscar', 'LLW'), 2);
check('奥斯卡 输输赢赢 = 重开 1', pg('oscar', 'LLWW'), 1);
check('奥斯卡 输3赢1 = 2（差 +2 再赢 2 就够）', pg('oscar', 'LLLW'), 2);
check('加码法 封顶到上限', BJ.progUnits('dalembert', 'LLLLLLLL'.split(''), 5).u, 5);
check('加码法 用历史回放', plan('martingale', 0, { outcomes: ['L', 'L'] }).uMax, 4);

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
