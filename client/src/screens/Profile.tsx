import { useState } from 'react';
import { Link } from 'react-router';
import { useAuth, useUser } from '../auth/AuthContext';
import { Field, FormError, SubmitButton } from '../components/form';
import { PushCard } from '../components/PushCard';
import { ProfilePhoto } from '../components/ProfilePhoto';
import { vehicleLabel } from '../components/VehicleChoice';
import { api, type User } from '../lib/api';
import { useSubmit } from '../lib/useSubmit';
import { checks } from '../lib/validate';

export function Profile() {
  const user = useUser();
  const { setUser } = useAuth();
  const [name, setName] = useState(user.name);
  const [phone, setPhone] = useState(user.phone ?? '');
  const [saved, setSaved] = useState(false);
  const { busy, errors, submit, clearEdited } = useSubmit();

  return (
    <>
      <title>Profile · Tumana Express</title>
      <h1>Profile</h1>
      {user.rider && (
        <div className="stack panel">
          <ProfilePhoto />
          <dl className="details">
            <dt>Vehicle</dt>
            <dd>{vehicleLabel(user.rider.vehicleType)}</dd>
            <dt>Rating</dt>
            <dd>
              {user.rider.rating.average === null
                ? 'No ratings yet'
                : `${user.rider.rating.average.toFixed(1)} out of 5 (${user.rider.rating.count})`}
            </dd>
            <dt>Deliveries</dt>
            <dd>{user.rider.deliveryCount}</dd>
          </dl>
          <p className="hint">Call us if you need to change your vehicle.</p>
        </div>
      )}
      <form
        className="stack panel"
        noValidate
        onChange={(e) => {
          setSaved(false);
          clearEdited(e);
        }}
        onSubmit={(e) => {
          e.preventDefault();
          void submit({ name: checks.name(name), phone: checks.phone(phone) }, async () => {
            const result = await api.patch<{ user: User }>('/me', { name, phone });
            setUser(result.user);
            setPhone(result.user.phone ?? '');
            setSaved(true);
          });
        }}
      >
        <Field name="name" label="Full name" autoComplete="name" value={name} onChange={setName} error={errors.name} />
        <Field
          name="phone"
          label="Phone number"
          type="tel"
          autoComplete="tel"
          value={phone}
          onChange={setPhone}
          error={errors.phone}
          hint={user.rider ? 'Customers call you on this number.' : 'Your rider calls you on this number.'}
        />
        <div>
          <span className="legend">Email</span>
          <p>{user.email}</p>
        </div>
        <FormError message={errors.form} />
        <SubmitButton busy={busy} busyText="Saving…">
          Save
        </SubmitButton>
        {saved && (
          <p role="status" className="notice good">
            Saved.
          </p>
        )}
      </form>
      <PushCard />
      <p>
        <Link to="/change-password">Change password</Link>
      </p>
    </>
  );
}
