import { BellRing } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useUser } from '../auth/AuthContext';
import type { User } from '../lib/api';
import { checkPush, turnPushOff, turnPushOn, usePushState } from '../lib/push';
import { FormError } from './form';

const LATER = 'tumana_push_later';
const why: Record<User['role'], string> = {
  rider: 'Hear about new jobs when your phone is locked or this page is closed.',
  customer: 'Know when your rider arrives, even when this page is closed.',
  admin: 'Know about new orders and riders, even when this page is closed.',
};

function saidLater() {
  try {
    return localStorage.getItem(LATER) !== null;
  } catch {
    return false;
  }
}

/** Notifications on or off. As an `invite` it only shows while there is something to switch on, and can be put away. */
export function PushCard({ invite = false }: { invite?: boolean }) {
  const { id, role } = useUser();
  const state = usePushState();
  const [later, setLater] = useState(saidLater);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  useEffect(() => void checkPush(), [id]);

  if (state === 'checking') return null;
  if (invite && (later || !['off', 'iphone'].includes(state))) return null;

  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    setProblem('');
    try {
      await work();
    } catch (err) {
      setProblem(err instanceof Error ? err.message : 'Something went wrong');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="push-card" aria-labelledby="push-title">
      <BellRing size={24} aria-hidden />
      <div>
        <h2 id="push-title">Notifications</h2>
        <p>{why[role]}</p>
        {state === 'on' && <p className="muted">They are on for this device.</p>}
        {state === 'blocked' && (
          <p className="muted">They are blocked for this site. Allow them in your browser’s site settings, then open this page again.</p>
        )}
        {state === 'unsupported' && <p className="muted">This browser cannot show them. Try Chrome.</p>}
        {state === 'iphone' && (
          <p className="muted">On an iPhone or iPad: open this site in Safari, tap Share, then “Add to Home Screen”. Open Tumana from there and switch them on.</p>
        )}
        <FormError message={problem} />
        <div className="push-actions">
          {state === 'off' && (
            <button type="button" className="button primary small" disabled={busy} onClick={() => void run(turnPushOn)}>
              {busy ? 'One moment…' : 'Turn on'}
            </button>
          )}
          {state === 'on' && (
            <button type="button" className="button secondary small" disabled={busy} onClick={() => void run(turnPushOff)}>
              Turn off
            </button>
          )}
          {invite && (
            <button
              type="button"
              className="link-button"
              onClick={() => {
                setLater(true);
                try {
                  localStorage.setItem(LATER, '1');
                } catch {
                  /* it then comes back next time */
                }
              }}
            >
              Not now
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
