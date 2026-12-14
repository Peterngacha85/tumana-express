import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { useAuth } from '../auth/AuthContext';
import { Choices, Field, FormError, SubmitButton } from '../components/form';
import { Frame } from '../components/Frame';
import { GoogleButton } from '../components/GoogleButton';
import { VehicleChoice } from '../components/VehicleChoice';
import { api, type SignedIn, type VehicleType } from '../lib/api';
import { useSubmit } from '../lib/useSubmit';
import { checks } from '../lib/validate';

export function Signup() {
  const { signIn } = useAuth();
  // The choice lives in the address, so the website can link straight to /signup?role=rider.
  const [params, setParams] = useSearchParams();
  const role = params.get('role') === 'rider' ? 'rider' : 'customer';
  const isRider = role === 'rider';

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [vehicleType, setVehicleType] = useState<VehicleType | ''>('');
  const { busy, errors, submit, clearEdited } = useSubmit();

  const create = () =>
    submit(
      {
        vehicleType: isRider ? checks.vehicleType(vehicleType) : '',
        name: checks.name(name),
        phone: checks.phone(phone),
        email: checks.email(email),
        password: checks.newPassword(password),
      },
      async () => {
        const form = { role, name, phone, email, password, ...(isRider && { vehicleType }) };
        signIn(await api.post<SignedIn>('/auth/signup', form));
      },
    );

  return (
    <Frame
      title="Create an account"
      intro={isRider ? 'We review every rider before their first delivery.' : 'You can order as soon as you sign up.'}
    >
      <div className="stack">
        <Choices
          name="role"
          legend="I want to"
          options={[
            { value: 'customer', label: 'Send parcels' },
            { value: 'rider', label: 'Deliver parcels' },
          ]}
          value={role}
          onChange={(next) => setParams(next === 'rider' ? { role: next } : {}, { replace: true })}
        />
        <GoogleButton role={role}>Sign up with Google</GoogleButton>
        <div className="divider">or use your email</div>
        <form
          className="stack"
          noValidate
          onChange={clearEdited}
          onSubmit={(e) => {
            e.preventDefault();
            void create();
          }}
        >
          {isRider && <VehicleChoice legend="How will you deliver?" value={vehicleType} onChange={setVehicleType} error={errors.vehicleType} />}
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
            hint={isRider ? 'Customers call you on this number during a delivery.' : 'Your rider calls you on this number.'}
          />
          <Field name="email" label="Email" type="email" autoComplete="email" value={email} onChange={setEmail} error={errors.email} />
          <Field
            name="password"
            label="Password"
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={setPassword}
            error={errors.password}
            hint="At least 8 characters."
          />
          <FormError message={errors.form} />
          <SubmitButton busy={busy} busyText="Creating your account…">
            Create account
          </SubmitButton>
        </form>
        <p>
          Already have an account? <Link to="/login">Sign in</Link>
        </p>
      </div>
    </Frame>
  );
}
