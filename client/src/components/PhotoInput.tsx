import { useId } from 'react';

interface Props {
  label: string;
  className: string;
  disabled: boolean;
  /** Opens the camera straight away on phones. */
  camera?: boolean;
  onPhoto: (file: File) => void;
}

/** A file picker that looks like a button or a link. */
export function PhotoInput({ label, className, disabled, camera, onPhoto }: Props) {
  const id = useId();
  return (
    <div className="photo-input">
      <label htmlFor={id} className={className}>
        {label}
      </label>
      <input
        id={id}
        className="sr-only"
        type="file"
        accept="image/*"
        capture={camera ? 'environment' : undefined}
        disabled={disabled}
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = ''; // so choosing the same file again still counts
          if (file) onPhoto(file);
        }}
      />
    </div>
  );
}
