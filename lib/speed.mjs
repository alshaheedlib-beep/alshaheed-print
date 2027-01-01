/* سجل سرعة الموقع: كم أخذت كل صفحة لتجهز جوّا السيرفر، وكم كان السيرفر كله مضغوط بنفس الدقيقة.
   - كل دقيقة بينحفظ سطر واحد (عدد الصفحات، المتوسط، أبطأ 5%، أبطأ صفحة، تأخير المعالج، ضغط السيرفر كله، الذاكرة).
   - بيضل 14 يوم وبعدين بينمسح لحاله. ما فيه أي معلومة عن الزوار (لا أرقام ولا أسماء).
   - ضغط السيرفر (load) هو ضغط الجهاز كله مع كل البرامج اللي عليه، مش بس الموقع — هيك بنعرف إذا البطء من برنامج ثاني. */
import os from 'node:os';
import { monitorEventLoopDelay } from 'node:perf_hooks';
import { db, all } from './db.mjs';

db.exec(`CREATE TABLE IF NOT EXISTS speed_log (
  ts INTEGER PRIMARY KEY,          -- بداية الدقيقة (ثواني يونكس)
  n INTEGER, avg_ms REAL, p95_ms REAL, max_ms REAL, slow_path TEXT,
  loop_ms REAL, load1 REAL, cpus INTEGER, rss_mb REAL, req_all INTEGER
)`);

const loop = monitorEventLoopDelay({ resolution: 20 });
loop.enable();
let pages = []; let slowest = { ms: 0, path: '' }; let reqAll = 0;

/** نادِ هاي مع بداية كل طلب؛ بتسجّل وقت الصفحات (HTML) لما الرد يخلص. */
export function track(req, res) {
  reqAll++;
  if (/^\/(admin|designer)(\/|$)/.test(String(req.url || ''))) return; // لوحة التحكم مش زوار
  const t0 = process.hrtime.bigint();
  res.on('finish', () => {
    const type = String(res.getHeader('Content-Type') || '');
    if (!/text\/html/.test(type) || res.statusCode >= 400) return;
    const ms = Number(process.hrtime.bigint() - t0) / 1e6;
    pages.push(ms);
    if (ms > slowest.ms) slowest = { ms, path: String(req.url || '').split('?')[0].slice(0, 120) };
  });
}

function flush() {
  const list = pages.sort((a, b) => a - b); const n = list.length;
  const ts = Math.floor(Date.now() / 60000) * 60 - 60;
  const row = {
    n, avg: n ? list.reduce((s, x) => s + x, 0) / n : null, p95: n ? list[Math.min(n - 1, Math.floor(n * 0.95))] : null,
    max: n ? list[n - 1] : null, path: n ? slowest.path : '',
    loop: loop.percentile(99) / 1e6, load1: os.loadavg()[0], cpus: os.cpus().length, rss: process.memoryUsage().rss / 1048576,
  };
  pages = []; slowest = { ms: 0, path: '' }; const ra = reqAll; reqAll = 0; loop.reset();
  try {
    db.prepare('INSERT OR REPLACE INTO speed_log(ts, n, avg_ms, p95_ms, max_ms, slow_path, loop_ms, load1, cpus, rss_mb, req_all) VALUES (?,?,?,?,?,?,?,?,?,?,?)')
      .run(ts, row.n, row.avg, row.p95, row.max, row.path, row.loop, row.load1, row.cpus, row.rss, ra);
    if (Math.random() < 0.02) db.prepare('DELETE FROM speed_log WHERE ts < ?').run(ts - 14 * 86400);
  } catch (e) { console.error('[speed]', e.message); }
}
setInterval(flush, 60000).unref();

/** ملخص لصفحة اللوحة: آخر ساعة، آخر 24 ساعة، وكل ساعة بآخر 48 ساعة. */
export function speedSummary() {
  const now = Math.floor(Date.now() / 1000);
  const sum = (from) => all(`SELECT SUM(n) n, SUM(avg_ms * n) / NULLIF(SUM(n), 0) avg, MAX(p95_ms) p95, MAX(max_ms) mx, AVG(load1) load, MAX(load1) lmax, MAX(loop_ms) loop, MAX(cpus) cpus FROM speed_log WHERE ts >= ?`, from)[0];
  const hours = all(`SELECT (ts / 3600) * 3600 h, SUM(n) n, SUM(avg_ms * n) / NULLIF(SUM(n), 0) avg, MAX(p95_ms) p95, MAX(max_ms) mx,
      AVG(load1) load, MAX(load1) lmax, MAX(loop_ms) loop, MAX(cpus) cpus, MAX(rss_mb) rss FROM speed_log WHERE ts >= ? GROUP BY h ORDER BY h DESC`, now - 48 * 3600);
  const slow = all(`SELECT ts, max_ms, slow_path, load1 FROM speed_log WHERE ts >= ? AND max_ms IS NOT NULL ORDER BY max_ms DESC LIMIT 10`, now - 86400);
  const days = all(`SELECT (ts / 86400) * 86400 d, SUM(n) n, SUM(avg_ms * n) / NULLIF(SUM(n), 0) avg, MAX(p95_ms) p95, AVG(load1) load, MAX(load1) lmax
      FROM speed_log WHERE ts >= ? GROUP BY d ORDER BY d DESC`, now - 14 * 86400);
  return { hour: sum(now - 3600), day: sum(now - 86400), hours, slow, days, since: all('SELECT MIN(ts) t FROM speed_log')[0].t };
}
