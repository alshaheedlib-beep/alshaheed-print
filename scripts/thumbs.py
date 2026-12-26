#!/usr/bin/env python3
"""نسخ خفيفة من صور الموقع للتلفون (WebP): ‎.s.webp‎ عرضها 360 للقوائم، و‎.m.webp‎ عرضها 640 لصفحة المنتج.
شغّله بعد أي صور جديدة بـ public/img:   python3 scripts/thumbs.py
الموقع بيستعمل النسخة الخفيفة لحاله إذا موجودة، وإذا مش موجودة بيرجع للصورة الأصلية (فما في إشي بيخرب).
بيحتاج Pillow:  pip install pillow"""
import os, sys
from PIL import Image
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'img')
SIZES = {'s': 360, 'm': 640}
SKIP_NAMES = ('logo', 'favicon')
made = skipped = 0
for d, _, files in os.walk(ROOT):
    for n in files:
        low = n.lower()
        if not low.endswith(('.jpg', '.jpeg', '.png', '.webp')) or low.endswith(('.s.webp', '.m.webp')): continue
        if low.startswith(SKIP_NAMES): continue
        base, ext = os.path.splitext(n)
        if ext.lower() == '.webp' and os.path.exists(os.path.join(d, base + '.png')): continue  # توأم png، المصدر هو png
        src = os.path.join(d, n)
        if os.path.getsize(src) < 20000: continue  # صغيرة أصلاً
        # اللي بيوصل للمتصفح هلأ: توأم webp للـpng إذا موجود
        served = os.path.join(d, base + '.webp') if ext.lower() == '.png' and os.path.exists(os.path.join(d, base + '.webp')) else src
        cur = os.path.getsize(served)
        try:
            im = Image.open(src); im.load()
        except Exception as e:
            print('skip', src, e); continue
        if im.mode not in ('RGB', 'RGBA'): im = im.convert('RGBA' if 'A' in im.getbands() or 'transparency' in im.info else 'RGB')
        for k, w in SIZES.items():
            out = os.path.join(d, f'{base}.{k}.webp')
            if os.path.exists(out) and os.path.getmtime(out) >= os.path.getmtime(src): continue
            t = im.copy(); t.thumbnail((w, w), Image.LANCZOS)
            t.save(out, 'WEBP', quality=78, method=6)
            if os.path.getsize(out) >= cur * 0.9: os.remove(out); skipped += 1  # ما وفّرت إشي
            else: made += 1
print(f'made {made}, not worth it {skipped}')
