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

// 最挤的状态：分牌按钮 + 下一手 + 整靴警告 + 保险 + 偏离标签 + 更新横幅 全部出现
async function crowd(page) {
  await page.evaluate(() => {
    localStorage.clear();
    localStorage.setItem('bj-helper-seen-version', '0.0.0');
    localStorage.setItem('bj-helper-v1', JSON.stringify({ log: [], hand: [], dealer: null, pending: [], hands: 1, mode: 'hand', unit: 5e7, cap: 1e9 }));
  });
  await page.reload();
  for (let i = 0; i < 125; i++) await page.keyboard.press('z');   // 小牌超限 → 红色警告
  await page.keyboard.press('Shift+KeyA');                       // 庄家 A → 保险
  await page.keyboard.press('8'); await page.keyboard.press('8'); // 对子
  await page.keyboard.press('s');                                 // 分牌 → 出现「下一手」
  await page.keyboard.press('8');                                 // 又成对 → 分牌按钮
}

async function layoutReport(page) {
  return page.evaluate(() => {
    const vw = innerWidth, vh = innerHeight;
    const pageScroll = document.documentElement.scrollHeight > vh + 1 || document.documentElement.scrollWidth > vw + 1;
    const colOverflow = [...document.querySelectorAll('.col')]
      .filter(c => c.scrollHeight > c.clientHeight + 1).map(c => c.className);
    const offscreen = [...document.querySelectorAll('button')]
      .filter(b => b.offsetParent && !b.closest('#sheet'))
      .filter(b => { const r = b.getBoundingClientRect(); return r.top < 0 || r.bottom > vh + 1 || r.left < 0 || r.right > vw + 1; })
      .map(b => b.textContent.trim());
    const cols = [...document.querySelectorAll('.col')].map(c => getComputedStyle(c).display);
    const smallKeys = [...document.querySelectorAll('#keypad button')].filter(b => b.getBoundingClientRect().height < 50).length;
    return { pageScroll, colOverflow, offscreen, cols, smallKeys };
  });
}

(async () => {
  const browser = await chromium.launch();

  for (const [w, h] of SIZES) {
    const page = await browser.newPage({ viewport: { width: w, height: h } });
    await page.goto(url);
    await crowd(page);
    const r = await layoutReport(page);
    const tag = `${w}×${h}`;
    check(`${tag} 三栏`, r.cols, ['flex', 'flex', 'flex']);
    check(`${tag} 页面不滚动`, r.pageScroll, false);
    check(`${tag} 各栏不溢出`, r.colOverflow, []);
    check(`${tag} 按钮都在屏幕内`, r.offscreen, []);
    check(`${tag} 牌键高度 ≥ 50px`, r.smallKeys, 0);
    if (shotDir) await page.screenshot({ path: path.join(shotDir, `desktop-${w}x${h}.png`) });
    await page.close();
  }

  // 手机宽度仍是单列
  {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    await page.goto(url);
    check('手机仍为单列', await page.evaluate(() => [...document.querySelectorAll('.col')].map(c => getComputedStyle(c).display)), ['contents', 'contents', 'contents']);
    check('手机隐藏快捷键提示', await page.locator('.keyhint').isVisible(), false);
    await page.close();
  }

  // 键盘快捷键
  const page = await browser.newPage({ viewport: { width: 1440, height: 790 } });
  await page.goto(url);
  await page.evaluate(() => { localStorage.clear(); localStorage.setItem('bj-helper-seen-version', '9.9.9'); });
  await page.reload();
  await page.evaluate(() => localStorage.setItem('bj-helper-seen-version', APP_VERSION));
  await page.reload();
  const txt = sel => page.locator(sel).innerText();
  const stats = async () => [await txt('#rc'), await txt('#dealt')];

  await page.keyboard.press('z'); await page.keyboard.press('x'); await page.keyboard.press('c');
  check('Z/X/C 计数', await stats(), ['0', '3']);
  await page.keyboard.press('Backspace');
  check('Backspace 撤销', await stats(), ['+1', '2']);
  await page.keyboard.press('Control+z');
  check('Ctrl+Z 撤销', await stats(), ['+1', '1']);
  await page.keyboard.press('Shift+Digit0');
  check('Shift+0 选庄家 10', await page.locator('#dealerRow .sel').innerText(), '10');
  await page.keyboard.press('k'); await page.keyboard.press('6');
  check('牌键进手牌', await txt('#handInfo'), '硬 16');
  check('牌键计数', await stats(), ['0', '4']);
  await page.keyboard.press('Shift+KeyQ');
  check('Shift+Q 再按同一张 = 取消庄家', await page.locator('#dealerRow .sel').count(), 0);
  await page.keyboard.press('Shift+KeyQ');
  check('Shift+Q 选庄家 10', await page.locator('#dealerRow .sel').innerText(), '10');
  await page.keyboard.press('Shift+Digit9');
  check('Shift+9 改选庄家', await page.locator('#dealerRow .sel').innerText(), '9');
  check('改选不多算张数', await stats(), ['+1', '4']);
  await page.keyboard.press('Space');
  check('空格切到其他牌', await page.locator('#modeOther.on').count(), 1);
  await page.keyboard.press('t');
  check('其他牌模式只计数', [await txt('#handInfo'), ...(await stats())], ['硬 16', '0', '5']);
  await page.keyboard.press('Space');
  check('空格切回我的手牌', await page.locator('#modeHand.on').count(), 1);
  // 点过按钮后按回车/空格，不能重复触发按钮
  await page.click('#nextRound');
  await page.click('[data-count="1"]');
  await page.keyboard.press('Space');
  check('点按钮后空格只切模式不重复计数', [await txt('#dealt'), await page.locator('#modeOther.on').count()], ['6', 1]);
  await page.keyboard.press('Space');
  await page.keyboard.press('Digit8'); await page.keyboard.press('Numpad8'); await page.keyboard.press('Shift+Digit6');
  check('8,8 对 6 分牌', await txt('#act'), '分牌');
  await page.keyboard.press('s');
  check('S 分牌', await txt('#handInfo'), '第1/2手 · 硬 8');
  await page.keyboard.press('3');
  await page.keyboard.press('n');
  check('N 下一手', await txt('#handInfo'), '第2/2手 · 硬 8');
  await page.keyboard.press('Enter');
  check('Enter 下一局', await txt('#handInfo'), '');
  // 输入框里打字不触发快捷键
  const before = await stats();
  await page.fill('#unitInput', '');
  await page.keyboard.type('80M');
  check('输入框内不触发快捷键', await stats(), before);
  await page.keyboard.press('Enter');
  check('输入框回车保存', await page.inputValue('#unitInput'), '80M');
  // 弹窗打开时快捷键不生效，Esc 关闭
  await page.click('#openIntro');
  await page.keyboard.press('z');
  check('弹窗时不计数', await stats(), before);
  await page.keyboard.press('Escape');
  check('Esc 关闭弹窗', await page.locator('#sheet').isVisible(), false);
  // 按住不放不连发
  await page.keyboard.down('z');
  await page.dispatchEvent('body', 'keydown', {});
  await page.evaluate(() => document.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyZ', key: 'z', repeat: true, bubbles: true })));
  await page.keyboard.up('z');
  check('按住不连发', (await stats())[1], String(+before[1] + 1));

  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
