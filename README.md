# مطبعة الشهيد — المتجر

متجر مطبعة الشهيد (الخليل – دائرة السير) بالعربي والإنجليزي، مع لوحة تحكم. بدون أي حزم خارجية: Node.js 22 فقط (SQLite مدمجة).

## الأقسام
| القسم | طريقة الطلب |
| --- | --- |
| اللافتات والواجهات | طلب عرض سعر (مقاسات + صورة) — والرول أب والبانرات شراء مباشر |
| المطبعة | سلة: مقاسات، حد أدنى، خصم كميات، رفع الشعار عند تثبيت الطلب |
| التسويق والإعلان | طلب عرض سعر للباقات والحملات |
| الجملة والمواد الخام | سلة بأسعار جملة وخصم كميات |

## لوحة التحكم `/admin`
- **الطلبات**: الشعار المرفوع، ملاحظات الطباعة، الحالة (جديد ← بالتصميم ← تم اعتماد التصميم ← بالطباعة ← خرج للتوصيل ← تم التسليم)، واتساب العميل.
- **طلبات عروض الأسعار**: المقاسات، الصورة/الملف، الحالة وملاحظات داخلية.
- **المنتجات**: خيارات بأسعار، الوحدة، الحد الأدنى، الزيادة، خصم الكميات (`1000:5, 3000:10`)، مدة التنفيذ، شراء مباشر أو عرض سعر، صورة.
- **الأقسام والفئات**: رفع صورة/أيقونة PNG لكل قسم وفئة.
- **مناطق التوصيل** و**الإعدادات** (واتساب، العنوان، طرق الدفع…).

## السيرفر
تركيب مرة واحدة:
```
curl -fsSL https://raw.githubusercontent.com/alshaheedlib-beep/alshaheed-print/main/install.sh | bash
```
- المتجر على `https://alshaheed.ps` عبر Caddy. المنفذ 8081 مربوط على السيرفر نفسه بس (127.0.0.1) ومش مفتوح للإنترنت، فلوحة التحكم على `https://alshaheed.ps/admin`.
- البيانات والصور في `/opt/alshaheed-data` (تبقى مع كل تحديث). كلمة سر اللوحة في `/opt/alshaheed-data/admin-password.txt`.
- كل دقيقة يفحص GitHub، وعند وجود تعديل يبني المتجر من جديد (`deploy/update.sh`، السجل في `/var/log/alshaheed-print-deploy.log`).

## الفاتورة
- بعد الطلب بيطلع للزبون زر «عرض الفاتورة وطباعتها» (`/ar/invoice/<رقم الطلب>?k=<رمز الطلب>`)، وبلوحة التحكم بصفحة الطلب زر «الفاتورة». الكود بـ `lib/invoice.mjs`.
- رقم فاتورة متسلسل لكل سنة `INV/2027/00001`، صفحة A4 جاهزة للطباعة أو PDF، فيها QR بيفتح نفس الفاتورة (`lib/qr.mjs`) والمبلغ بالكلمات (`lib/tafqeet.mjs`). رصيد الزبون مش عليها لأنه بالمحاسب.

## سرعة الموقع
- لوحة التحكم ← «سرعة الموقع»: كل دقيقة بينحفظ وقت تجهيز الصفحات وضغط السيرفر كله (`lib/speed.mjs`، 14 يوم).
- الصفحات العادية `private, no-cache` مع ETag (زر الرجوع سريع، وإذا ما تغيّرت الصفحة بيرجع 304). صفحات الطلب والتصميم والتتبع والسلة والفاتورة `no-store`.
- جاهز لـ Cloudflare (الغيمة البرتقالية): رقم الزائر الحقيقي من `CF-Connecting-IP` بس لما الطلب جاي فعلاً من عناوين Cloudflare (`lib/util.mjs`).

## تسعيرة برابط خاص
- `/k/<المفتاح>` (`lib/price-lists.mjs`): صفحة أسعار للعرض بس، بياناتها وصورها مشفّرة بـ `private/` زي الكتالوجات `/c/`، والمفتاح مش مكتوب بالمستودع.

## محلياً
```
npm start   # http://localhost:3000  —  /admin
```

## صور خفيفة للتلفون والخط
- كل صورة بـ `public/img` إلها نسختين WebP: `‎.s.webp‎` (360) للقوائم و`‎.m.webp‎` (640) لصفحة المنتج. الموقع بيستعملهم لحاله (`lib/thumbs.mjs`)، وإذا ما في نسخة بيرجع للأصلية.
- **بعد ما تضيف صور جديدة للمستودع شغّل:** `python3 scripts/thumbs.py` (بيحتاج Pillow) وارفع النسخ مع الصور.
- الصور اللي بتنرفع من لوحة التحكم (`/uploads`) ما بتتصغّر لحالها.
- خط Cairo مثبّت على الموقع نفسه: `public/fonts/cairo.woff2` (عربي ولاتيني، أوزان 300–800، رخصة OFL بـ `public/fonts/Cairo-OFL.txt`).


## Backup copy of the site (if the server goes down)

Every night `.github/workflows/static-fallback.yml` copies the live site with `scripts/static-mirror.mjs`
into the `static-fallback` branch: plain pages and light pictures, no server needed. Orders, quotes and search
open WhatsApp instead, and a bar at the top says it is a temporary copy. The copy asks search engines not to list it.
Cloudflare Pages (free) shows that branch: Workers & Pages, Create, Pages, Connect to Git, pick this repository,
production branch `static-fallback`, no build command, output folder `/`. If the live site did not answer well,
the job fails and the previous copy stays online.
