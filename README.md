# مصاريفي

تطبيق عربي لإدارة الحسابات والمعاملات والديون والمصروفات المخططة محلياً في المتصفح.

## التطوير

```sh
npm ci
npm run dev
```

## التحقق والبناء

```sh
npm run lint
npm run typecheck
npm test
npm run build
npm run preview
```

تشغيل اختبارات المتصفح: `npx playwright install chromium` ثم `npm run test:e2e`.

ينشر GitHub Actions محتويات `dist/` إلى GitHub Pages، مع إعداد Vite للمسار `/Masarifi/`.
البيانات محلية في المتصفح فقط؛ صدّر نسخة احتياطية دورياً.
