import { useSyncExternalStore } from 'react';
import { api } from './api';

/**
 * `iphone`: Apple only allows it after the site was added to the Home Screen.
 * `blocked`: the person said no to the browser, and only they can change that.
 */
export type PushState = 'checking' | 'unsupported' | 'iphone' | 'blocked' | 'off' | 'on';

let state: PushState = 'checking';
const listeners = new Set<() => void>();
const set = (next: PushState) => {
  state = next;
  listeners.forEach((listener) => listener());
};
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
export const usePushState = () => useSyncExternalStore(subscribe, () => state);

const isApplePhone = () =>
  /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.userAgent.includes('Macintosh') && navigator.maxTouchPoints > 1);

const register = async () => {
  await navigator.serviceWorker.register('/sw.js');
  return navigator.serviceWorker.ready;
};

async function tellServer(subscription: PushSubscription) {
  const { endpoint, keys } = subscription.toJSON();
  await api.post('/me/push', { endpoint, keys });
}

/** Runs when someone is signed in: says what is possible here, and ties this browser to their account. */
export async function checkPush() {
  if (!('serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window)) {
    return set(isApplePhone() ? 'iphone' : 'unsupported');
  }
  if (Notification.permission === 'denied') return set('blocked');
  try {
    const subscription = await (await register()).pushManager.getSubscription();
    if (!subscription || Notification.permission !== 'granted') return set('off');
    await tellServer(subscription);
    set('on');
  } catch {
    set('off');
  }
}

/** Has to be called from a tap, or the browser does not ask. Throws with a message for the person. */
export async function turnPushOn() {
  const answer = await Notification.requestPermission();
  if (answer === 'denied') return set('blocked');
  if (answer !== 'granted') return;
  const [registration, { publicKey }] = await Promise.all([register(), api.get<{ publicKey: string }>('/me/push')]);
  const ask = () => registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: publicKey });
  let subscription: PushSubscription;
  try {
    subscription = await ask().catch(async () => {
      // Left over from other server keys. Start afresh once.
      await (await registration.pushManager.getSubscription())?.unsubscribe();
      return ask();
    });
  } catch {
    throw new Error('This browser did not allow notifications. Try Chrome, or check the browser settings.');
  }
  await tellServer(subscription);
  set('on');
}

export async function turnPushOff() {
  const subscription = await (await register()).pushManager.getSubscription();
  if (subscription) {
    await api.post('/me/push/off', { endpoint: subscription.endpoint });
    await subscription.unsubscribe();
  }
  set('off');
}
