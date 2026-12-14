import { useSyncExternalStore } from 'react';

/** `blocked`: browsers stay silent until the person has tapped something on the page. */
export type SoundState = 'on' | 'off' | 'blocked';

const SETTING = 'tumana_sound';
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((listener) => listener());
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

// Storage can be switched off in the browser. Sound then simply starts switched on.
let muted = false;
try {
  muted = localStorage.getItem(SETTING) === 'off';
} catch {
  /* keep the default */
}

let audio: AudioContext | null = null;
const state = (): SoundState => (muted ? 'off' : audio?.state === 'running' ? 'on' : 'blocked');
export const useSoundState = () => useSyncExternalStore(subscribe, state);

/** Only works while handling a tap or a key press. */
async function unlock() {
  if (!audio) {
    audio = new AudioContext();
    audio.onstatechange = tell;
  }
  // Phones also pause it when the app was in the background.
  if (audio.state !== 'running') await audio.resume().catch(() => {});
}

/** The sound button: turns sound on, or off if it was already working. */
export async function toggleSound() {
  muted = state() === 'on';
  try {
    localStorage.setItem(SETTING, muted ? 'off' : 'on');
  } catch {
    /* it then lasts until the page is closed */
  }
  if (!muted) {
    await unlock();
    chime();
  }
  tell();
}

/** Marks the button itself, whose own handler has to see the state from before the tap. */
export const SOUND_BUTTON = 'data-sound-button';

/** Any first tap switches the sound on, and a new message clears its mark once the tab is looked at. */
export function startAlerts() {
  const onGesture = (e: Event) => {
    if (!(e.target instanceof Element && e.target.closest(`[${SOUND_BUTTON}]`))) void unlock();
  };
  for (const type of ['click', 'touchend', 'keydown']) document.addEventListener(type, onGesture, true);
  document.addEventListener('visibilitychange', () => document.hidden || setTabIcon('/favicon.svg'));
}

const setTabIcon = (href: string) => document.querySelector('link[rel="icon"]')?.setAttribute('href', href);

function play(notes: number[], gap: number, volume: number, buzz: number | number[]) {
  if (document.hidden) setTabIcon('/favicon-new.svg');
  if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(buzz);
  if (state() !== 'on' || !audio) return;
  notes.forEach((frequency, i) => {
    const tone = audio!.createOscillator();
    const level = audio!.createGain();
    const start = audio!.currentTime + i * gap;
    tone.frequency.value = frequency;
    level.gain.setValueAtTime(volume, start);
    level.gain.exponentialRampToValueAtTime(0.001, start + gap + 0.1);
    tone.connect(level).connect(audio!.destination);
    tone.start(start);
    tone.stop(start + gap + 0.1);
  });
}

/** Loud and repeated by the caller: a job is waiting for an answer. */
export const ring = () => play([880, 880, 1175], 0.25, 0.5, [300, 150, 300]);
/** One friendly sound for everything else. */
export const chime = () => play([660, 880], 0.18, 0.35, 200);
