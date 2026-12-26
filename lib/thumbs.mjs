/* صور خفيفة للتلفون: لكل صورة بـ public/img في نسختين WebP (scripts/thumbs.py):
   ‎.s.webp‎ (360) للقوائم والبطاقات، و‎.m.webp‎ (640) لصورة صفحة المنتج.
   الصفحات بتطلب ‎/img/x.jpg?w=s&v=…‎ والسيرفر بيرجّع النسخة الخفيفة للمتصفح اللي بيقبل WebP، وإلا الأصلية.
   v = بصمة الملف الأصلي، فالتلفون بيحتفظ بالصورة 30 يوم، وإذا تغيّرت الصورة بيتغيّر الرابط لحاله. */
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './util.mjs';

const IMG = path.join(ROOT, 'public', 'img');
const memo = new Map(); // src → { v, s, m } (أو null)
function info(src) {
  if (memo.has(src)) return memo.get(src);
  let r = null;
  try {
    const rel = decodeURIComponent(src.slice(5)); const f = path.normalize(path.join(IMG, rel));
    if (f.startsWith(IMG + path.sep) && !rel.includes('\0')) {
      const st = fs.statSync(f); const base = f.replace(/\.(jpe?g|png|webp)$/i, '');
      r = { v: (st.size.toString(36) + Math.floor(st.mtimeMs / 1000).toString(36)), s: fs.existsSync(base + '.s.webp'), m: fs.existsSync(base + '.m.webp') };
    }
  } catch { r = null; }
  if (memo.size > 5000) memo.clear();
  memo.set(src, r); return r;
}

/** بيبدّل روابط صور ‎/img/…‎ بالصفحة لروابط النسخة الخفيفة (‎pdp-img‎ = صورة صفحة المنتج → m، والباقي → s). */
export function lighten(htmlText) {
  return htmlText.replace(/<img\b[^>]*>/g, (tag) => tag.replace(/\bsrc="(\/img\/[^"?#]+\.(?:jpe?g|png|webp))"/i, (all, src) => {
    if (/\.[sm]\.webp$/i.test(src)) return all;
    const i = info(src); if (!i) return all;
    const want = /\bclass="[^"]*\bpdp-img\b/.test(tag) ? 'm' : 's';
    const w = i[want] ? want : (want === 'm' ? '' : (i.m ? 'm' : ''));
    return `src="${src}?${w ? 'w=' + w + '&amp;' : ''}v=${i.v}"`;
  }));
}

/** ملف النسخة الخفيفة لطلب ‎/img/…?w=s|m‎ (أو null) */
export function variantFile(file, w) {
  if (w !== 's' && w !== 'm') return null;
  const v = file.replace(/\.(jpe?g|png|webp)$/i, '') + '.' + w + '.webp';
  return v !== file && fs.existsSync(v) ? v : null;
}
