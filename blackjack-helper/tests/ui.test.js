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
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(url);
  await page.evaluate(() => localStorage.clear());
  await page.reload();

  const txt = sel => page.locator(sel).innerText();
  const visible = sel => page.locator(sel).isVisible();
  const disabled = sel => page.locator(sel).isDisabled();
  const shot = async name => { if (shotDir) await page.screenshot({ path: path.join(shotDir, name), fullPage: true }); };

  // ---------- 版本 / 功能介绍 / 更新日志 ----------
  const ver = await page.evaluate(() => APP_VERSION);
  check('首次使用打开功能介绍', await visible('#paneIntro'), true);
  check('首次使用无更新横幅', await visible('#updBanner'), false);
  await page.click('#sheetClose');
  check('关闭功能介绍', await visible('#sheet'), false);
  await page.click('[data-count="1"]'); await page.click('#undo'); // 产生数据
  await page.reload();
  check('看过后不再弹出', await visible('#sheet'), false);
  check('同版本无横幅', await visible('#updBanner'), false);
  await page.evaluate(() => localStorage.setItem('bj-helper-seen-version', '1.3.0'));
  await page.reload();
  check('旧版本用户看到更新横幅', await visible('#updBanner'), true);
  check('横幅版本号', await txt('#updOpen'), `已更新到 v${ver} · 查看新内容`);
  await page.click('#updOpen');
  check('横幅打开更新日志', await visible('#paneLog'), true);
  check('日志最新版本在最前', (await txt('#paneLog h3:first-of-type')).startsWith('v' + ver), true);
  await page.click('#tabIntro');
  check('切到功能介绍', await visible('#paneIntro'), true);
  check('功能介绍讲到下注策略', (await txt('#paneIntro')).includes('半凯利'), true);
  await page.click('#sheetClose');
  await page.reload();
  check('看过更新后横幅消失', await visible('#updBanner'), false);
  check('版本号按钮', await txt('#openLog'), `更新日志 v${ver}`);
  check('Notion 同步挂起：入口隐藏', [await visible('#openSync'), await visible('#tabSync')], [false, false]);

  const key = f => page.locator(`#keypad [data-face="${f}"]`).click();
  // 庄家区是同一排 A–K 键：第一张是明牌，之后是底牌、补牌
  const dlr = f => page.locator(`#dlrPad [data-face="${f}"]`).click();
  const up = u => dlr(u === 11 ? 'A' : String(u));
  const dChips = () => page.$$eval('#dealerLine .chip', els => els.map(e => e.textContent + (e.classList.contains('up') ? '*' : '')));
  const stats = async () => [await txt('#rc'), await txt('#dealt'), await txt('#decks'), await txt('#tc')];
  const handTexts = () => page.$$eval('#hands .hbox .ht', els => els.map(e => e.textContent));

  // ---------- 计数器 ----------
  check('初始', await stats(), ['0', '0', '6.0', '0.0']);
  check('初始下注', await txt('#bet1'), '下注 50M');
  check('初始建议', await txt('#act'), '选庄家明牌，再点你的牌');
  check('初始结算键不可点', [await disabled('#settle2'), await visible('#settleBtn')], [true, false]);
  await page.click('[data-count="1"]');
  await page.click('[data-count="1"]');
  await page.click('[data-count="0"]');
  await page.click('[data-count="-1"]');
  check('计数按钮', await stats(), ['+1', '4', '5.9', '+0.2']);
  await page.click('#undo'); await page.click('#undo'); await page.click('#undo'); await page.click('#undo');
  check('撤销到底', await stats(), ['0', '0', '6.0', '0.0']);
  check('撤销按钮变灰', await disabled('#undo'), true);

  // ---------- 一局：庄家 10，我 10+6 → 要牌，补 5 → 21；庄家底牌 7 → 17 停 ----------
  check('庄家键 A 到 K 共 13 个', await page.$$eval('#dlrPad button', bs => bs.map(b => b.textContent).join(' ')), 'A 2 3 4 5 6 7 8 9 10 J Q K');
  check('庄家提示：下一张明牌', await txt('#dNext'), '下一张：明牌');
  await up(10);
  check('第一张是明牌', await dChips(), ['10*']);
  check('庄家提示：下一张底牌', await txt('#dNext'), '下一张：底牌');
  check('选明牌后提示点牌', await txt('#act'), '点你的两张牌');
  await key('10'); await key('6');
  check('16 对 10 真数<0 要牌', await txt('#act'), '要牌');
  check('自动计数', await stats(), ['−1', '3', '5.9', '−0.2']);
  check('手牌点数', await handTexts(), ['硬 16']);
  check('结果等待庄家', await txt('#rwait'), '录入庄家底牌和补牌后自动结算');
  check('没打完时结算键写「下一局」', await txt('#settle2'), '下一局');
  await key('5');
  check('21 点停牌', await txt('#act'), '停牌');
  check('三张牌不能加倍', await disabled('#dblBtn'), true);
  await dlr('7');
  check('第二张是底牌', await dChips(), ['10*', '7']);
  check('庄家点数', await txt('#dealerLine .dtotal'), '= 17 停');
  check('庄家停牌提示（手机简写）', await txt('#dNext'), '庄家已停');
  check('庄家停牌后键仍可点', await page.$$eval('#dlrPad button', bs => bs.some(b => b.disabled)), false);
  check('庄家行动时建议区', await txt('#act'), '庄家行动中 · 看本局结果');
  check('每手结果', await page.$$eval('#rlines li span', els => els.map(e => e.textContent)), ['第1手 21 vs 庄家 17', '赢 +50M']);
  check('本局合计', await txt('#rnet'), '本局 +50M');
  check('手牌框标记赢', await txt('#hands .hbox .hh span:last-child'), '赢');
  check('结算键可点', await txt('#settle2'), '结算下一局');
  await shot('ui-result.png');
  await page.click('#settle2');
  check('结算后进战绩', (await txt('#session')).startsWith('战绩 1 局 · 胜 1 负 0 平 0 · 累计 +50M · 本金 5.05B'), true);
  check('结算后清空本局', [await dChips(), await txt('#dNext'), await handTexts(), await txt('#rnet')], [[], '下一张：明牌', ['点下方牌键'], '']);
  check('结算后计数保留（10 10 6 5 7）', await stats(), ['0', '5', '5.9', '0.0']);
  await page.click('#undo');
  check('撤销结算 → 战绩回退', (await txt('#session')).startsWith('还没有战绩'), true);
  check('撤销结算 → 本局恢复', await txt('#rnet'), '本局 +50M');
  await page.click('#settle2');

  // ---------- 分牌 + 加倍：庄家 6，我 8 8 ----------
  await up(6); await key('8'); await key('8');
  check('88 对 6 分牌', await txt('#act'), '分牌');
  check('分牌按钮高亮', await page.locator('#splitBtn.hot').count(), 1);
  await page.click('#splitBtn');
  check('分成两手', await handTexts(), ['硬 8', '硬 8']);
  check('当前第 1 手', await txt('#handInfo'), '正在录第 1 手');
  await key('3');
  check('11 对 6 加倍', await txt('#act'), '加倍');
  await page.click('#dblBtn');
  check('加倍标记', await page.locator('#hands .hbox').first().locator('.tag').allInnerTexts(), ['分', '加倍']);
  await key('9');
  check('加倍补牌后自动跳到第 2 手', await txt('#handInfo'), '正在录第 2 手');
  await key('K');
  check('第 2 手 18 停', await txt('#act'), '停牌');
  check('已分过牌：第 2 手不能再分', await disabled('#splitBtn'), true);
  await dlr('10');
  check('庄家提示：下一张补牌', await txt('#dNext'), '下一张：补牌');
  await dlr('Q');
  check('庄家 J/Q/K 照原样显示', await dChips(), ['6*', '10', 'Q']);
  check('庄家爆牌', await txt('#dealerLine .dtotal'), '= 26 爆');
  check('分牌加倍结果', await page.$$eval('#rlines li span:last-child', els => els.map(e => e.textContent)), ['赢 +100M', '赢 +50M']);
  check('合计', await txt('#rnet'), '本局 +150M');
  await shot('ui-split.png');
  await page.click('#settle2');
  check('战绩 2 局', (await txt('#session')).startsWith('战绩 2 局 · 胜 2 负 0 平 0 · 累计 +200M'), true);

  // ---------- 只能分一次牌、点手牌框切换 ----------
  await up(5); await key('8'); await key('8');
  await page.click('#splitBtn');
  await key('8');
  check('分过一次不能再分', [await disabled('#splitBtn'), await txt('#act'), await handTexts()], [true, '停牌', ['硬 16', '硬 8']]);
  await page.locator('#hands .hbox').nth(1).click();
  await key('A');
  check('第 2 手软 19', (await handTexts())[1], '软 19');
  await page.locator('#hands .hbox').first().click();
  check('点框切回第 1 手', await txt('#handInfo'), '正在录第 1 手');
  check('16 对 5 停', await txt('#act'), '停牌');
  check('没有多开一手按钮', await page.locator('#addHandBtn').count(), 0);
  await page.click('#settle2'); // 没打完：不记战绩
  check('没打完的局不记战绩', (await txt('#session')).startsWith('战绩 2 局'), true);

  // ---------- 保险 ----------
  check('明牌不是 A 不能买保险', await disabled('#insBtn'), true);
  await up(11);
  check('明牌 A', await dChips(), ['A*']);
  check('明牌 A 可买保险', await disabled('#insBtn'), false);
  check('真数 < +3 不买', await txt('#ins'), '不买保险（真数 < +3）');
  await key('10'); await key('9');
  await page.click('#insBtn');
  check('已买保险', (await txt('#insBtn')).startsWith('已买保险'), true);
  await dlr('K');
  check('庄家 BJ', await txt('#dealerLine .dtotal'), '= Blackjack');
  check('保险赔 2:1 抵消主注', await page.$$eval('#rlines li span:last-child', els => els.map(e => e.textContent)), ['输 −50M', '+50M']);
  check('保险局合计 0', await txt('#rnet'), '本局 0');
  await page.click('#settle2');
  check('平局进战绩', (await txt('#session')).startsWith('战绩 3 局 · 胜 2 负 0 平 1'), true);

  // ---------- 打法选择：16 对 10 真数 ≥ +1.5 偏离停牌 ----------
  await page.click('#shuffle'); await page.click('#shuffle');
  check('洗牌只清计数', [await stats(), (await txt('#session')).startsWith('战绩 3 局')], [['0', '0', '6.0', '0.0'], true]);
  for (let i = 0; i < 10; i++) await page.click('[data-count="1"]');
  await up(10); await key('10'); await key('6');
  check('偏离：16 对 10 停', [await txt('#tc'), await txt('#act')], ['+1.6', '停牌']);
  check('偏离标记', await txt('#devWrap'), '偏离 · 真数 ≥ +1.5');
  await page.selectOption('#playStrat', 'basic');
  check('仅基本策略：要牌', await txt('#act'), '要牌');
  check('仅基本策略无偏离标记', await txt('#devWrap'), '');
  await page.selectOption('#playStrat', 'dev');
  await page.click('#settle2');
  // 回到后面下注测试需要的计数：流水 +2、已发 6 张
  await page.click('#shuffle'); await page.click('#shuffle');
  for (const v of ['1', '1', '1', '-1', '-1', '1']) await page.click(`[data-count="${v}"]`);
  check('计数回到流水 +2', (await stats()).slice(0, 2), ['+2', '6']);

  // ---------- 下注策略 ----------
  check('默认 1–12 梯度', await page.inputValue('#betStrat'), 'ramp');
  check('下拉第一个是 1–12 梯度', await page.$eval('#betStrat option', o => o.value), 'ramp');
  await page.selectOption('#betStrat', 'tiers');
  check('原定档位表', await page.$$eval('#ramp span', els => els.length), 5);
  await page.selectOption('#betStrat', 'ramp');
  check('1–12 梯度说明', (await txt('#stratNote')).includes('最高 12 单位'), true);
  check('1–12 梯度 6 档', await page.$$eval('#ramp span', els => els.length), 6);
  check('1–12 梯度下注', await txt('#bet1'), '下注 50M');
  await page.selectOption('#betStrat', 'wong');
  check('跳入跳出 真数<+1 观望', await txt('#bet1'), '本局观望 · 不下注');
  check('观望档高亮', await txt('#ramp .cur'), '< +1 观望');
  for (let i = 0; i < 12; i++) await page.click('[data-count="1"]');
  check('真数升到 +2.5：本局已锁定，下一局进场 2 单位', [await txt('#tc'), await txt('#bet1'), await txt('#bet2')],
    ['+2.5', '本局观望 · 不下注', '下一局 100M']);
  await page.selectOption('#betStrat', 'kelly');
  check('半凯利说明', (await txt('#stratNote')).includes('半凯利'), true);
  check('半凯利 本金 100 单位 提醒', (await txt('#stratNote')).includes('本金只有约'), true);
  await page.selectOption('#betStrat', 'martingale');
  check('加码法风险提示', (await txt('#stratNote')).includes('加码法不改变庄家优势'), true);
  check('马丁：从选它之后才开始算 → 1 单位', await txt('#bet1'), '下注 50M');
  // 输一局 → 2 单位
  await up(10); await key('10'); await key('7'); await dlr('10');
  check('输一局', await txt('#rnet'), '本局 −50M');
  await page.click('#settle2');
  check('马丁：输了翻倍', await txt('#bet1'), '下注 100M');
  check('马丁注额进下一局每手', await page.inputValue('#stakeInput'), '100M');
  await page.selectOption('#betStrat', 'tiers');

  // ---------- 金额设置 ----------
  await page.fill('#unitInput', '');
  await page.type('#unitInput', '1亿');
  await page.press('#unitInput', 'Enter');
  check('1 单位改成 1 亿', await page.inputValue('#unitInput'), '100M');
  await page.fill('#capInput', '');
  await page.type('#capInput', '120M');
  await page.press('#capInput', 'Enter');
  check('上限封顶提示', (await txt('#bet2')).includes('已封顶'), true);
  await page.fill('#capInput', ''); await page.type('#capInput', '1B'); await page.press('#capInput', 'Enter');
  await page.fill('#bankInput', ''); await page.type('#bankInput', '10B'); await page.press('#bankInput', 'Enter');
  check('初始本金 10B + 累计 150M', (await txt('#session')).includes('累计 +150M · 本金 10.15B'), true);
  await page.fill('#unitInput', ''); await page.type('#unitInput', 'abc'); await page.press('#unitInput', 'Enter');
  check('非法金额不改', await page.inputValue('#unitInput'), '100M');
  // 每手本金可改
  await up(6); await key('10'); await key('10');
  await page.fill('#stakeInput', ''); await page.type('#stakeInput', '300M'); await page.press('#stakeInput', 'Enter');
  await dlr('10'); await dlr('7');
  check('按改过的每手本金结算', await txt('#rnet'), '本局 +300M');
  await page.click('#settle2');

  // ---------- 刷新保留 / 清空战绩 ----------
  const before = [await stats(), await txt('#session'), await page.inputValue('#unitInput')];
  await page.reload();
  check('刷新后全部保留', [await stats(), await txt('#session'), await page.inputValue('#unitInput')], before);
  await page.click('#resetStats');
  check('清空战绩要点两下', (await txt('#session')).startsWith('战绩'), true);
  await page.click('#resetStats');
  check('清空战绩', (await txt('#session')).startsWith('还没有战绩'), true);

  // ---------- 整靴检测 ----------
  await page.click('#shuffle'); await page.click('#shuffle');
  check('检测条默认隐藏', await page.locator('#shoeAlert.hidden').count(), 1);
  for (let i = 0; i < 120; i++) await page.click('[data-count="1"]');
  check('120 张小牌不报警', await page.locator('#shoeAlert.hidden').count(), 1);
  await page.click('[data-count="1"]');
  check('121 张小牌报警', (await txt('#shoeAlert')).includes('小牌已超一靴上限'), true);
  check('整靴统计', (await txt('#shoeStat')).startsWith('已见 小牌 121/120'), true);
  await shot('ui-shoe-alert.png');
  await page.click('#undo');
  check('撤销后报警消失', await page.locator('#shoeAlert.hidden').count(), 1);
  await up(2); await page.click('#undo'); await up(10);
  check('明牌点错撤销重点，分类正确', (await txt('#shoeStat')).startsWith('已见 小牌 120/120 · 中牌 0/72 · 大牌 1/120'), true);
  await page.click('#shuffle'); await page.click('#shuffle');

  // ================= v2.2 回归测试 =================
  const logLen = () => page.evaluate(() => JSON.parse(localStorage.getItem('bj-helper-v2')).log.length);
  const session = async () => (await txt('#session')).split(' · ')[0];
  await page.fill('#unitInput', ''); await page.type('#unitInput', '50M'); await page.press('#unitInput', 'Enter');
  await page.click('#shuffle'); await page.click('#shuffle');
  // 本局下注在开局时锁定：之后记到的牌只影响「下一局」
  for (let i = 0; i < 11; i++) await page.click('[data-count="1"]');
  check('真数 +1.9 下注 1 手', [await txt('#tc'), await txt('#bet1')], ['+1.9', '下注 50M']);
  await page.click('[data-count="1"]');
  check('记到别人的牌后本局下注不变', [await txt('#tc'), await txt('#bet1'), await txt('#bet2')], ['+2.1', '下注 50M', '下一局 75M']);
  await up(10); await key('10'); await key('9'); await dlr('7');
  check('按锁定的 50M 结算', [await page.inputValue('#stakeInput'), await txt('#rnet')], ['50M', '本局 +50M']);
  await page.click('#settle2');
  const s0 = await session();
  // 庄家停牌后直接点下一局的明牌：自动结算 + 开新局，一次撤销退回
  await up(6); await key('10'); await key('10'); await dlr('10'); await dlr('K');
  check('庄家爆牌', await txt('#dealerLine .dtotal'), '= 26 爆');
  const d0 = (await stats())[1];
  await dlr('5');
  check('停牌后点庄家键 = 下一局明牌', [await dChips(), (await stats())[1]], [['5*'], String(+d0 + 1)]);
  check('上一局自动结算进战绩', [await session() !== s0, (await txt('#toast')).startsWith('上一局已自动结算 +')], [true, true]);
  await page.click('#undo');
  check('撤销一次回到上一局', [await dChips(), await txt('#rnet'), await session(), (await stats())[1]], [['6*', '10', 'K'], '本局 +50M', s0, d0]);
  await dlr('5');
  // 庄家停牌后点我的牌：也是下一局
  await key('10'); await key('7'); await dlr('10'); await dlr('Q');
  const s1 = await session();
  await key('9');
  check('停牌后点我的牌 = 下一局第一张', [await handTexts(), await dChips()], [['硬 9'], []]);
  check('我的牌也自动结算', await session() !== s1, true);
  // v2.3 保护：先录完庄家、回头补自己的牌，仍算本局
  await dlr('10'); await dlr('8');
  const d2 = +(await stats())[1];
  await key('5');
  check('庄家已停但我只有 1 张：仍是本局', [await handTexts(), await dChips(), +(await stats())[1]], [['硬 14'], ['10*', '8'], d2 + 1]);
  await key('4');
  check('14 对 10 建议要牌：补到本局', [await handTexts(), await dChips(), +(await stats())[1]], [['硬 18'], ['10*', '8'], d2 + 2]);
  check('补到本局的提示条', [(await txt('#toast span')).includes('补到本局'), await txt('#toast button')], [true, '改为下一局']);
  await page.click('#toast button');
  check('「改为下一局」', [await handTexts(), await dChips(), +(await stats())[1], await txt('#toast button')], [['硬 4'], [], d2 + 2, '补到本局']);
  await page.click('#toast button');
  check('「补到本局」换回来', [await handTexts(), await dChips(), +(await stats())[1]], [['硬 18'], ['10*', '8'], d2 + 2]);
  const sPush = await session();
  await key('2');
  check('18 该停了：这张算下一局', [await handTexts(), await dChips(), await txt('#toast button')], [['硬 2'], [], '补到本局']);
  await page.click('#undo');
  check('撤销一次回到本局', [await handTexts(), await dChips(), +(await stats())[1], await session()], [['硬 18'], ['10*', '8'], d2 + 2, sPush]);
  // ================= v2.5.1 回归测试 =================
  await page.click('#settle2');
  // 提示条是小条，不挡牌键；紧接着点下一张牌能点到，提示条随之收起
  await dlr('10'); await key('10'); await key('9'); await dlr('8');
  await key('5');
  const tb = await page.evaluate(() => {
    const t = document.getElementById('toast'), r = t.getBoundingClientRect();
    const k = document.querySelector('#keypad [data-face="8"]').getBoundingClientRect();
    const hit = document.elementFromPoint(k.left + k.width / 2, k.top + k.height / 2);
    return { h: r.height <= 80, font: parseFloat(getComputedStyle(t.querySelector('span')).fontSize) <= 16,
             keyFree: hit && hit.dataset && hit.dataset.face === '8' };
  });
  check('带按钮的提示条是小条、不挡牌键', tb, { h: true, font: true, keyFree: true });
  const d3 = +(await stats())[1];
  await page.locator('#keypad [data-face="8"]').click({ timeout: 1500 });
  check('紧接着点牌不被提示条挡住', [await handTexts(), +(await stats())[1], await visible('#toast')], [['硬 13'], d3 + 1, false]);
  await page.click('#settle2');
  // 提示条出来后做了别的操作：提示条收起，按钮不会去撤销别的步骤
  await dlr('10'); await key('10'); await key('4'); await dlr('8');
  await key('5');
  check('14 对 10 补到本局', [await handTexts(), await txt('#toast button')], [['硬 19'], '改为下一局']);
  const rc4 = +(await stats())[0];
  await page.evaluate(() => { window.__oldBtn = document.querySelector('#toast button'); });
  await page.click('[data-count="1"]');
  check('做了别的操作后提示条收起', [await visible('#toast'), +(await stats())[0], await handTexts()], [false, rc4 + 1, ['硬 19']]);
  await page.evaluate(() => window.__oldBtn.click());
  check('旧按钮不会撤销别的步骤', [+(await stats())[0], await handTexts(), await txt('#toast')], [rc4 + 1, ['硬 19'], '已经有新的操作，这个按钮不再生效']);
  await page.click('#settle2');
  // 庄家 Blackjack：下一张牌一律算下一局
  await dlr('A'); await key('10'); await key('6'); await dlr('K');
  await key('9');
  check('庄家 BJ 后的牌算下一局', [await handTexts(), await dChips()], [['硬 9'], []]);
  await page.click('#settle2');
  // A7 对 6 停牌（能加倍才加倍）：下一张算下一局
  await dlr('6'); await key('A'); await key('7'); await dlr('10'); await dlr('K');
  await key('3');
  check('软 18 停牌后的牌算下一局', [await handTexts(), await dChips()], [['硬 3'], []]);
  await page.click('#settle2');
  // 用庄家翻底牌之前的真数判断：16 对 10 真数 +1.6 停牌，翻出 K 后真数降到 +1.4 也不改
  await page.click('#shuffle'); await page.click('#shuffle');
  for (let i = 0; i < 10; i++) await page.click('[data-count="1"]');
  await dlr('10'); await key('10'); await key('6');
  check('16 对 10 真数 +1.6：停牌（偏离）', [await txt('#tc'), await txt('#act')], ['+1.6', '停牌']);
  await dlr('K');
  await key('3');
  check('按翻底牌前的真数判断，这张算下一局', [await handTexts(), await dChips()], [['硬 3'], []]);
  await page.click('#settle2'); await key('9');
  // 加倍拿到牌后：不再给「要牌」建议；再点牌只计数
  await up(6); await key('2');
  await page.click('#dblBtn'); await key('5');
  check('加倍完成', await txt('#act'), '加倍完成 · 等庄家');
  const d1 = (await stats())[1];
  await key('3');
  check('手牌结束后点牌只计数', [await handTexts(), (await stats())[1], (await txt('#toast')).includes('只计数')], [['硬 16'], String(+d1 + 1), true]);
  await page.click('#settle2');
  // 分 A：每手只发一张
  await up(5); await key('A'); await key('A');
  await page.click('#splitBtn');
  await key('6');
  check('分 A 拿到一张自动跳下一手', await txt('#handInfo'), '正在录第 2 手');
  await page.locator('#hands .hbox').first().click();
  check('分 A 只发一张', [await txt('#act'), await disabled('#dblBtn')], ['第1手 · 分 A 只发一张 · 等庄家', true]);
  await page.uncheck('#ruleSA1');
  check('关掉规则后 A6 对 5 加倍', [await txt('#act'), await disabled('#dblBtn')], ['加倍', false]);
  await page.check('#ruleSA1');
  // 改每手本金只记一条撤销
  const l0 = await logLen();
  await page.fill('#stakeInput', ''); await page.type('#stakeInput', '80M'); await page.press('#stakeInput', 'Enter');
  check('改每手本金只多一条记录', [await logLen() - l0, await page.inputValue('#stakeInput')], [1, '80M']);
  await page.fill('#stakeInput', ''); await page.type('#stakeInput', '80M'); await page.press('#stakeInput', 'Enter');
  check('值没变不记录', await logLen() - l0, 1);
  await page.click('#settle2');
  // 跳入跳出观望局不记战绩
  await page.click('#shuffle'); await page.click('#shuffle');
  check('洗牌后提示条有「恢复」', await txt('#toast button'), '恢复');
  const beforeShuffle = await page.evaluate(() => JSON.parse(localStorage.getItem('bj-helper-v2')).stash.log.length);
  check('洗牌只清计数', [(await stats())[1], await disabled('#undo')], ['0', true]);
  await page.click('#toast button');
  check('点「恢复」找回洗牌前计数', await logLen(), beforeShuffle);
  // 新牌靴里多按一次撤销，不会把旧牌靴的计数带回来
  await page.click('#shuffle'); await page.click('#shuffle');
  await page.click('[data-count="0"]'); await page.click('#undo');
  check('撤销到底不恢复旧牌靴（撤销键变灰）', [(await stats())[1], await disabled('#undo')], ['0', true]);
  await page.click('#shuffle'); await page.click('#shuffle');
  await page.selectOption('#betStrat', 'wong');
  const s2 = await session();
  await up(10); await key('10'); await key('9'); await dlr('7');
  check('观望局不计输赢', [await txt('#rnet'), (await txt('#settle2')) === '下一局'], ['观望局 · 不计输赢', true]);
  await page.click('#settle2');
  check('观望局不进战绩', await session(), s2);
  await page.selectOption('#betStrat', 'tiers');
  await page.click('#shuffle'); await page.click('#shuffle');

  // ---------- 布局 ----------
  const small = await page.$$eval('button', bs => bs.filter(b => b.offsetParent && b.getBoundingClientRect().height < 44).map(b => b.textContent));
  check('按钮高度 ≥ 44px', small, []);
  const keypadH = await page.$$eval('#keypad button', bs => Math.min(...bs.map(b => b.getBoundingClientRect().height)));
  check('牌键 ≥ 56px', keypadH >= 56, true);
  check('无横向溢出', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  await page.evaluate(() => scrollTo(0, 0));
  const order = await page.evaluate(() => ['header.counter', '.advice', '.dealer', '.player', '.result', '.strat']
    .map(s => document.querySelector(s).getBoundingClientRect().top));
  check('手机顺序：计数→建议→庄家→我的牌→结果→策略', order.every((t, i) => i === 0 || t > order[i - 1]), true);
  const rows = await page.$$eval('#dlrPad button', bs => new Set(bs.map(b => Math.round(b.getBoundingClientRect().top))).size);
  check('手机庄家键两排', rows, 2);
  check('计数器吸顶', await page.evaluate(() => getComputedStyle(document.querySelector('header.counter')).position), 'sticky');
  await page.evaluate(() => scrollTo(0, 0));
  await shot('ui-phone.png');

  // ---------- 从 v1 迁移 ----------
  await page.evaluate(() => {
    localStorage.clear();
    localStorage.setItem('bj-helper-seen-version', '1.3.0');
    localStorage.setItem('bj-helper-v1', JSON.stringify({ unit: 1e8, cap: 2e9,
      log: [{ d: 1, n: 1, c: [1, 0, 0] }, { d: 1, n: 1, c: [1, 0, 0] }, { d: -1, n: 1, c: [0, 0, 1] }, { d: 0, n: 1 }] }));
  });
  await page.reload();
  check('v1 计数迁移', await stats(), ['+1', '4', '5.9', '+0.2']);
  check('v1 金额迁移', [await page.inputValue('#unitInput'), await page.inputValue('#capInput')], ['100M', '2B']);
  check('v1 整靴分类迁移', (await txt('#shoeStat')).startsWith('已见 小牌 2/120 · 中牌 1/72 · 大牌 1/120'), true);
  check('v1 用户不弹功能介绍、看到更新横幅', [await visible('#sheet'), await visible('#updBanner')], [false, true]);
  await page.click('#undo');
  check('迁移的计数可一步撤销', await stats(), ['0', '0', '6.0', '0.0']);

  // ---------- 坏数据：逐项修复，不卡死 ----------
  await page.evaluate(() => {
    localStorage.setItem('bj-helper-seen-version', APP_VERSION);
    localStorage.setItem('bj-helper-v2', JSON.stringify({ log: [null, { d: 1, n: 1 }, { d: 'x', n: 1 }], round: { hands: [], cur: 5, dealer: 'bad' },
      hist: {}, unit: 'x', betStrat: 'nope' }));
  });
  await page.reload();
  check('坏数据：页面正常', [await visible('#fatal'), await stats(), (await txt('#session')).startsWith('还没有战绩')],
    [false, ['+1', '1', '6.0', '+0.2'], true]);
  check('坏数据：设置回默认', [await page.inputValue('#unitInput'), await page.inputValue('#betStrat')], ['50M', 'ramp']);
  await key('10');
  check('坏数据：能继续用', await handTexts(), ['硬 10']);
  await page.evaluate(() => {
    localStorage.setItem('bj-helper-v2', '{not json');
    localStorage.setItem('bj-helper-v1', JSON.stringify({ unit: 2e8, log: [{ d: 1, n: 1 }, { d: -1, n: -1 }] }));
  });
  await page.reload();
  check('v2 损坏时退回 v1 迁移（含 v1.0.0 取消记录的分类）', [await stats(), (await txt('#shoeStat')).startsWith('已见 小牌 0/120 · 中牌 0/72 · 大牌 0/120'),
    await page.inputValue('#unitInput')], [['0', '0', '6.0', '0.0'], true, '200M']);

  check('页面无报错', errors, []);
  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
