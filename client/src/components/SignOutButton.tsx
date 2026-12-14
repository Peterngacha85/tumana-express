import { useState } from 'react';
import { useAuth } from '../auth/AuthContext';

export function SignOutButton() {
  const { signOut } = useAuth();
  const [failed, setFailed] = useState(false);
  return (
    <button
      type="button"
      className="link-button"
      onClick={() => {
        setFailed(false);
        signOut().catch(() => setFailed(true));
      }}
    >
      {failed ? 'Could not sign out. Try again' : 'Sign out'}
    </button>
  );
}
