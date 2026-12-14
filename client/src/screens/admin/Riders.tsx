import { useState } from 'react';
import { useOutletContext } from 'react-router';
import { Badge } from '../../components/Badge';
import { ConfirmButton } from '../../components/ConfirmButton';
import { Field, FormError } from '../../components/form';
import { Pager } from '../../components/Pager';
import { vehicleLabel } from '../../components/VehicleChoice';
import { api, type User, type VehicleType } from '../../lib/api';
import { formatDate } from '../../lib/format';
import { useLoad } from '../../lib/useLoad';
import { useSettled } from '../../lib/useSettled';
import type { AdminContext, UserPage } from './AdminLayout';
import { OutcomeMessage, Photo } from './parts';
import { useAction } from './useAction';

const PAGE_SIZE = 20;
type Run = ReturnType<typeof useAction>['run'];

export function Riders() {
  const { pending } = useOutletContext<AdminContext>();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const settledSearch = useSettled(search.trim());

  const query = new URLSearchParams({ page: String(page), limit: String(PAGE_SIZE) });
  if (status) query.set('status', status);
  if (settledSearch) query.set('search', settledSearch);
  const all = useLoad<UserPage>(`/admin/riders?${query}`);

  const { busy, outcome, run } = useAction(() => {
    void pending.reload();
    void all.reload();
  });

  return (
    <>
      <title>Riders · Tumana Express</title>
      <h1>Riders</h1>
      <OutcomeMessage outcome={outcome} />

      <section aria-labelledby="pending-title">
        <h2 id="pending-title">Waiting for approval</h2>
        <FormError message={pending.error} />
        {pending.data?.users.length === 0 && <p className="muted">Nobody is waiting. New riders show up here by themselves.</p>}
        <ul className="rows">
          {pending.data?.users.map((rider) => (
            <PendingRider key={rider.id} rider={rider} busy={busy} run={run} />
          ))}
        </ul>
      </section>

      <section aria-labelledby="all-title">
        <h2 id="all-title">All riders</h2>
        <div className="filters">
          <Field
            label="Search"
            type="search"
            placeholder="Name, phone or email"
            value={search}
            onChange={(value) => {
              setSearch(value);
              setPage(1);
            }}
          />
          <div className="field">
            <label htmlFor="rider-status">Status</label>
            <select
              id="rider-status"
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All</option>
              <option value="pending_approval">Not approved</option>
              <option value="active">Active</option>
              <option value="suspended">Suspended</option>
            </select>
          </div>
        </div>
        <FormError message={all.error} />
        {all.data?.users.length === 0 && (
          <p className="muted">{settledSearch || status ? 'No riders match.' : 'No riders have signed up yet.'}</p>
        )}
        <ul className="rows">
          {all.data?.users.map((rider) => (
            <RiderRow key={rider.id} rider={rider} busy={busy} run={run} />
          ))}
        </ul>
        <Pager page={page} total={all.data?.total ?? 0} pageSize={PAGE_SIZE} onPage={setPage} />
      </section>
    </>
  );
}

interface RowProps {
  rider: User;
  busy: boolean;
  run: Run;
}

function Contact({ rider }: { rider: User }) {
  return (
    <p className="muted">
      {rider.phone ? <a href={`tel:${rider.phone}`}>{rider.phone}</a> : 'No phone yet'} · {rider.email}
    </p>
  );
}

function PendingRider({ rider, busy, run }: RowProps) {
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const missing = !rider.phone || !rider.rider?.vehicleType;

  return (
    <li className="row">
      <Photo user={rider} />
      <div className="row-text">
        <strong>{rider.name}</strong>
        <Contact rider={rider} />
        <p>
          {vehicleLabel(rider.rider?.vehicleType)} <span className="muted">· Signed up {formatDate(rider.createdAt)}</span>
        </p>
        {missing && <p className="error">Cannot be approved yet: phone or vehicle is missing.</p>}
        {!missing && !rider.photoUrl && <p className="error">No photo yet.</p>}
      </div>
      {!rejecting && (
        <div className="row-actions">
          <button
            type="button"
            className="button small primary"
            disabled={busy || missing}
            onClick={() => void run(() => api.post(`/admin/riders/${rider.id}/approve`), `${rider.name} is approved and can go online.`)}
          >
            Approve
          </button>
          <button type="button" className="button small secondary" disabled={busy} onClick={() => setRejecting(true)}>
            Reject
          </button>
        </div>
      )}
      {rejecting && (
        <form
          className="row-form"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            if (reason.trim().length < 2) return setError('Tell the rider what to fix');
            void run(() => api.post(`/admin/riders/${rider.id}/reject`, { reason }), `${rider.name} was rejected and sees your message.`);
          }}
        >
          <Field
            label={`Message to ${rider.name}`}
            placeholder="For example: your photo is not clear"
            maxLength={300}
            autoFocus
            value={reason}
            onChange={(value) => {
              setReason(value);
              setError('');
            }}
            error={error}
            hint="They can fix it and come back to this list."
          />
          <div className="row-actions">
            <button type="submit" className="button small primary" disabled={busy}>
              Send and reject
            </button>
            <button type="button" className="button small secondary" onClick={() => setRejecting(false)}>
              Cancel
            </button>
          </div>
        </form>
      )}
    </li>
  );
}

function RiderRow({ rider, busy, run }: RowProps) {
  const profile = rider.rider!;
  const { average, count } = profile.rating;
  const rejected = rider.status === 'pending_approval' && profile.rejectionReason;
  const first = rider.name.split(' ')[0];

  return (
    <li className="row">
      <Photo user={rider} />
      <div className="row-text">
        <div className="row-title">
          <strong>{rider.name}</strong>
          {rider.status === 'active' && <Badge tone="good">{profile.isOnline ? 'Active, online' : 'Active'}</Badge>}
          {rider.status === 'suspended' && <Badge tone="bad">Suspended</Badge>}
          {rider.status === 'pending_approval' && (rejected ? <Badge tone="bad">Rejected</Badge> : <Badge tone="neutral">Waiting</Badge>)}
        </div>
        <Contact rider={rider} />
        {rejected ? (
          <p>Your message: {profile.rejectionReason}</p>
        ) : (
          <p>
            {average === null ? 'New rider' : `${average.toFixed(1)} from ${count} ${count === 1 ? 'rating' : 'ratings'}`} ·{' '}
            {profile.deliveryCount} {profile.deliveryCount === 1 ? 'delivery' : 'deliveries'}
            {profile.activeOrderId && ' · On a trip now'}
          </p>
        )}
      </div>
      <div className="row-actions">
        <select
          aria-label={`Vehicle of ${rider.name}`}
          value={profile.vehicleType ?? ''}
          disabled={busy || !!profile.activeOrderId}
          onChange={(e) => {
            const vehicleType = e.target.value as VehicleType;
            void run(
              () => api.patch(`/admin/riders/${rider.id}`, { vehicleType }),
              `${rider.name} now delivers by: ${vehicleLabel(vehicleType).toLowerCase()}.`,
            );
          }}
        >
          {!profile.vehicleType && <option value="">Not chosen</option>}
          {(['foot', 'motorcycle', 'car'] as const).map((type) => (
            <option key={type} value={type}>
              {vehicleLabel(type)}
            </option>
          ))}
        </select>
        {rider.status === 'active' && (
          <ConfirmButton
            label="Suspend"
            question={`Stop ${first} from taking jobs?`}
            disabled={busy || !!profile.activeOrderId}
            onConfirm={() => void run(() => api.post(`/admin/riders/${rider.id}/suspend`), `${rider.name} is suspended.`)}
          />
        )}
        {rider.status === 'suspended' && (
          <button
            type="button"
            className="button small secondary"
            disabled={busy}
            onClick={() => void run(() => api.post(`/admin/riders/${rider.id}/reactivate`), `${rider.name} can work again.`)}
          >
            Reactivate
          </button>
        )}
      </div>
    </li>
  );
}
