import { useState, type FormEvent } from 'react';
import { ApiError } from './api';
import type { Errors } from './validate';

const focusFirstError = () =>
  requestAnimationFrame(() => document.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());

/** Runs a form: checks it, sends it once, and sorts errors into per-field messages and a general one. */
export function useSubmit() {
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<Errors>({});

  /** `checked` holds one message per field; an empty message means that field is fine. */
  async function submit(checked: Errors, work: () => Promise<unknown>) {
    if (busy) return;
    setErrors(checked);
    if (Object.values(checked).some(Boolean)) {
      focusFirstError();
      return;
    }
    setBusy(true);
    try {
      await work();
    } catch (err) {
      const fields = err instanceof ApiError ? err.fields : {};
      const hasFields = Object.keys(fields).length > 0;
      setErrors(hasFields ? fields : { form: err instanceof Error ? err.message : 'Something went wrong' });
      if (hasFields) focusFirstError();
    } finally {
      setBusy(false);
    }
  }
  /** Put on the form's onChange: a message goes away once its field is edited. Inputs need a `name`. */
  const clearEdited = (e: FormEvent<HTMLFormElement>) => {
    const { name } = e.target as HTMLInputElement;
    if (errors[name]) setErrors({ ...errors, [name]: '' });
  };

  return { busy, errors, submit, clearEdited };
}
