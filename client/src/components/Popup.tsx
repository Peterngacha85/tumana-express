import { useEffect, useRef, type ReactNode } from 'react';

interface Props {
  title: string;
  button: string;
  onClose: () => void;
  children: ReactNode;
}

/** One message that has to be read. */
export function Popup({ title, button, onClose, children }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => dialog.current!.showModal(), []);
  return (
    <dialog ref={dialog} className="popup" aria-labelledby="popup-title" onClose={onClose}>
      <h2 id="popup-title">{title}</h2>
      {children}
      <button type="button" className="button primary" onClick={() => dialog.current!.close()}>
        {button}
      </button>
    </dialog>
  );
}
