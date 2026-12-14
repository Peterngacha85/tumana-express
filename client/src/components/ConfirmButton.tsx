import { useState } from 'react';

interface Props {
  label: string;
  /** Says what will happen, for example "Suspend Brian?" */
  question: string;
  disabled?: boolean;
  onConfirm: () => void;
}

/** Asks once more, in place, before doing something that affects another person. */
export function ConfirmButton({ label, question, disabled, onConfirm }: Props) {
  const [asking, setAsking] = useState(false);
  if (!asking) {
    return (
      <button type="button" className="button small secondary" disabled={disabled} onClick={() => setAsking(true)}>
        {label}
      </button>
    );
  }
  return (
    <div className="confirm" role="group" aria-label={question}>
      <span>{question}</span>
      <button
        type="button"
        className="button small primary"
        autoFocus
        onClick={() => {
          setAsking(false);
          onConfirm();
        }}
      >
        Yes, {label.toLowerCase()}
      </button>
      <button type="button" className="button small secondary" onClick={() => setAsking(false)}>
        Cancel
      </button>
    </div>
  );
}
