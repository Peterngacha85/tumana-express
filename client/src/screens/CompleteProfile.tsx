import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { useAuth, useUser } from '../auth/AuthContext';
import { homeFor, needsDetails } from '../auth/guards';
import { Field, FormError, SubmitButton } from '../components/form';
import { Frame } from '../components/Frame';
import { Popup } from '../components/Popup';
import { SignOutButton } from '../components/SignOutButton';
import { VehicleChoice } from '../components/VehicleChoice';
import { api, type User, type VehicleType } from '../lib/api';
import { useSubmit } from '../lib/useSubmit';
import { checks } from '../lib/validate';

/** Fills the gaps after a Google sign-up, and lets a waiting rider correct their details. */
export function CompleteProfile() {
  const user = useUser();
  const { setUser } = useAuth();
  const navigate = useNavigate();
  const [name, setName] = useState(user.name);
  const [phone, setPhone] = useState(user.phone ?? '');
  const [vehicleType, setVehicleType] = useState<VehicleType | ''>(user.rider?.vehicleType ?? '');
  const { busy, errors, submit, clearEdited } = useSubmit();
  const [told, setTold] = useState(false);
  const incomplete = needsDetails(user);
  const picksVehicle = user.role === 'rider' && user.status === 'pending_approval';

  const missing = [
    !user.phone && 'Your phone number',
    user.role === 'rider' && !user.rider?.vehicleType && 'How you deliver: on foot, motorcycle or car',
  ].filter((item) => item !== false);

  const save = () =>
    submit(
      {
        vehicleType: picksVehicle ? checks.vehicleType(vehicleType) : '',
        name: checks.name(name),
        phone: checks.phone(phone),
      },
      async () => {
        const result = await api.patch<{ user: User }>('/me', { name, phone, ...(picksVehicle && { vehicleType }) });
        setUser(result.user);
        await navigate(homeFor(result.user), { replace: true });
      },
    );

  return (
    <Frame
      title={incomplete ? 'Almost done' : 'Your details'}
      intro={incomplete ? 'We need a little more before you start.' : undefined}
    >
      {incomplete && !told && (
        <Popup title="You are signed in. Almost done!" button="Add it now" onClose={() => setTold(true)}>
          <p>We still need:</p>
          <ul>
            {missing.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
          <p>{user.role === 'rider' ? 'After that, we send your request to Tumana for approval.' : 'After that, you can order a delivery.'}</p>
        </Popup>
      )}
      <form
        className="stack"
        noValidate
        onChange={clearEdited}
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        {picksVehicle && <VehicleChoice legend="How will you deliver?" value={vehicleType} onChange={setVehicleType} error={errors.vehicleType} />}
        <Field name="name" label="Full name" autoComplete="name" value={name} onChange={setName} error={errors.name} />
        <Field
          name="phone"
          label="Phone number"
          type="tel"
          autoComplete="tel"
          placeholder="0712 345 678"
          value={phone}
          onChange={setPhone}
          error={errors.phone}
        />
        <FormError message={errors.form} />
        <SubmitButton busy={busy} busyText="Saving…">
          Save and continue
        </SubmitButton>
        <div className="actions">
          {!incomplete && (
            <Link to="/" className="link-button">
              Cancel
            </Link>
          )}
          <SignOutButton />
        </div>
      </form>
    </Frame>
  );
}
