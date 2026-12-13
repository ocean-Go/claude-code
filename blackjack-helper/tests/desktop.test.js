// 电脑布局与键盘快捷键测试（Playwright）
// 运行：node blackjack-helper/tests/desktop.test.js [截图输出目录]
'use strict';
const path = require('path');
const { chromium } = require('playwright');

const url = 'file://' + path.join(__dirname, '..', 'index.html');
const shotDir = process.argv[2];
let pass = 0, fail = 0;
function check(name, got, want) {
  if (JSON.stringify(got) === JSON.stringify(want)) pass++;
  else { fail++; console.log(`FAIL  ${name}\n      got  ${JSON.stringify(got)}\n      want ${JSON.stringify(want)}`); }
}

// 常见电脑可视区域（已扣掉浏览器地址栏/标签栏）
const SIZES = [
  [1280, 640],   // 1280×720 笔记本
  [1366, 660],   // 1366×768 笔记本
  [1440, 790],   // 1440×900 MacBook
  [1920, 960],   // 1080p 显示器
];

// 最挤的状态：更新横幅 + Notion 同步失败提示 + 整靴警告 + 加码法风险提示 + 战绩 + 3 手（分牌两次、加倍）+ 保险 + 庄家补牌 + 4 行结果
async function crowd(page) {
  await page.evaluate(() => {
    localStorage.clear();
    localStorage.setItem('bj-helper-seen-version', '1.3.0');
    // Notion 同步挂起中：就算存着连接设置，入口也不显示
    localStorage.setItem('bj-helper-notion', JSON.stringify({ token: 'ntn_test', db: '0123456789abcdef0123456789abcdef' }));
    localStorage.setItem('bj-helper-v2', JSON.stringify({ log: [], round: { up: null, dealer: [], hands: [{ cards: [], dbl: false, split: false }], cur: 0, ins: false, stake: null },
      hist: [], unit: 5e7, cap: 1e9, bank0: 5e9, betStrat: 'martingale', playStrat: 'dev' }));
  });
  await page.reload();
  const k = async (...keys) => { for (const x of keys) await page.keyboard.press(x); };
  for (let i = 0; i < 125; i++) await k('z');                      // 小牌超限 → 红色警告
  await k('Shift+Digit6', 'Digit2', 'Digit3', 'Shift+Digit0', 'Shift+Digit9', 'Enter'); // 输一局
  await k('Shift+Digit6', 'Digit0', 'Digit9', 'Shift+KeyK', 'Alt+Digit7', 'Enter');     // 赢一局
  await k('Shift+KeyA', 'i');                                       // 庄家 A，买保险
  await k('8', '8', 's', '8', 's');                                 // 分两次 → 3 手
  await k('3', 'd', 'k');                                           // 第 1 手 11 加倍 → 21
  await k('2', '9', 'n');                                           // 第 2 手 19
  await k('k');                                                     // 第 3 手 18
  await k('Shift+Digit6');                                          // 庄家 A6 软 17 停
}

async function layoutReport(page) {
  return page.evaluate(() => {
    const vw = innerWidth, vh = innerHeight;
    const pageScroll = document.documentElement.scrollHeight > vh + 1 || document.documentElement.scrollWidth > vw + 1;
    const overflow = [...document.querySelectorAll('.side, .table > section, #rlines')]
      .filter(c => c.scrollHeight > c.clientHeight + 1).map(c => c.className + ' ' + c.scrollHeight + '/' + c.clientHeight);
    const offscreen = [...document.querySelectorAll('button')]
      .filter(b => b.offsetParent && !b.closest('#sheet'))
      .filter(b => { const r = b.getBoundingClientRect(); return r.top < 0 || r.bottom > vh + 1 || r.left < 0 || r.right > vw + 1; })
      .map(b => b.textContent.trim());
    const box = s => document.querySelector(s).getBoundingClientRect();
    const side = box('.side'), table = box('.table'), dealer = box('.dealer'), advice = box('.advice'), result = box('.result'), player = box('.player');
    const dkeys = [...document.querySelectorAll('#dlrPad button')].map(e => e.getBoundingClientRect());
    const grid = {
      sideLeft: side.right <= table.left,
      dealerTop: dealer.bottom <= advice.top && dealer.bottom <= result.top,
      adviceResultRow: Math.abs(advice.top - result.top) < 2 && advice.right <= result.left,
      playerBottom: player.top >= advice.bottom && player.top >= result.bottom,
      dealerOneRow: dkeys.length === 13 && dkeys.every(r => Math.abs(r.top - dkeys[0].top) < 2),
    };
    const minKey = Math.min(...[...document.querySelectorAll('#keypad .kbtn:not(.extra)')].map(b => b.getBoundingClientRect().height));
    const minPad = Math.min(...[...document.querySelectorAll('#dlrPad button')].map(b => b.getBoundingClientRect().height));
    return { pageScroll, overflow, offscreen, grid, minKey, minPad };
  });
}

(async () => {
  const browser = await chromium.launch();
  const errors = [];

  for (const [w, h] of SIZES) {
    const page = await browser.newPage({ viewport: { width: w, height: h } });
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(url);
    await crowd(page);
    const tag = `${w}×${h}`;
    check(`${tag} 进入最挤状态`, [await page.locator('#rlines li').count(), await page.locator('#hands .hbox').count(),
      await page.locator('#openLog.new').count(), await page.locator('#shoeAlert').isVisible(),
      !(await page.locator('#openSync').isVisible())], [4, 3, 1, true, true]);
    check(`${tag} 电脑不显示更新横幅（改为高亮按钮）`, await page.locator('#updBanner').isVisible(), false);
    const r = await layoutReport(page);
    check(`${tag} 牌桌布局`, r.grid, { sideLeft: true, dealerTop: true, adviceResultRow: true, playerBottom: true, dealerOneRow: true });
    check(`${tag} 页面不滚动`, r.pageScroll, false);
    check(`${tag} 各区不溢出`, r.overflow, []);
    check(`${tag} 按钮都在屏幕内`, r.offscreen, []);
    check(`${tag} 我的牌键 ≥ 50px`, r.minKey >= 50, true);
    check(`${tag} 庄家键 ≥ 38px`, r.minPad >= 38, true);
    if (shotDir) await page.screenshot({ path: path.join(shotDir, `desktop-${w}x${h}.png`) });
    await page.close();
  }

  // 手机宽度仍是单列
  {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    await page.goto(url);
    check('手机不是牌桌网格', await page.evaluate(() => getComputedStyle(document.querySelector('.table')).display), 'contents');
    check('手机隐藏快捷键提示', await page.locator('.keyhint').isVisible(), false);
    check('手机牌键带撤销/结算', await page.locator('#keypad .kbtn.extra').first().isVisible(), true);
    await page.close();
  }

  // 手机一屏：计数 → 本局结果整块放下（iPhone 去掉浏览器栏后的可见高度），按钮不小于下限
  for (const [w, h, name] of [[390, 664, 'iPhone 14 Safari'], [393, 688, 'iPhone 15 Chrome'], [430, 740, 'iPhone Pro Max']]) {
    const page = await browser.newPage({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true });
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(url);
    await page.evaluate(() => { localStorage.clear(); localStorage.setItem('bj-helper-seen-version', APP_VERSION); });
    await page.reload();
    // 分了几手时按钮让出约 10px，下限各放宽 1px
    const fit = (slack = 0) => page.evaluate(s => {
      const min = sel => Math.min(...[...document.querySelectorAll(sel)].map(e => e.getBoundingClientRect().height));
      return { fits: document.querySelector('.result').getBoundingClientRect().bottom <= innerHeight,
               keys: min('#keypad .kbtn') >= 40 && min('#dlrPad button') >= 34 - s && min('.cbtn') >= 38 - s };
    }, slack);
    await page.evaluate(() => localStorage.setItem('bj-helper-seen-version', '1.0.0'));
    await page.reload();
    check(`${name} 有更新横幅时也放得下`, [await page.locator('#updBanner').isVisible(), (await fit()).fits], [true, true]);
    await page.click('#updClose');
    check(`${name} ${w}×${h} 空局一屏放下`, await fit(), { fits: true, keys: true });
    // 一局打到庄家停牌：牌面、建议、结果都显示时也放得下
    for (const f of ['6']) await page.click(`#dlrPad [data-face="${f}"]`);
    await page.click('#keypad [data-face="A"]'); await page.click('#keypad [data-face="7"]');
    check(`${name} 打牌中一屏放下`, await fit(), { fits: true, keys: true });
    await page.click('#dlrPad [data-face="10"]'); await page.click('#dlrPad [data-face="K"]');
    check(`${name} 庄家停牌后一屏放下`, await fit(), { fits: true, keys: true });
    // 分成三手 + 很长的战绩行：也放得下，三手的点数和标签都不被截断
    await page.click('#settle2');
    await page.evaluate(() => {
      const s = JSON.parse(localStorage.getItem('bj-helper-v2')), one = s.hist[0];
      s.hist = Array.from({ length: 128 }, (_, i) => Object.assign({}, one, { id: one.id + '-' + i, net: i % 2 ? -123456789 : 98765432, o: i % 3 ? 'L' : 'W' }));
      s.bank0 = 123456789000;
      localStorage.setItem('bj-helper-v2', JSON.stringify(s));
    });
    await page.reload();
    const P = f => page.click(`#dlrPad [data-face="${f}"]`), M = f => page.click(`#keypad [data-face="${f}"]`);
    await P('6'); await M('8'); await M('8'); await page.click('#splitBtn'); await M('8'); await page.click('#splitBtn');
    await M('10'); await page.click('#nextHandBtn'); await M('10'); await page.click('#nextHandBtn'); await M('10');
    const clipped = () => page.evaluate(() => [...document.querySelectorAll('#hands .hh, #hands .ht, #session')]
      .filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.className || e.id));
    check(`${name} 三手打牌中一屏放下`, [await page.locator('#hands .hbox').count(), await fit(1), await clipped(),
      (await page.textContent('#session')).includes('本金 121.88B')], [3, { fits: true, keys: true }, [], true]);
    await P('10'); await P('K');
    check(`${name} 三手庄家停牌后一屏放下`, [await fit(1), await clipped()], [{ fits: true, keys: true }, []]);
    if (shotDir) await page.screenshot({ path: path.join(shotDir, `phone-${w}x${h}.png`) });
    await page.close();
  }

  // 键盘快捷键
  const page = await browser.newPage({ viewport: { width: 1440, height: 790 } });
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(url);
  await page.evaluate(() => { localStorage.clear(); localStorage.setItem('bj-helper-seen-version', '9.9.9'); });
  await page.reload();
  await page.evaluate(() => localStorage.setItem('bj-helper-seen-version', APP_VERSION));
  await page.reload();
  const txt = sel => page.locator(sel).innerText();
  const stats = async () => [await txt('#rc'), await txt('#dealt')];
  const press = async (...keys) => { for (const x of keys) await page.keyboard.press(x); };
  const upSel = async () => (await page.locator('#dealerLine .chip.up').count()) ? txt('#dealerLine .chip.up') : '';
  const handTexts = () => page.$$eval('#hands .hbox .ht', els => els.map(e => e.textContent));
  const dealerCards = () => page.$$eval('#dealerLine .chip', els => els.map(e => e.textContent));

  check('同版本按钮不高亮', await page.locator('#openLog.new').count(), 0);
  check('电脑显示快捷键提示', await page.locator('.keyhint').isVisible(), true);
  check('电脑牌键不带撤销/结算', await page.locator('#keypad .kbtn.extra').first().isVisible(), false);
  await press('z', 'x', 'c');
  check('Z/X/C 计数', await stats(), ['0', '3']);
  await press('Backspace');
  check('Backspace 撤销', await stats(), ['+1', '2']);
  await press('Control+z');
  check('Ctrl+Z 撤销', await stats(), ['+1', '1']);
  await press('Shift+Digit0');
  check('Shift+0 第一张 = 庄家明牌 10', await upSel(), '10');
  await press('k', '6');
  check('牌键进我的牌', await handTexts(), ['硬 16']);
  check('牌键计数', await stats(), ['0', '4']);
  await press('Backspace', 'Backspace', 'Backspace');
  check('撤销到明牌之前', [await upSel(), ...(await stats())], ['', '+1', '1']);
  await press('Shift+Digit9', 'k', '6');
  check('明牌改成 9', await upSel(), '9');
  check('重点后张数正确', await stats(), ['+1', '4']);
  await press('Shift+Digit7');
  check('Shift+7 第二张 = 底牌', await dealerCards(), ['9', '7']);
  check('庄家牌计数', await stats(), ['+1', '5']);
  await press('Alt+KeyK');
  check('Alt+K 补牌，显示 K', await dealerCards(), ['9', '7', 'K']);
  await press('Shift+Digit5');
  check('庄家停牌后 Shift+5 = 下一局明牌（自动结算）', [await dealerCards(), (await stats())[1], (await txt('#session')).startsWith('战绩 1 局')],
    [['5'], '7', true]);
  await press('Backspace');
  check('撤销一次回到上一局', [await dealerCards(), (await stats())[1], await txt('#rnet'), (await txt('#session')).startsWith('还没有战绩')],
    [['9', '7', 'K'], '6', '本局 +50M', true]);
  await press('Enter');
  check('Enter 结算下一局', [(await txt('#session')).startsWith('战绩 1 局'), await upSel(), await handTexts()], [true, '', ['点下方牌键']]);
  // 分牌 / 加倍 / 下一手 / 多开一手
  await press('Shift+Digit6', 'Digit8', 'Numpad8');
  check('8,8 对 6 分牌', await txt('#act'), '分牌');
  await press('s');
  check('S 分牌', [await handTexts(), await txt('#handInfo')], [['硬 8', '硬 8'], '正在录第 1 手']);
  await press('3');
  check('11 对 6 加倍', await txt('#act'), '加倍');
  await press('d');
  check('D 加倍', await page.locator('#dblBtn.on').count(), 1);
  await press('d');
  check('再按 D 取消加倍', await page.locator('#dblBtn.on').count(), 0);
  await press('n');
  check('N 下一手', await txt('#handInfo'), '正在录第 2 手');
  await press('2');
  await press('m');
  check('M 多开一手', [await page.locator('#hands .hbox').count(), await txt('#handInfo')], [3, '正在录第 3 手']);
  await press('m');
  check('最多 3 手', await page.locator('#hands .hbox').count(), 3);
  await press('Enter');
  check('没打完按 Enter 只开新局', [(await txt('#session')).startsWith('战绩 1 局'), await page.locator('#hands .hbox').count()], [true, 1]);
  // 保险
  await press('i');
  check('明牌不是 A 时 I 无效', await page.locator('#insBtn.on').count(), 0);
  await press('Shift+KeyA', 'i');
  check('I 买保险', await page.locator('#insBtn.on').count(), 1);
  await press('i');
  check('再按 I 取消', await page.locator('#insBtn.on').count(), 0);
  await press('Enter');
  // 点过按钮后按回车，不能重复触发按钮
  await page.click('[data-count="1"]');
  const d0 = (await stats())[1];
  await press('Enter');
  check('点按钮后回车不重复计数', (await stats())[1], d0);
  await page.click('#keypad [data-face="5"]');
  const d5 = (await stats())[1];
  await press('Space');
  check('点牌键后按空格不重复记牌', (await stats())[1], d5);
  await press('Backspace');
  await press('z');
  const dz = (await stats())[1];
  await press('Control+Shift+KeyZ');
  check('Ctrl+Shift+Z 不撤销', (await stats())[1], dz);
  await press('Control+KeyZ');
  check('Ctrl+Z 撤销', (await stats())[1], String(+dz - 1));
  await press('Enter');
  // 输入框里打字不触发快捷键
  const before = await stats();
  await page.fill('#unitInput', '');
  await page.keyboard.type('80M');
  check('输入框内不触发快捷键', await stats(), before);
  await page.keyboard.press('Enter');
  check('输入框回车保存', await page.inputValue('#unitInput'), '80M');
  // 下拉框选策略后快捷键照常
  await page.selectOption('#betStrat', 'ramp');
  await press('z');
  check('选完策略快捷键可用', (await stats())[1], String(+before[1] + 1));
  await press('Backspace');
  // 弹窗打开时快捷键不生效，Esc 关闭
  await page.click('#openIntro');
  await press('z');
  check('弹窗时不计数', await stats(), before);
  await press('Escape');
  check('Esc 关闭弹窗', await page.locator('#sheet').isVisible(), false);
  // 按住不放不连发
  await page.keyboard.down('z');
  await page.evaluate(() => document.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyZ', key: 'z', repeat: true, bubbles: true })));
  await page.keyboard.up('z');
  check('按住不连发', (await stats())[1], String(+before[1] + 1));

  check('页面无报错', errors, []);
  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
