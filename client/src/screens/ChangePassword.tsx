import { useState } from 'react';
import { Link } from 'react-router';
import { useUser } from '../auth/AuthContext';
import { Field, FormError, SubmitButton } from '../components/form';
import { Frame } from '../components/Frame';
import { api } from '../lib/api';
import { useSubmit } from '../lib/useSubmit';
import { checks } from '../lib/validate';

export function ChangePassword() {
  const user = useUser();
  const min = user.role === 'admin' ? 12 : 8;
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [done, setDone] = useState(false);
  const { busy, errors, submit, clearEdited } = useSubmit();

  if (done) {
    return (
      <Frame title="Password changed" intro="Any other device using this account has been signed out.">
        <Link to="/" className="button primary">
          Continue
        </Link>
      </Frame>
    );
  }

  const change = () =>
    submit(
      {
        currentPassword: checks.filled(currentPassword, 'Enter your current password'),
        newPassword: checks.newPassword(newPassword, min),
      },
      async () => {
        await api.post('/me/password', { currentPassword, newPassword });
        setDone(true);
      },
    );

  return (
    <Frame title="Change password">
      <form
        className="stack"
        noValidate
        onChange={clearEdited}
        onSubmit={(e) => {
          e.preventDefault();
          void change();
        }}
      >
        {/* Tells password managers which account this is. */}
        <input type="email" autoComplete="username" value={user.email} readOnly hidden />
        <Field
          name="currentPassword"
          label="Current password"
          type="password"
          autoComplete="current-password"
          value={currentPassword}
          onChange={setCurrentPassword}
          error={errors.currentPassword}
        />
        <Field
          name="newPassword"
          label="New password"
          type="password"
          autoComplete="new-password"
          value={newPassword}
          onChange={setNewPassword}
          error={errors.newPassword}
          hint={`At least ${min} characters.`}
        />
        <FormError message={errors.form} />
        <SubmitButton busy={busy} busyText="Changing…">
          Change password
        </SubmitButton>
        <div className="actions">
          <Link to="/" className="link-button">
            Cancel
          </Link>
        </div>
      </form>
    </Frame>
  );
}
