let audio: AudioContext | null = null;

/** Browsers only allow sound after a tap, so call this from one. */
export function allowSound() {
  audio ??= new AudioContext();
  void audio.resume();
}

/** Two short beeps and a buzz. Silent where the browser does not allow it. */
export function ring() {
  if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.([300, 150, 300]);
  if (audio?.state !== 'running') return;
  for (const delay of [0, 0.3]) {
    const tone = audio.createOscillator();
    const volume = audio.createGain();
    tone.frequency.value = 880;
    volume.gain.value = 0.3;
    tone.connect(volume).connect(audio.destination);
    tone.start(audio.currentTime + delay);
    tone.stop(audio.currentTime + delay + 0.18);
  }
}
