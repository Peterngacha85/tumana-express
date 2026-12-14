import { useState } from 'react';
import { Link } from 'react-router';
import { Badge } from '../../components/Badge';
import { ConfirmButton } from '../../components/ConfirmButton';
import { Field, FormError, SubmitButton } from '../../components/form';
import { api, type User } from '../../lib/api';
import { formatDate } from '../../lib/format';
import { useLoad } from '../../lib/useLoad';
import { useSubmit } from '../../lib/useSubmit';
import { checks } from '../../lib/validate';
import { OutcomeMessage } from './parts';
import { useAction } from './useAction';

interface Admin extends User {
  /** Set in .env or Render, so it cannot be switched off here. */
  isMain: boolean;
  isYou: boolean;
}

export function Admins() {
  const { data, error, reload } = useLoad<{ admins: Admin[] }>('/admin/admins');
  const { busy, outcome, run } = useAction(() => void reload());

  return (
    <>
      <title>Admins · Tumana Express</title>
      <h1>Admins</h1>
      <OutcomeMessage outcome={outcome} />
      <section aria-labelledby="admins-title">
        <h2 id="admins-title">Who has access</h2>
        <FormError message={error} />
        <ul className="rows">
          {data?.admins.map((admin) => (
            <li key={admin.id} className="row">
              <div className="row-text">
                <div className="row-title">
                  <strong>{admin.name}</strong>
                  {admin.isYou && <Badge tone="neutral">You</Badge>}
                  {admin.isMain && <Badge tone="neutral">Main admin</Badge>}
                  {admin.status === 'suspended' && <Badge tone="bad">Switched off</Badge>}
                </div>
                <p className="muted">
                  {admin.email} · Added {formatDate(admin.createdAt)}
                </p>
                {admin.isYou && admin.isMain && <p className="hint">Your password is set in the server settings (.env or Render).</p>}
              </div>
              <div className="row-actions">
                {admin.isYou && !admin.isMain && <Link to="/change-password">Change password</Link>}
                {!admin.isYou && !admin.isMain && admin.status === 'active' && (
                  <ConfirmButton
                    label="Switch off"
                    question={`Sign ${admin.name} out and block access?`}
                    disabled={busy}
                    onConfirm={() =>
                      void run(() => api.post(`/admin/admins/${admin.id}/suspend`), `${admin.name} no longer has access.`)
                    }
                  />
                )}
                {admin.status === 'suspended' && (
                  <button
                    type="button"
                    className="button small secondary"
                    disabled={busy}
                    onClick={() => void run(() => api.post(`/admin/admins/${admin.id}/reactivate`), `${admin.name} has access again.`)}
                  >
                    Switch on
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      </section>
      <AddAdmin onAdded={() => void reload()} />
    </>
  );
}

function AddAdmin({ onAdded }: { onAdded: () => void }) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [added, setAdded] = useState('');
  const { busy, errors, submit, clearEdited } = useSubmit();

  const add = () => {
    setAdded('');
    return submit(
      { name: checks.name(name), email: checks.email(email), password: checks.newPassword(password, 12) },
      async () => {
        await api.post('/admin/admins', { name, email, password });
        setAdded(`${name.trim()} can now sign in as an admin. Give them the password yourself and ask them to change it.`);
        setName('');
        setEmail('');
        setPassword('');
        onAdded();
      },
    );
  };

  return (
    <section aria-labelledby="add-title">
      <h2 id="add-title">Add an admin</h2>
      <p className="muted">A new admin can do everything you can, including adding other admins.</p>
      <form
        className="stack panel"
        noValidate
        autoComplete="off"
        onChange={clearEdited}
        onSubmit={(e) => {
          e.preventDefault();
          void add();
        }}
      >
        <Field name="name" label="Full name" autoComplete="off" value={name} onChange={setName} error={errors.name} />
        <Field name="email" label="Email" type="email" autoComplete="off" value={email} onChange={setEmail} error={errors.email} />
        <Field
          name="password"
          label="First password"
          type="password"
          autoComplete="new-password"
          value={password}
          onChange={setPassword}
          error={errors.password}
          hint="At least 12 characters."
        />
        <FormError message={errors.form} />
        <SubmitButton busy={busy} busyText="Adding…">
          Add admin
        </SubmitButton>
        <OutcomeMessage outcome={added ? { ok: true, message: added } : null} />
      </form>
    </section>
  );
}
