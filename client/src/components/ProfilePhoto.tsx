import { Camera } from 'lucide-react';
import { useAuth, useUser } from '../auth/AuthContext';
import { api, type User } from '../lib/api';
import { photoForm } from '../lib/photo';
import { useSubmit } from '../lib/useSubmit';
import { FormError } from './form';
import { PhotoInput } from './PhotoInput';

export function ProfilePhoto() {
  const { photoUrl } = useUser();
  const { setUser } = useAuth();
  const { busy, errors, submit } = useSubmit();

  const upload = (file: File) =>
    submit({}, async () => {
      setUser((await api.post<{ user: User }>('/me/photo', await photoForm(file))).user);
    });

  return (
    <div className="stack">
      <div className="photo-row">
        {photoUrl ? (
          <img className="avatar" src={photoUrl} alt="You" referrerPolicy="no-referrer" />
        ) : (
          <div className="avatar">
            <Camera aria-hidden />
          </div>
        )}
        <div>
          <span className="hint">{photoUrl ? 'Customers see this photo.' : 'Add a clear photo of your face.'}</span>
          <PhotoInput
            className="link-button"
            label={busy ? 'Uploading…' : photoUrl ? 'Change photo' : 'Add a photo'}
            disabled={busy}
            onPhoto={(file) => void upload(file)}
          />
        </div>
      </div>
      <FormError message={errors.form} />
    </div>
  );
}
