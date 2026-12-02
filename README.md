# SMART FALAH Tools

أدوات زراعية (نخيل + بنجر السكر) تعمل بالكامل على **Cloudflare Workers Static Assets**. المرحلة الحالية: **0.2.0 — المرحلة صفر**.

## الأوامر
| الأمر | وظيفته |
|---|---|
| `npm install` | تثبيت أدوات التطوير |
| `npm run dev` | بناء ثم تشغيل محلي بـ `wrangler dev` (بيئة workerd الحقيقية) |
| `npm run build` | تجميع `src/ui/main.ts` إلى `public/js/app.js` (esbuild) |
| `npm run test` | اختبارات Vitest لمحرك الحسابات |
| `npm run typecheck` | فحص TypeScript |
| `npm run deploy` | فحص الأنواع + الاختبارات + البناء + `wrangler deploy` (يتوقف عند أي فشل) |

## النشر (أول مرة)
1. `npx wrangler login` (أو ضبط `CLOUDFLARE_API_TOKEN` و`CLOUDFLARE_ACCOUNT_ID`).
2. `npm run deploy` — الاسم في `wrangler.jsonc` هو `smart-falah-tools` ليحدّث النشر الحالي على `smart-falah-tools.ihaatem8.workers.dev`.
3. للرجوع لنسخة سابقة: `npx wrangler rollback`.

## البنية
```
src/engine/   حسابات نقية بلا DOM (parse, validate, tools, types)
src/ui/       ربط الواجهة بالمحرك (DOM فقط)
public/       الملفات المنشورة (index.html, methodology/, css, js, fonts, assets, _headers)
tests/        اختبارات Vitest
```
لا توجد خدمات D1 أو R2 أو KV في هذه المرحلة، ولا Worker script: الموقع ملفات ثابتة فقط مع ترويسات أمان في `public/_headers`.

## قواعد
- كل معادلة لها مصدر وحدود في `src/engine/tools.ts` وتظهر للمستخدم وفي `/methodology/`.
- لا قيم سوق أو أسعار مفترضة.
- عند إضافة Cloudflare Web Analytics لاحقًا عدّل CSP في `public/_headers` للسماح بـ `static.cloudflareinsights.com` و`cloudflareinsights.com`.
