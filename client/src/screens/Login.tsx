import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { useAuth } from '../auth/AuthContext';
import { Field, FormError, SubmitButton } from '../components/form';
import { Frame } from '../components/Frame';
import { GoogleButton } from '../components/GoogleButton';
import { api, type SignedIn } from '../lib/api';
import { useSubmit } from '../lib/useSubmit';
import { checks } from '../lib/validate';

/** Reasons the server gives when it sends someone back from Google. */
const googleErrors: Record<string, string> = {
  GOOGLE_NOT_CONFIGURED: 'Google sign-in is not available yet. Use your email instead.',
  ADMIN_PASSWORD_ONLY: 'Admins sign in with email and password.',
  ACCOUNT_SUSPENDED: 'This account is suspended. Please call us.',
  EMAIL_NOT_VERIFIED: 'Your Google email address is not verified.',
  EMAIL_TAKEN: 'This email is linked to another Google account.',
  RATE_LIMITED: 'Too many attempts. Please wait a few minutes and try again.',
};

export function Login() {
  const { signIn } = useAuth();
  const [params, setParams] = useSearchParams();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const { busy, errors, submit, clearEdited } = useSubmit();

  const code = params.get('error');
  const googleError = code ? (googleErrors[code] ?? 'Google sign-in did not finish. Please try again.') : undefined;

  return (
    <Frame title="Sign in" intro="Welcome back.">
      <div className="stack">
        <FormError message={errors.form ?? googleError} />
        <form
          className="stack"
          noValidate
          onChange={clearEdited}
          onSubmit={(e) => {
            e.preventDefault();
            if (code) setParams({}, { replace: true });
            void submit(
              { email: checks.email(email), password: checks.filled(password, 'Enter your password') },
              async () => signIn(await api.post<SignedIn>('/auth/login', { email, password })),
            );
          }}
        >
          <Field name="email" label="Email" type="email" autoComplete="email" value={email} onChange={setEmail} error={errors.email} />
          <Field
            name="password"
            label="Password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={setPassword}
            error={errors.password}
          />
          <SubmitButton busy={busy} busyText="Signing in…">
            Sign in
          </SubmitButton>
        </form>
        <div className="divider">or</div>
        <GoogleButton role="customer">Continue with Google</GoogleButton>
        <p>
          New to Tumana? <Link to="/signup">Create an account</Link>
        </p>
      </div>
    </Frame>
  );
}
