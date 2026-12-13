// 界面联动测试（Playwright，手机竖屏尺寸）
// 运行：node blackjack-helper/tests/ui.test.js [截图输出目录]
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

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  await page.goto(url);
  await page.evaluate(() => localStorage.clear());
  await page.reload();

  const txt = sel => page.locator(sel).innerText();
  const visible = sel => page.locator(sel).isVisible();

  // 版本 / 功能介绍 / 更新日志
  const ver = await page.evaluate(() => APP_VERSION);
  check('首次使用打开功能介绍', await visible('#paneIntro'), true);
  check('首次使用无更新横幅', await visible('#updBanner'), false);
  await page.click('#sheetClose');
  check('关闭功能介绍', await visible('#sheet'), false);
  await page.click('[data-count="1"]'); await page.click('#undo'); // 产生数据
  await page.reload();
  check('看过后不再弹出', await visible('#sheet'), false);
  check('同版本无横幅', await visible('#updBanner'), false);
  await page.evaluate(() => localStorage.setItem('bj-helper-seen-version', '1.1.0'));
  await page.reload();
  check('旧版本用户看到更新横幅', await visible('#updBanner'), true);
  check('横幅版本号', await txt('#updOpen'), `已更新到 v${ver} · 查看新内容`);
  await page.click('#updOpen');
  check('横幅打开更新日志', await visible('#paneLog'), true);
  check('日志最新版本在最前', (await txt('#paneLog h3:first-of-type')).startsWith('v' + ver), true);
  if (shotDir) await page.screenshot({ path: path.join(shotDir, 'ui-changelog.png') });
  await page.click('#tabIntro');
  check('切到功能介绍', await visible('#paneIntro'), true);
  await page.click('#sheetClose');
  await page.reload();
  check('看过更新后横幅消失', await visible('#updBanner'), false);
  check('设置区版本号', await txt('#openLog'), `更新日志 · v${ver}`);
  const key = f => page.locator(`#keypad [data-face="${f}"]`).click();
  const dealer = u => page.locator(`#dealerRow [data-up="${u}"]`).click();
  const stats = async () => [await txt('#rc'), await txt('#dealt'), await txt('#decks'), await txt('#tc')];

  check('初始', await stats(), ['0', '0', '6.0', '0.0']);
  check('初始下注', await txt('#bet1'), '1手 × 50M');

  // 计数按钮
  await page.click('[data-count="1"]');
  await page.click('[data-count="1"]');
  await page.click('[data-count="0"]');
  await page.click('[data-count="-1"]');
  check('计数按钮', await stats(), ['+1', '4', '5.9', '+0.2']);
  await page.click('#undo');
  check('撤销一次', await stats(), ['+2', '3', '5.9', '+0.3']);
  await page.click('#undo'); await page.click('#undo');
  check('连续撤销', await stats(), ['+1', '1', '6.0', '+0.2']);
  await page.click('#undo');
  check('撤销到底', await stats(), ['0', '0', '6.0', '0.0']);

  // 打一手：庄家 10，我 10+6 → TC0 时 16对10 偏离停
  await dealer(10);
  await key('K'); await key('6');
  check('手牌计数联动', await stats(), ['−1', '3', '5.9', '−0.2']);
  check('手牌信息', await txt('#handInfo'), '硬 16');
  check('16对10 @−0.2 要牌', await txt('#act'), '要牌');
  check('无偏离标记', await page.locator('#devWrap .dev').count(), 0);
  check('TC ≤ −1 才换桌提示', await page.locator('#bet.alarm').count(), 0);

  // 其他牌模式：加两张小牌，只计数不进手牌 → RC +1, TC +0.2 → 16对10 偏离停牌
  await page.click('#modeOther');
  await key('3'); await key('4');
  check('其他牌模式不进手牌', await txt('#handInfo'), '硬 16');
  check('其他牌模式计数', await stats(), ['+1', '5', '5.9', '+0.2']);
  check('16对10 @+0.2 停牌', await txt('#act'), '停牌');
  check('偏离标记', await txt('#devWrap'), '偏离 · 真数 ≥ 0');
  await page.click('#modeHand');

  // 庄家改选：不多算张数
  await dealer(9);
  check('改选庄家', await stats(), ['+2', '5', '5.9', '+0.3']);
  check('16对9 要牌', await txt('#act'), '要牌');
  await dealer(9);
  check('取消庄家', await stats(), ['+2', '4', '5.9', '+0.3']);
  await page.click('#undo');
  check('撤销取消庄家', await txt('#act'), '要牌');

  // 下一局：清手牌/庄家，保留计数；撤销可恢复
  await page.click('#nextRound');
  check('下一局保留计数', await stats(), ['+2', '5', '5.9', '+0.3']);
  check('下一局清手牌', await txt('#handInfo'), '');
  await page.click('#undo');
  check('撤销下一局', await txt('#handInfo'), '硬 16');
  await page.click('#nextRound');

  // 分牌流程：8,8 vs 6
  await dealer(6);
  await key('8'); await key('8');
  check('88 分牌', await txt('#act'), '分牌');
  check('分牌按钮可见', await page.locator('#splitBtn:not(.hidden)').count(), 1);
  await page.click('#splitBtn');
  check('分牌后第1手', await txt('#handInfo'), '第1/2手 · 硬 8');
  await key('8');
  check('再成对可再分', await page.locator('#splitBtn:not(.hidden)').count(), 1);
  await page.click('#splitBtn');
  check('第3手', await txt('#handInfo'), '第1/3手 · 硬 8');
  await key('8');
  check('开满3手不能再分', await page.locator('#splitBtn:not(.hidden)').count(), 0);
  check('开满3手 88 对 6 停', await txt('#act'), '停牌');
  await page.click('#nextHandBtn');
  check('下一手', await txt('#handInfo'), '第2/3手 · 硬 8');
  await key('3');
  check('分牌后11对6加倍', await txt('#act'), '加倍');

  // 刷新不丢
  const before = await stats();
  await page.reload();
  check('刷新后计数保留', await stats(), before);
  check('刷新后手牌保留', await txt('#handInfo'), '第2/3手 · 硬 11');

  // 截图（建议界面）
  if (shotDir) await page.screenshot({ path: path.join(shotDir, 'ui-play.png') });

  // 保险：庄家 A，高真数
  await page.click('#nextRound');
  for (let i = 0; i < 20; i++) await page.click('[data-count="1"]');
  await dealer(11);
  check('保险显示', (await txt('#ins')).startsWith('买保险'), true);
  await key('6'); await key('5');
  check('11对A 偏离加倍', await txt('#act'), '加倍');
  check('高真数下注', (await txt('#bet1')).includes('手 ×'), true);

  // 负真数：换桌提示
  await page.click('#nextRound');
  for (let i = 0; i < 40; i++) await page.click('[data-count="-1"]');
  check('换桌提示', await txt('#bet1'), '⚠ 建议换桌重新洗牌');
  check('真数红色', await page.locator('#tc.tc-neg').count(), 1);
  if (shotDir) await page.screenshot({ path: path.join(shotDir, 'ui-negative.png') });

  // 单位金额
  await page.fill('#unitInput', '1亿');
  await page.click('#unitSave');
  check('单位金额', await txt('#bet2'), '若继续：1手 × 100M');

  // 洗牌：第一下不清零，第二下清零
  await page.click('#shuffle');
  check('洗牌第一下不清', (await stats())[1] !== '0', true);
  await page.click('#shuffle');
  check('洗牌二次确认清零', await stats(), ['0', '0', '6.0', '0.0']);
  check('洗牌保留单位', await page.inputValue('#unitInput'), '100M');

  // 单手上限：1单位 2亿 → 最高档 6–8 单位封顶到 1B
  await page.fill('#unitInput', '2亿');
  await page.click('#unitSave');
  check('封顶显示', (await txt('#tiers tr:last-child')).includes('1B（封顶）'), true);
  check('上限默认 1B', await page.inputValue('#capInput'), '1B');

  // 整靴检测：小牌点到 121 张 → 确定已洗牌
  check('检测条默认隐藏', await page.locator('#shoeAlert.hidden').count(), 1);
  for (let i = 0; i < 120; i++) await page.click('[data-count="1"]');
  check('120 张小牌不报警', await page.locator('#shoeAlert.hidden').count(), 1);
  await page.click('[data-count="1"]');
  check('121 张小牌报警', (await txt('#shoeAlert')).includes('小牌已超一靴上限'), true);
  check('整靴统计', (await txt('#shoeStat')).startsWith('已见 小牌 121/120'), true);
  if (shotDir) await page.screenshot({ path: path.join(shotDir, 'ui-shoe-alert.png') });
  await page.click('#undo');
  check('撤销后报警消失', await page.locator('#shoeAlert.hidden').count(), 1);
  // 庄家明牌改选也正确更新分类（2→K：小牌−1 大牌+1）
  await dealer(2); await dealer(10);
  check('改选庄家分类', (await txt('#shoeStat')).startsWith('已见 小牌 120/120 · 中牌 0/72 · 大牌 1/120'), true);
  await page.click('#shuffle'); await page.click('#shuffle');

  // 按钮尺寸 ≥ 48px
  const small = await page.$$eval('button', bs => bs.filter(b => b.offsetParent && b.getBoundingClientRect().height < 48).map(b => b.textContent));
  check('按钮高度 ≥ 48px', small, []);
  // 无横向滚动
  check('无横向溢出', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);

  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
