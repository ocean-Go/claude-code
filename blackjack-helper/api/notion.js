// 战绩同步到 Notion：浏览器不能直接调 Notion API（跨域），由这里转发。
// 不保存任何东西：Notion 令牌和数据库由页面每次带上，只转发到 api.notion.com。
// POST { token, db, test? , add?: [局], remove?: [pageId] }
//   test   → { ok, title, message }
//   否则   → { added: { 局id: pageId }, removed: [pageId], errors: [{ id, status, message }] }

const NOTION = 'https://api.notion.com/v1';
const VERSION = '2022-06-28';
const MAX_ADD = 10, MAX_REMOVE = 20;
const RESULT = { W: '赢', L: '输', P: '平' };

// 接受 ID、带横线的 UUID、或整条链接（notion.so/21点战绩-<32位ID>?v=…）：取路径末尾那段 ID，
// 标题里的「21」这类十六进制字符不能算进去
function notionId(s) {
  const str = String(s || '').trim().split(/[?#]/)[0];
  const uuid = str.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i);
  if (uuid) return uuid[0].replace(/-/g, '').toLowerCase();
  const all = str.match(/(?:^|[^0-9a-f])([0-9a-f]{32})(?![0-9a-f])/gi);
  return all ? all[all.length - 1].slice(-32).toLowerCase() : null;
}
const num = x => (typeof x === 'number' && isFinite(x) ? x : null);
const text = s => [{ type: 'text', text: { content: String(s).slice(0, 2000) } }];
const option = s => String(s).replace(/,/g, ' ').trim().slice(0, 100);

function properties(x) {
  const p = {
    '局': { title: text(x.title || '') },
    '盈亏': { number: num(x.net) },
    '每手本金': { number: num(x.stake) },
    '手数': { number: num(x.hands) },
    '真数': { number: num(x.tc) },
    '累计盈亏': { number: num(x.cum) },
    '明细': { rich_text: text(x.detail || '') },
    '设备': { rich_text: text(x.device || '') }
  };
  if (RESULT[x.o]) p['结果'] = { select: { name: RESULT[x.o] } };
  if (typeof x.strat === 'string' && option(x.strat)) p['策略'] = { select: { name: option(x.strat) } };
  if (typeof x.t === 'string' && !isNaN(Date.parse(x.t))) p['时间'] = { date: { start: x.t } };
  return p;
}

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return res.status(405).json({ message: '只接受 POST' }); }
  let b = req.body;
  if (typeof b === 'string') { try { b = JSON.parse(b); } catch (e) { b = null; } }
  if (!b || typeof b !== 'object') return res.status(400).json({ message: '请求格式不对' });
  const token = typeof b.token === 'string' ? b.token.trim() : '';
  const db = notionId(b.db);
  if (!/^(ntn_|secret_)[A-Za-z0-9]{20,}$/.test(token)) return res.status(400).json({ message: 'Notion 令牌格式不对（应以 ntn_ 或 secret_ 开头）' });
  if (!db) return res.status(400).json({ message: '数据库链接里找不到 32 位 ID' });

  const call = async (method, path, body) => {
    const r = await fetch(NOTION + path, {
      method,
      headers: { Authorization: 'Bearer ' + token, 'Notion-Version': VERSION, 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined
    });
    let j = {};
    try { j = await r.json(); } catch (e) {}
    return { ok: r.ok, status: r.status, j };
  };

  try {
    if (b.test) {
      const r = await call('GET', '/databases/' + db);
      const title = r.ok ? (r.j.title || []).map(t => t.plain_text).join('') : '';
      return res.status(200).json({ ok: r.ok, status: r.status, title, message: r.ok ? '' : r.j.message || '连接失败' });
    }
    const added = {}, removed = [], errors = [];
    let stop = false;
    for (const pid of (Array.isArray(b.remove) ? b.remove : []).slice(0, MAX_REMOVE)) {
      const id = notionId(pid);
      if (!id) { removed.push(pid); continue; }
      const r = await call('PATCH', '/pages/' + id, { archived: true });
      // 404：页面已经不在（或手动删过），也算删掉了
      if (r.ok || r.status === 404) removed.push(pid);
      else { errors.push({ id: pid, status: r.status, message: r.j.message || '' }); if (r.status === 401 || r.status === 429) { stop = true; break; } }
    }
    if (!stop) {
      for (const x of (Array.isArray(b.add) ? b.add : []).slice(0, MAX_ADD)) {
        if (!x || typeof x.id !== 'string') continue;
        const r = await call('POST', '/pages', { parent: { database_id: db }, properties: properties(x) });
        if (r.ok) added[x.id] = r.j.id;
        else { errors.push({ id: x.id, status: r.status, message: r.j.message || '' }); if (r.status === 401 || r.status === 404 || r.status === 429) break; }
      }
    }
    return res.status(200).json({ added, removed, errors });
  } catch (e) {
    return res.status(502).json({ message: '连不上 Notion：' + (e && e.message || e) });
  }
};

module.exports.properties = properties;
module.exports.notionId = notionId;
