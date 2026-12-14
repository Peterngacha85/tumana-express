import { Navigation } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { Contact } from '../../components/Contact';
import { Field, FormError, SubmitButton } from '../../components/form';
import { PhotoInput } from '../../components/PhotoInput';
import { TripMap } from '../../components/TripMap';
import { api } from '../../lib/api';
import { formatDate, formatMoney, formatTime } from '../../lib/format';
import { isPickedUp, packageLabel, type Place } from '../../lib/orders';
import { photoForm } from '../../lib/photo';
import type { Job } from '../../lib/rider';
import { useLoad } from '../../lib/useLoad';
import { useSubmit } from '../../lib/useSubmit';
import { useRider } from './RiderLayout';

export function JobPage() {
  const { id = '' } = useParams();
  const { home } = useRider();
  return home.activeJob?.id === id ? <ActiveJob key={id} job={home.activeJob} /> : <PastJob key={id} id={id} />;
}

/** What the rider does now, and the button that says it is done. */
function currentStep(job: Job) {
  if (!isPickedUp(job.status)) {
    return job.arrivedAtPickupAt
      ? { title: 'Collect the parcel', stop: job.pickup, button: 'I have the parcel', path: 'picked-up', driving: false }
      : { title: 'Go to the pickup', stop: job.pickup, button: 'I am at the pickup', path: 'arrived-at-pickup', driving: true };
  }
  return job.arrivedAtDropoffAt
    ? { title: 'Hand over the parcel', stop: job.dropoff, driving: false }
    : { title: 'Go to the drop-off', stop: job.dropoff, button: 'I am at the drop-off', path: 'arrived-at-dropoff', driving: true };
}

const mapsUrl = (to: Place, job: Job) =>
  `https://www.google.com/maps/dir/?api=1&destination=${to.lat},${to.lng}&travelmode=${job.vehicleType === 'foot' ? 'walking' : 'driving'}`;

function ActiveJob({ job }: { job: Job }) {
  const { home, reload, fix } = useRider();
  const { busy, errors, submit } = useSubmit();
  const step = currentStep(job);
  const pickedUp = isPickedUp(job.status);
  const isCash = job.payment_method === 'cash_on_delivery';

  return (
    <div className="split">
      <title>{`${step.title} · Tumana Express`}</title>
      <div className="split-top stack">
        <div aria-live="polite">
          <h1>{step.title}</h1>
          <p>{step.stop.address}</p>
        </div>
        {step.driving ? (
          <a className="button secondary" href={mapsUrl(step.stop, job)} target="_blank" rel="noreferrer">
            <Navigation size={18} aria-hidden /> Directions in Google Maps
          </a>
        ) : (
          !step.path && <HandOver job={job} />
        )}
      </div>

      <div className="split-map">
        <TripMap
          label="Map of this job"
          pickup={job.pickup}
          dropoff={job.dropoff}
          path={!pickedUp && job.approachRoute.length ? job.approachRoute : job.route}
          rider={fix}
        />
      </div>

      <div className="split-rest stack">
        {job.customer && <Person title="Customer" {...job.customer} />}
        {pickedUp && <Person title="Receiver" {...job.receiver} />}
        <section className="panel stack" aria-labelledby="job-title">
          <h2 id="job-title">Job details</h2>
          <dl className="details">
            <dt>Order</dt>
            <dd>{job.code}</dd>
            <dt>From</dt>
            <dd>{job.pickup.address}</dd>
            <dt>To</dt>
            <dd>{job.dropoff.address}</dd>
            <dt>Receiver</dt>
            <dd>{job.receiver.name}</dd>
            <dt>Package</dt>
            <dd>{packageLabel[job.packageSize]}</dd>
            {job.notes && (
              <>
                <dt>Note</dt>
                <dd>{job.notes}</dd>
              </>
            )}
          </dl>
          <dl className="details total">
            <dt>{isCash ? 'Cash to collect' : 'Already paid'}</dt>
            <dd>
              <strong className="price">{formatMoney(job.price.total)}</strong>
            </dd>
          </dl>
        </section>
        {home.supportPhone && (
          <p className="muted">
            Something wrong with this job? Call us on <a href={`tel:${home.supportPhone}`}>{home.supportPhone}</a>.
          </p>
        )}
        <FormError message={errors.form} />
      </div>

      {step.path && (
        <div className="order-bar step-bar">
          <button
            type="button"
            className="button primary"
            disabled={busy}
            onClick={() =>
              void submit({}, async () => {
                // Refreshed on failure too: the customer may just have cancelled.
                await api.post(`/rider/jobs/${job.id}/${step.path}`).finally(reload);
              })
            }
          >
            {busy ? 'One moment…' : step.button}
          </button>
        </div>
      )}
    </div>
  );
}

/** Photo first, then the cash, then done. The server insists on the same. */
function HandOver({ job }: { job: Job }) {
  const { reload } = useRider();
  const [cash, setCash] = useState('');
  const photo = useSubmit();
  const form = useSubmit();
  const isCash = job.payment_method === 'cash_on_delivery';
  const amount = cash.replace(/[\s,]/g, '');

  return (
    <form
      className="panel stack"
      noValidate
      onChange={form.clearEdited}
      onSubmit={(e) => {
        e.preventDefault();
        void form.submit(
          {
            photo: job.proofPhotoUrl ? '' : 'Take a photo of the delivered parcel first',
            cash: !isCash || /^\d+$/.test(amount) ? '' : 'Enter the cash you collected, for example 350',
          },
          () =>
            api.post(`/rider/jobs/${job.id}/delivered`, isCash ? { cashCollected: Number(amount) } : {}).finally(reload),
        );
      }}
    >
      <div className="stack">
        <span className="legend">Photo of the delivered parcel</span>
        {job.proofPhotoUrl && <img className="proof" src={job.proofPhotoUrl} alt="The delivered parcel" />}
        <PhotoInput
          camera
          className="button secondary"
          label={photo.busy ? 'Uploading…' : job.proofPhotoUrl ? 'Take another photo' : 'Take a photo'}
          disabled={photo.busy}
          onPhoto={(file) =>
            void photo.submit({}, async () => {
              await api.post(`/rider/jobs/${job.id}/proof`, await photoForm(file)).finally(reload);
            })
          }
        />
        <FormError message={photo.errors.form || (job.proofPhotoUrl ? '' : form.errors.photo)} />
      </div>
      {isCash ? (
        <Field
          name="cash"
          label="Cash collected (KES)"
          inputMode="numeric"
          autoComplete="off"
          value={cash}
          onChange={setCash}
          error={form.errors.cash}
          hint={`The price is ${formatMoney(job.price.total)}.`}
        />
      ) : (
        <p>This delivery is already paid. Do not ask for money.</p>
      )}
      <FormError message={form.errors.form} />
      <SubmitButton busy={form.busy} busyText="Finishing…">
        Delivered
      </SubmitButton>
    </form>
  );
}

function Person({ title, name, phone }: { title: string; name: string; phone: string | null }) {
  return (
    <section className="panel person" aria-label={title}>
      <p>
        <span className="muted">{title}</span> <strong>{name}</strong>
      </p>
      {phone && <Contact phone={phone} />}
    </section>
  );
}

function PastJob({ id }: { id: string }) {
  const { data, error } = useLoad<{ job: Job }>(`/rider/jobs/${id}`);
  const job = data?.job;
  if (!job) {
    return error ? (
      <div className="stack">
        <FormError message={error} />
        <Link to="/rider">Back to home</Link>
      </div>
    ) : (
      <p role="status" className="muted">
        Loading this job…
      </p>
    );
  }

  const delivered = job.status === 'delivered';
  return (
    <>
      <title>{`Job ${job.code} · Tumana Express`}</title>
      <div>
        <h1>{delivered ? 'Delivered' : 'This job was cancelled'}</h1>
        <p className="muted">
          {delivered
            ? `You earned ${formatMoney(job.price.total)}.`
            : job.cancellation?.by === 'admin'
              ? `Cancelled by Tumana: ${job.cancellation.reason}`
              : 'The customer cancelled before pickup.'}
        </p>
      </div>
      <section className="panel stack" aria-label="Job details">
        <dl className="details">
          <dt>Order</dt>
          <dd>{job.code}</dd>
          <dt>{delivered ? 'Delivered' : 'Placed'}</dt>
          <dd>
            {formatDate(job.deliveredAt ?? job.createdAt)}, {formatTime(job.deliveredAt ?? job.createdAt)}
          </dd>
          <dt>From</dt>
          <dd>{job.pickup.address}</dd>
          <dt>To</dt>
          <dd>{job.dropoff.address}</dd>
          {job.cash && (
            <>
              <dt>Cash collected</dt>
              <dd>{formatMoney(job.cash.amount)}</dd>
            </>
          )}
        </dl>
        {job.proofPhotoUrl && (
          <a href={job.proofPhotoUrl} target="_blank" rel="noreferrer">
            See the delivery photo
          </a>
        )}
      </section>
      <p>
        <Link to="/rider" className="button primary home-button">
          Back to home
        </Link>
      </p>
    </>
  );
}
