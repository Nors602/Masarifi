import { useState, type FormEvent, type ReactNode } from 'react';
import { Button } from './ui';

export function FormModal({
  title,
  children,
  onClose,
  onSubmit,
  submitLabel = 'حفظ',
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
  onSubmit: () => Promise<void>;
  submitLabel?: string;
}) {
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      await onSubmit();
      onClose();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'تعذّر حفظ البيانات.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="modal-backdrop">
      <section className="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title">
        <h2 id="modal-title">{title}</h2>
        <form onSubmit={submit}>
          <div className="form-fields">{children}</div>
          {error && <p role="alert" className="form-error">{error}</p>}
          <div className="modal-actions">
            <Button type="button" variant="secondary" onClick={onClose}>إلغاء</Button>
            <Button type="submit" disabled={saving}>{saving ? 'جارٍ الحفظ…' : submitLabel}</Button>
          </div>
        </form>
      </section>
    </div>
  );
}
