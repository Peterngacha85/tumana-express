import { Volume2, VolumeX } from 'lucide-react';
import { SOUND_BUTTON, toggleSound, useSoundState } from '../lib/alerts';

const label = { on: 'Sound is on', off: 'Sound is off', blocked: 'Turn sound on' };

export function SoundButton() {
  const sound = useSoundState();
  const Icon = sound === 'on' ? Volume2 : VolumeX;
  return (
    <button type="button" className="sound-button" {...{ [SOUND_BUTTON]: '' }} onClick={() => void toggleSound()}>
      <Icon size={20} aria-hidden />
      <span>{label[sound]}</span>
    </button>
  );
}
