import { useEffect } from 'react';
import { useNavigate } from 'react-router';

/** A tapped notification brings an open page to the front. This takes it to the right place. */
export function OpenFromNotification() {
  const navigate = useNavigate();
  useEffect(() => {
    const worker = navigator.serviceWorker as ServiceWorkerContainer | undefined;
    const open = (e: MessageEvent<{ open?: string }>) => {
      if (e.data.open?.startsWith('/')) void navigate(e.data.open);
    };
    worker?.addEventListener('message', open);
    return () => worker?.removeEventListener('message', open);
  }, [navigate]);
  return null;
}
