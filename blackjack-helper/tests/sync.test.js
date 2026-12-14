// Notion 同步测试：本地起一个服务器，/api/notion 跑真实的 api/notion.js，
// 它调用的 Notion API 换成内存里的假 Notion。页面用 Playwright 真点。
// 运行：NODE_PATH=$(npm root -g) node blackjack-helper/tests/sync.test.js
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const handler = require('../api/notion.js');

let pass = 0, fail = 0;
function check(name, got, want) {
  if (JSON.stringify(got) === JSON.stringify(want)) pass++;
  else { fail++; console.log(`FAIL  ${name}\n      got  ${JSON.stringify(got)}\n      want ${JSON.stringify(want)}`); }
}

// ---------- 假 Notion ----------
const TOKEN = 'ntn_' + 'a'.repeat(40);
const DB = '435654a28f7081f398a3c3390757f0b0';
const notion = { pages: [], down: false, calls: [] };
const realFetch = global.fetch;
global.fetch = async (url, opt) => {
  if (!String(url).startsWith('https://api.notion.com/v1')) return realFetch(url, opt);
  const p = String(url).slice('https://api.notion.com/v1'.length);
  notion.calls.push(opt.method + ' ' + p);
  const reply = (status, j) => ({ ok: status < 300, status, json: async () => j });
  if (notion.down) return reply(503, { message: 'service unavailable' });
  if (opt.headers.Authorization !== 'Bearer ' + TOKEN) return reply(401, { message: 'API token is invalid.' });
  if (opt.headers['Notion-Version'] !== '2022-06-28') return reply(400, { message: 'bad version' });
  if (opt.method === 'GET' && p === '/databases/' + DB) return reply(200, { title: [{ plain_text: '21点战绩' }] });
  if (opt.method === 'GET') return reply(404, { message: 'Could not find database' });
  const body = JSON.parse(opt.body);
  if (opt.method === 'POST' && p === '/pages') {
    if (body.parent.database_id !== DB) return reply(404, { message: 'Could not find database' });
    const page = { id: 'page-' + (notion.pages.length + 1), props: body.properties, archived: false };
    notion.pages.push(page);
    return reply(200, { id: page.id });
  }
  const m = p.match(/^\/pages\/(.+)$/);
  if (opt.method === 'PATCH' && m) {
    const page = notion.pages.find(x => x.id.replace(/-/g, '') === m[1]);
    if (!page) return reply(404, { message: 'not found' });
    page.archived = !!body.archived;
    return reply(200, { id: page.id });
  }
  return reply(400, { message: 'unexpected ' + opt.method + ' ' + p });
};
// 假 Notion 的页面 ID 不是 32 位十六进制：转成可识别的样子
let seq = 0;
const hexId = () => (++seq).toString(16).padStart(32, '0');
const origPush = notion.pages.push.bind(notion.pages);
notion.pages.push = page => { page.id = hexId(); return origPush(page); };
const live = () => notion.pages.filter(p => !p.archived);
const plain = (props, k) => {
  const v = props[k];
  if (!v) return undefined;
  if (v.title) return v.title.map(t => t.text.content).join('');
  if (v.rich_text) return v.rich_text.map(t => t.text.content).join('');
  if (v.select) return v.select.name;
  if ('number' in v) return v.number;
  if (v.date) return v.date.start;
};

// ---------- 本地服务器 ----------
const indexHtml = fs.readFileSync(path.join(__dirname, '..', 'index.html'));
const server = http.createServer((req, res) => {
  if (req.url.startsWith('/api/notion')) {
    let raw = '';
    req.on('data', c => { raw += c; });
    req.on('end', () => {
      try { req.body = JSON.parse(raw); } catch (e) { req.body = raw; }
      const out = {
        statusCode: 200,
        setHeader: (k, v) => res.setHeader(k, v),
        status(c) { this.statusCode = c; return this; },
        json(j) { res.writeHead(this.statusCode, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(j)); }
      };
      handler(req, out);
    });
    return;
  }
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(indexHtml);
});

(async () => {
  // ---------- 函数本身 ----------
  check('解析数据库链接', handler.notionId('https://www.notion.so/ws/21-435654a28f7081f398a3c3390757f0b0?v=1'), DB);
  check('中文标题链接', handler.notionId('https://www.notion.so/21点战绩-' + '435654a28f7081f398a3c3390757f0b0'), DB);
  check('纯 ID', handler.notionId(DB.toUpperCase()), DB);
  check('没有 ID', handler.notionId('https://www.notion.so/abc'), null);
  check('解析带横线的 ID', handler.notionId('435654a2-8f70-81f3-98a3-c3390757f0b0'), DB);
  const pr = handler.properties({ title: '赢 +50M', o: 'W', net: 5e7, stake: 5e7, hands: 1, tc: 1.2, cum: 5e7,
    strat: '原定档位, 加注', detail: '庄 10 7 = 17', device: 'iPhone', t: '2026-12-13T21:05:00+01:00' });
  check('字段映射', [plain(pr, '局'), plain(pr, '结果'), plain(pr, '盈亏'), plain(pr, '策略'), plain(pr, '时间'), plain(pr, '设备')],
    ['赢 +50M', '赢', 5e7, '原定档位  加注', '2026-12-13T21:05:00+01:00', 'iPhone']);
  check('坏时间不写', handler.properties({ t: 'nope' })['时间'], undefined);

  await new Promise(r => server.listen(0, r));
  const base = `http://127.0.0.1:${server.address().port}/`;
  const api = body => realFetch(base + 'api/notion', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    .then(async r => [r.status, await r.json()]);
  check('只接受 POST', (await realFetch(base + 'api/notion')).status, 405);
  check('令牌格式不对', (await api({ token: 'abc', db: DB }))[0], 400);
  check('数据库 ID 不对', (await api({ token: TOKEN, db: 'xyz' }))[0], 400);
  check('测试连接', (await api({ token: TOKEN, db: DB, test: true }))[1], { ok: true, status: 200, title: '21点战绩', message: '' });
  check('别的主机不转发', notion.calls.every(c => /^(GET|POST|PATCH) \//.test(c)), true);

  // ---------- 页面 ----------
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(base);
  await page.evaluate(() => { localStorage.clear(); localStorage.setItem('bj-helper-seen-version', APP_VERSION); localStorage.setItem('bj-helper-sync-feature', '1'); });
  await page.reload();
  const txt = sel => page.locator(sel).innerText();
  const key = f => page.locator(`#keypad [data-face="${f}"]`).click();
  const dlr = f => page.locator(`#dlrPad [data-face="${f}"]`).click();
  const until = async (name, fn, want, ms = 8000) => {
    const t0 = Date.now(); let got;
    while (Date.now() - t0 < ms) { got = await fn(); if (JSON.stringify(got) === JSON.stringify(want)) break; await page.waitForTimeout(100); }
    check(name, got, want);
  };
  const win = async () => { await dlr('10'); await key('10'); await key('9'); await dlr('7'); await page.click('#settle2'); };

  check('没连接时按钮', await txt('#openSync'), 'Notion 同步');
  // 没连接时先打一局：连接后要补传
  await win();
  check('没连接不发请求', notion.pages.length, 0);

  await page.click('#openSync');
  check('打开同步页', await page.locator('#paneSync').isVisible(), true);
  await page.fill('#syncToken', 'ntn_' + 'b'.repeat(40));
  await page.fill('#syncDb', 'https://www.notion.so/21-' + DB);
  await page.click('#syncSave');
  await until('令牌不对', async () => (await txt('#syncStatus')).includes('令牌不对'), true);
  await page.fill('#syncToken', TOKEN);
  await page.fill('#syncDb', 'https://www.notion.so/' + 'f'.repeat(32));
  await page.click('#syncSave');
  await until('数据库没连接集成', async () => (await txt('#syncStatus')).includes('「连接」'), true);
  await page.fill('#syncDb', 'https://www.notion.so/21-' + DB + '?v=abc');
  await page.click('#syncSave');
  await until('连接成功并补传之前那局', async () => [live().length, (await txt('#syncStatus')).startsWith('已连接「21点战绩」')], [1, true]);
  check('密钥框清空', await page.inputValue('#syncToken'), '');
  await page.click('#sheetClose');
  await until('按钮显示已同步', () => txt('#openSync'), 'Notion 已同步');

  const p1 = live()[0].props;
  check('第一局内容', [plain(p1, '局'), plain(p1, '结果'), plain(p1, '盈亏'), plain(p1, '每手本金'), plain(p1, '手数'), plain(p1, '累计盈亏'), plain(p1, '策略'), plain(p1, '设备')],
    ['赢 +50M', '赢', 5e7, 5e7, 1, 5e7, 'Hi-Lo 1–12 梯度', '电脑']);
  check('明细', plain(p1, '明细'), '庄 10 7 = 17 · 我 10 9 赢 +50M');
  check('时间带时区', /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d[+-]\d\d:\d\d$/.test(plain(p1, '时间')), true);

  // 第二局：输；撤销这局 → Notion 里那一行删掉
  await dlr('10'); await key('10'); await key('6'); await dlr('8'); await page.click('#settle2');
  await until('第二局同步', () => live().length, 2);
  check('第二局累计', plain(live()[1].props, '累计盈亏'), 0);
  await page.click('#undo');
  await until('撤销后 Notion 删掉那一行', () => [live().length, notion.pages.length], [1, 2]);
  await page.click('#settle2');
  await until('再结算一次重新写入', () => live().length, 2);

  // 刷新页面不重复写
  await page.reload();
  await page.waitForTimeout(1500);
  check('刷新不重复', live().length, 2);

  // Notion 挂了：排队，恢复后补上
  notion.down = true;
  await win();
  await until('失败时按钮提示', () => txt('#openSync'), 'Notion 未同步 1');
  notion.down = false;
  await page.click('#openSync');
  await page.click('#syncNow');
  await until('点「立即同步」补上', () => live().length, 3);
  await page.click('#sheetClose');

  // 清空战绩：没同步的局先放进发件箱，照样写进 Notion；已同步的保留
  notion.down = true;
  await win();
  await page.waitForTimeout(1600);
  await page.click('#resetStats'); await page.click('#resetStats');
  check('本机战绩清空', (await txt('#session')).startsWith('还没有战绩'), true);
  notion.down = false;
  await page.click('#openSync'); await page.click('#syncNow');
  await until('清空前没同步的那局也写进去', () => [live().length, notion.pages.filter(p => p.archived).length], [4, 1]);
  await until('发件箱清空', () => page.evaluate(() => JSON.parse(localStorage.getItem('bj-helper-notion')).out.length), 0);

  // 发送途中撤销：写进去的那一行随后删掉
  await page.click('#sheetClose');
  await win();
  await page.waitForTimeout(1250);       // 同步请求已发出
  await page.click('#undo');
  await until('途中撤销也会删掉', () => live().length, 4);

  // 断开
  await page.click('#openSync'); await page.click('#syncDisconnect');
  check('断开后', [await txt('#openSync'), await page.evaluate(() => JSON.parse(localStorage.getItem('bj-helper-notion')).token)], ['Notion 同步', '']);
  const n0 = notion.pages.length;
  await page.click('#sheetClose');
  await win();
  await page.waitForTimeout(1600);
  check('断开后不再发送', notion.pages.length, n0);
  check('同步页按钮 ≥ 44px', await page.$$eval('.syncbtns button, .syncform input', els => els.every(e => e.getBoundingClientRect().height >= 44 || e.offsetParent === null)), true);
  check('页面没有报错', errors, []);

  await browser.close();
  server.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
