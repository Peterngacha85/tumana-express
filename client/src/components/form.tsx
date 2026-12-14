import { Eye, EyeOff } from 'lucide-react';
import { useId, useState, type ComponentProps, type ReactNode } from 'react';

interface FieldProps extends Omit<ComponentProps<'input'>, 'onChange'> {
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  hint?: string;
}

export function Field({ label, value, onChange, error, hint, type, ...input }: FieldProps) {
  const id = useId();
  const [shown, setShown] = useState(false);
  const isPassword = type === 'password';
  const note = error || hint;
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className="field-control">
        <input
          {...input}
          id={id}
          type={isPassword && shown ? 'text' : type}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          aria-invalid={!!error}
          aria-describedby={note ? `${id}-note` : undefined}
        />
        {isPassword && (
          <button type="button" onClick={() => setShown(!shown)} aria-label={shown ? 'Hide password' : 'Show password'}>
            {shown ? <EyeOff size={20} /> : <Eye size={20} />}
          </button>
        )}
      </div>
      {note && (
        <p id={`${id}-note`} className={error ? 'error' : 'hint'}>
          {note}
        </p>
      )}
    </div>
  );
}

export interface Option<T extends string> {
  value: T;
  label: string;
  detail?: string;
  icon?: ReactNode;
  disabled?: boolean;
}

interface ChoicesProps<T extends string> {
  name: string;
  legend: string;
  options: Option<T>[];
  value: T | '';
  onChange: (value: T) => void;
  error?: string;
}

/** Radio buttons drawn as cards. */
export function Choices<T extends string>({ name, legend, options, value, onChange, error }: ChoicesProps<T>) {
  const errorId = useId();
  return (
    <fieldset className="choices" aria-describedby={error ? errorId : undefined}>
      <legend className="legend">{legend}</legend>
      <div className="choices-row">
        {options.map((option) => (
          <label key={option.value} className="choice">
            <input
              type="radio"
              name={name}
              checked={value === option.value}
              disabled={option.disabled}
              onChange={() => onChange(option.value)}
              aria-invalid={!!error}
            />
            {option.icon}
            <span>{option.label}</span>
            {option.detail && <small>{option.detail}</small>}
          </label>
        ))}
      </div>
      {error && (
        <p id={errorId} className="error">
          {error}
        </p>
      )}
    </fieldset>
  );
}

export function SubmitButton({ busy, busyText, children }: { busy: boolean; busyText: string; children: ReactNode }) {
  return (
    <button type="submit" className="button primary" disabled={busy}>
      {busy ? busyText : children}
    </button>
  );
}

/** Announced by screen readers when the message appears. Takes no space while there is none. */
export function FormError({ message }: { message?: string }) {
  return message ? (
    <p role="alert" className="notice">
      {message}
    </p>
  ) : null;
}
