# تسليم مصاريفي

## التشغيل
npm ci · npm run dev · npm run lint · npm run typecheck · npm test · npm run build · npm run preview
اختبارات المتصفح: npx playwright install chromium ثم npm run test:e2e

## البنية
domain (حساب صرف، دون React أو Dexie) ← infrastructure (Dexie، مستودعات، نسخ احتياطي) ← app (ربط ومسارات) ← presentation.
العمليات المركبة داخل المستودعات في infrastructure لا في طبقة application منفصلة.

## المحاسبة
- المال: أعداد صحيحة بالوحدة الصغرى، تقريب النصف بعيداً عن الصفر.
- الصرف: لقطة لكل سجل؛ الأسعار الحالية للديون والتوقعات فقط.
- المتكررات: المواعيد من تاريخ البداية، وسجل أسعار وفترات إيقاف لا تُعدّل.
- الديون: الدفعات تغطي الأقساط الأقدم أولاً، ولا دفع زائد.
- التراجع: قيود عكسية.

## القاعدة
Dexie، إصدار 1. الترحيل بإضافة إصدار إلى MIGRATIONS.

## قيود ومخاطر
- البيانات في المتصفح وحده دون تشفير؛ مسحها يضيّعها، فصدّر نسخة دورياً.
- لوحة المعلومات تعرض ملخصات يومية/أسبوعية/شهرية/سنوية، مقارنة شهرية، وتطور الرصيد.
- لا ميزانيات، ولا بحث أو تحرير أو حذف أو ترقيم صفحات للمعاملات في الواجهة، ولا تحرير أو حذف للتصنيفات.
- لا تحويلات بين الحسابات، ولا دفع دين بعملة مختلفة.
- تغيير العملة الأساسية قبل إدخال البيانات فقط.
- التقويم ميلادي، ولا تصنيفات مشتركة.
- لم يُقس الأداء ببيانات كثيرة.
- لم تُختبر قراءة الشاشة والتباين آلياً، ولا متصفحات غير Chromium.
- لا توجد نسبة تغطية مقاسة.
- `npm audit` يرصد 11 مشكلة (2 حرجة و4 عالية). اعتماديات الإنتاج وحدها تتضمن مشكلتين عاليتين في `react-router` و`zod`. الإصدارات المقترحة للإصلاح تتطلب ترقيات رئيسية لـ Vitest وReact Router وZod وJSDOM؛ لم تُنفذ أو تُختبر هنا.

## الملفات
package.json
tsconfig.json
vite.config.ts
.github/workflows/deploy.yml
src/app/layouts/AppLayout.tsx
src/app/providers/data.ts
src/app/providers/useTheme.ts
src/app/router/routes.tsx
src/application/interfaces/repository.ts
src/domain/accounts/account.ts
src/domain/accounts/balance.ts
src/domain/categories/category.ts
src/domain/currency/fx.ts
src/domain/currency/money.ts
src/domain/currency/schemas.ts
src/domain/dashboard/insights.ts
src/domain/dashboard/metrics.ts
src/domain/debts/debt.ts
src/domain/planned-expenses/plannedExpense.ts
src/domain/recurring/engine.ts
src/domain/recurring/rule.ts
src/domain/transactions/csv.ts
src/domain/transactions/filter.ts
src/domain/transactions/transaction.ts
src/infrastructure/backup/backup.ts
src/infrastructure/database/db.ts
src/infrastructure/repositories/repositories.ts
src/main.tsx
src/presentation/components/FormModal.tsx
src/presentation/components/ui.tsx
src/presentation/pages/DashboardPage.tsx
src/presentation/pages/DataPages.tsx
src/presentation/pages/DebtsPage.tsx
src/presentation/pages/PlanPages.tsx
src/presentation/pages/SettingsPage.tsx
src/shared/constants/pages.ts
src/shared/utils/date.ts
src/shared/utils/forms.ts
src/shared/validation/theme.ts
src/styles/index.css
tests/e2e/audit.spec.ts
tests/e2e/dashboard.spec.ts
tests/e2e/data.spec.ts
tests/e2e/debts.spec.ts
tests/e2e/plan.spec.ts
tests/e2e/settings.spec.ts
tests/e2e/shell.spec.ts
tests/integration/backup.test.ts
tests/integration/persistence.test.ts
tests/unit/domain/engine.test.ts
tests/unit/domain/insights.test.ts
