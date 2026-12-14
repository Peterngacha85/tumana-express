import { useState } from 'react';
import { Link } from 'react-router';
import { FormError } from '../../components/form';
import { TripMap } from '../../components/TripMap';
import { useSoundState } from '../../lib/alerts';
import { api } from '../../lib/api';
import { formatMoney } from '../../lib/format';
import { currentFix } from '../../lib/location';
import { statusLabel } from '../../lib/orders';
import { useRider } from './RiderLayout';

export function RiderHome() {
  const { home, reload, fix } = useRider();
  const { user, today, activeJob } = home;
  const online = user.rider?.isOnline ?? false;
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const sound = useSoundState();

  const toggle = async () => {
    setBusy(true);
    setProblem('');
    try {
      // Asks for permission first: a rider without a position would be online but never get a job.
      if (!online) await currentFix();
      await api.post('/rider/online', { online: !online });
      await reload();
    } catch (err) {
      setProblem(err instanceof Error ? err.message : 'Something went wrong');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <title>Home · Tumana Express</title>
      <h1>Hello, {user.name.split(' ')[0]}</h1>
      {activeJob ? (
        <section className="panel stack" aria-labelledby="now-title">
          <h2 id="now-title">{statusLabel[activeJob.status]}</h2>
          <p>
            {activeJob.pickup.address} <span className="muted">to</span> {activeJob.dropoff.address}
          </p>
          <Link to={`/rider/jobs/${activeJob.id}`} className="button primary">
            Continue this job
          </Link>
        </section>
      ) : (
        <section className="stack" aria-label="Going online">
          <button type="button" role="switch" aria-checked={online} className="online" disabled={busy} onClick={() => void toggle()}>
            <span>
              <strong>{online ? 'You are online' : 'You are offline'}</strong>
              <small>
                {busy
                  ? online
                    ? 'Going offline…'
                    : 'Finding where you are…'
                  : online
                    ? 'Waiting for jobs. Tap to stop.'
                    : 'Tap to go online and get jobs.'}
              </small>
            </span>
            <span className="track" aria-hidden />
          </button>
          <FormError message={problem} />
          {online && sound !== 'on' && (
            <p className="notice">
              <strong>You will not hear new jobs.</strong> {sound === 'off' ? 'Turn the sound on at the top.' : 'Tap anywhere to turn the sound on.'}
            </p>
          )}
          {online && <p className="hint">Keep this page open. Jobs and your location stop when you close it or lock your phone.</p>}
        </section>
      )}

      <dl className="today">
        <div>
          <dt>Earned today</dt>
          <dd>{formatMoney(today.earnings)}</dd>
        </div>
        <div>
          <dt>Deliveries today</dt>
          <dd>{today.deliveries}</dd>
        </div>
      </dl>

      {online && !activeJob && (
        <div className="own-map">
          <TripMap label="Map of where you are" rider={fix} />
        </div>
      )}
    </>
  );
}
