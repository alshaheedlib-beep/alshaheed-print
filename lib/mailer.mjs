/*
  إرسال إيميل عبر Gmail (SMTP مع TLS على المنفذ 465) بدون أي مكتبات خارجية.
  إعدادات الإرسال (الإيميل المرسل + كلمة سر التطبيق + الإيميل اللي بيوصله رابط «نسيت كلمة السر»)
  بتنحفظ بملف بمجلد البيانات على السيرفر بس (.mail.json) — مش بقاعدة البيانات ولا بالمستودع.
*/
import fs from 'node:fs';
import path from 'node:path';
import net from 'node:net';
import tls from 'node:tls';
import { DATA_DIR } from './util.mjs';

const FILE = path.join(DATA_DIR, '.mail.json');
export const emailOk = (e) => /^[^@\s<>"]+@[^@\s<>"]+\.[^@\s<>"]+$/.test(String(e || ''));

export function mailConf() {
  try { const c = JSON.parse(fs.readFileSync(FILE, 'utf8')); return { user: c.user || '', pass: c.pass || '', to: c.to || '' }; } catch { return { user: '', pass: '', to: '' }; }
}
export function saveMailConf(c) {
  fs.writeFileSync(FILE, JSON.stringify({ user: c.user || '', pass: c.pass || '', to: c.to || '' }), { mode: 0o600 });
  try { fs.chmodSync(FILE, 0o600); } catch { /* */ }
}
export const mailReady = (c = mailConf()) => emailOk(c.user) && !!c.pass && emailOk(c.to);

const b64 = (s) => Buffer.from(String(s), 'utf8').toString('base64');
const hdr = (s) => (/^[\x20-\x7e]*$/.test(s) ? s : `=?UTF-8?B?${b64(s)}?=`);

/** sendMail({ user, pass, to, subject, text }) — Gmail by default. SMTP_HOST / SMTP_PORT / SMTP_PLAIN only for local tests. */
export function sendMail({ user, pass, to, subject, text, host = process.env.SMTP_HOST || 'smtp.gmail.com', port = Number(process.env.SMTP_PORT) || 465, secure = process.env.SMTP_PLAIN !== '1', timeout = 20000 }) {
  if (!emailOk(user) || !emailOk(to) || !pass) return Promise.reject(new Error('mail not configured'));
  return new Promise((resolve, reject) => {
    const sock = secure ? tls.connect({ host, port, servername: host }) : net.connect({ host, port });
    let buf = '', step = 0, done = false;
    const fin = (err) => { if (done) return; done = true; clearTimeout(timer); try { sock.end(); } catch { /* */ } err ? reject(err) : resolve(); };
    const timer = setTimeout(() => fin(new Error('SMTP timeout')), timeout);
    const msg = [
      `From: ${hdr('مطبعة الشهيد')} <${user}>`, `To: <${to}>`, `Subject: ${hdr(subject)}`, `Date: ${new Date().toUTCString()}`,
      'MIME-Version: 1.0', 'Content-Type: text/plain; charset=UTF-8', 'Content-Transfer-Encoding: base64', '',
      b64(text).replace(/.{1,76}/g, '$&\r\n'),
    ].join('\r\n');
    // كل خطوة: [الأمر اللي بنبعته بعد ما يجي الرد، الكود المتوقع للرد]
    const steps = [
      [null, 220], ['EHLO alshaheed.ps', 250], ['AUTH LOGIN', 334], [b64(user), 334], [b64(pass), 235],
      [`MAIL FROM:<${user}>`, 250], [`RCPT TO:<${to}>`, 250], ['DATA', 354], [msg + '\r\n.', 250], ['QUIT', 221],
    ];
    const send = () => { const cmd = steps[step][0]; if (cmd != null) sock.write(cmd + '\r\n'); };
    sock.setEncoding('utf8');
    sock.on('error', (e) => fin(e));
    sock.on('close', () => fin(step >= steps.length - 1 ? null : new Error('SMTP connection closed')));
    sock.on('data', (d) => {
      buf += d;
      for (;;) {
        const lines = buf.split('\r\n'); const last = lines.findIndex((l) => /^\d{3} /.test(l)); // رد من كذا سطر بينتهي بسطر «كود + مسافة»
        if (last < 0) return;
        buf = lines.slice(last + 1).join('\r\n');
        const code = Number(lines[last].slice(0, 3));
        if (code !== steps[step][1]) return fin(new Error(`SMTP ${code}: ${lines[last].slice(4, 120)}`));
        step++;
        if (step >= steps.length) return fin(null);
        send();
      }
    });
  });
}
