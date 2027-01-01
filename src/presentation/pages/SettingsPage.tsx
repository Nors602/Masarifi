import { useEffect, useRef, useState } from 'react';
import { backup, saveSetting } from '../../app/providers/data';
import { useAppData } from '../../app/providers/data';
import { toCsv } from '../../domain/transactions/csv';
import { useTheme } from '../../app/providers/useTheme';
import { Button, Card, Field, PageHeader, SelectField } from '../components/ui';
import { toLatinDigits } from '../../shared/utils/forms';
import { FormModal } from '../components/FormModal';

const currencies = ['SYP', 'USD', 'EUR', 'TRY', 'SAR', 'AED', 'JPY', 'JOD', 'KWD'];

function download(filename: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export function SettingsPage() {
  const { data, reload } = useAppData();
  const { theme } = useTheme();
  const inputRef = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [imported, setImported] = useState<ReturnType<typeof backup.parse> | null>(null);
  const [rateCurrency, setRateCurrency] = useState('USD');
  const [rate, setRate] = useState('');
  const [alertDays, setAlertDays] = useState(String(data.alertDays));
  const hasRecords = data.accounts.length > 0 || data.transactions.length > 0;

  useEffect(() => setAlertDays(String(data.alertDays)), [data.alertDays]);

  async function exportJson() {
    try {
      download('masarifi-backup.json', await backup.export(), 'application/json');
      setError('');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'تعذّر تصدير النسخة الاحتياطية.');
    }
  }

  function exportCsv() {
    try {
      download('masarifi-transactions.csv', toCsv(data.transactions, data.accounts, data.categories, data.base), 'text/csv;charset=utf-8');
      setError('');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'تعذّر تصدير المعاملات.');
    }
  }

  async function importFile(file?: File) {
    if (!file) return;
    try {
      setImported(backup.parse(await file.text()));
      setError('');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'النسخة الاحتياطية غير صالحة.');
    }
  }

  async function applyImport() {
    if (!imported) return;
    await backup.import(imported);
    setImported(null);
    setStatus('تم الاستيراد.');
    await reload();
  }

  async function saveRate() {
    const normalizedRate = toLatinDigits(rate);
    if (!/^\d+(\.\d+)?$/.test(normalizedRate) || Number(normalizedRate) <= 0) {
      setError('أدخل سعر صرف موجباً.');
      return;
    }
    try {
      await saveSetting(`rate:${rateCurrency}`, normalizedRate);
      setRate('');
      setError('');
      setStatus('تم حفظ سعر الصرف.');
      await reload();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'تعذّر حفظ سعر الصرف.');
    }
  }

  async function setBase(value: string) {
    if (hasRecords) return;
    try {
      await saveSetting('baseCurrency', value);
      setError('');
      setStatus('تم تغيير العملة الأساسية.');
      await reload();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'تعذّر تغيير العملة الأساسية.');
    }
  }

  async function saveAlertDays() {
    const days = Number(alertDays);
    if (!Number.isInteger(days) || days < 0 || days > 365) {
      setError('أدخل عدداً صحيحاً بين 0 و365.');
      return;
    }
    try {
      await saveSetting('alertDays', String(days));
      setError('');
      await reload();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'تعذّر حفظ إعداد التنبيهات.');
    }
  }

  return <>
    <PageHeader title="الإعدادات" description="النسخ الاحتياطي والتفضيلات" />
    <div className="settings-grid">
      <Card>
        <h2>نسخة البيانات</h2>
        <p className="muted">احتفظ بنسخة احتياطية دورية. بياناتك محفوظة في هذا المتصفح فقط.</p>
        <div className="button-row">
          <Button onClick={() => void exportJson()}>تصدير JSON</Button>
          <Button variant="secondary" onClick={exportCsv}>تصدير CSV</Button>
          <Button variant="secondary" onClick={() => inputRef.current?.click()}>استيراد نسخة JSON</Button>
          <input
            ref={inputRef}
            className="visually-hidden"
            aria-label="استيراد نسخة JSON"
            type="file"
            accept="application/json,.json"
            onChange={(event) => void importFile(event.target.files?.[0])}
          />
        </div>
        <div className="button-row">
          <Button variant="secondary" onClick={async () => {
            try {
              await backup.addSeed(new Date().toISOString().slice(0, 10));
              setStatus('أضيفت بيانات تجريبية.');
              setError('');
              await reload();
            } catch (cause) {
              setError(cause instanceof Error ? cause.message : 'تعذّر إضافة البيانات التجريبية.');
            }
          }}>إضافة</Button>
          <Button variant="danger" onClick={async () => {
            try {
              await backup.removeSeed();
              setStatus('حذفت البيانات التجريبية.');
              setError('');
              await reload();
            } catch (cause) {
              setError(cause instanceof Error ? cause.message : 'تعذّر حذف البيانات التجريبية.');
            }
          }}>حذف التجريبي فقط</Button>
        </div>
        <p>{`حسابات ${data.accounts.length} · معاملات ${data.transactions.length}`}</p>
      </Card>
      <Card>
        <h2>العملة والتنبيهات</h2>
        <SelectField label="العملة الأساسية" value={data.base} disabled={hasRecords} onChange={(e) => void setBase(e.target.value)}>
          {currencies.map((currency) => <option key={currency}>{currency}</option>)}
        </SelectField>
        {hasRecords && <p className="muted">لا يمكن تغيير العملة الأساسية بعد إضافة بيانات.</p>}
        <Field label="أيام التنبيه قبل الاستحقاق" type="number" min="0" max="365" value={alertDays} onChange={(e) => setAlertDays(e.target.value)} onBlur={() => void saveAlertDays()} />
        <div className="form-fields">
          <SelectField label="عملة سعر الصرف" value={rateCurrency} onChange={(e) => setRateCurrency(e.target.value)}>
            {currencies.filter((item) => item !== data.base).map((currency) => <option key={currency}>{currency}</option>)}
          </SelectField>
          <Field label="سعر الصرف" value={rate} onChange={(e) => setRate(e.target.value)} inputMode="decimal" />
          <Button onClick={() => void saveRate()}>حفظ سعر الصرف</Button>
        </div>
        <p>الوضع الحالي: {theme === 'dark' ? 'داكن' : 'فاتح'}</p>
      </Card>
    </div>
    {status && <p role="status" className="success-message">{status}</p>}
    {error && <p role="alert" className="form-error">{error}</p>}
    {imported && <FormModal title="استيراد نسخة احتياطية" onClose={() => setImported(null)} onSubmit={applyImport} submitLabel="استيراد">
      <p>سيتم استبدال البيانات الحالية بالبيانات الموجودة في النسخة الاحتياطية.</p>
    </FormModal>}
  </>;
}
