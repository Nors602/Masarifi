import {
  ArrowLeftRight,
  CalendarClock,
  HandCoins,
  House,
  Repeat,
  Settings,
  Tags,
  Wallet,
} from 'lucide-react';
export const PAGES = [
  { path: '/', title: 'الرئيسية', icon: House, empty: 'سيظهر هنا ملخص أموالك بعد إضافة حساباتك.' },
  {
    path: '/transactions',
    title: 'المعاملات',
    icon: ArrowLeftRight,
    empty: 'لا توجد معاملات بعد.',
  },
  {
    path: '/upcoming',
    title: 'المصروفات القادمة',
    icon: CalendarClock,
    empty: 'لا توجد مصروفات قادمة.',
  },
  { path: '/recurring', title: 'المتكررات', icon: Repeat, empty: 'لا توجد معاملات متكررة.' },
  { path: '/debts', title: 'الديون', icon: HandCoins, empty: 'لا توجد ديون مسجلة.' },
  { path: '/accounts', title: 'الحسابات', icon: Wallet, empty: 'لا توجد حسابات بعد.' },
  { path: '/categories', title: 'التصنيفات', icon: Tags, empty: 'لا توجد تصنيفات بعد.' },
  {
    path: '/settings',
    title: 'الإعدادات',
    icon: Settings,
    empty: 'ستتوفر الإعدادات في مرحلة لاحقة.',
  },
] as const;
