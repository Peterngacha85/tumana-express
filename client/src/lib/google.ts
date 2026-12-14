import { api, API_URL, ApiError, setAccessToken, type SignedIn, type User } from './api';

const VERIFIER = 'tumana_google';
const base64url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');

/** Leaves for Google. The secret stays in this tab and proves later that it was us who started. */
export async function startGoogle(role: 'customer' | 'rider') {
  const verifier = base64url(crypto.getRandomValues(new Uint8Array(32)));
  sessionStorage.setItem(VERIFIER, verifier);
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  window.location.assign(`${API_URL}/auth/google?role=${role}&challenge=${base64url(new Uint8Array(hash))}`);
}

let finishing: Promise<User> | null = null;

/** Signs in when the person has just come back from Google. Null on every other page. */
export function finishGoogle(): Promise<User> | null {
  const ticket = new URLSearchParams(window.location.hash.slice(1)).get('ticket');
  if (window.location.pathname !== '/auth/callback' || !ticket) return null;
  finishing ??= swap(ticket).finally(() => {
    finishing = null;
  });
  return finishing;
}

async function swap(ticket: string): Promise<User> {
  try {
    const result = await api.post<SignedIn>('/auth/google-finish', { ticket, verifier: sessionStorage.getItem(VERIFIER) ?? '' });
    sessionStorage.removeItem(VERIFIER);
    setAccessToken(result.accessToken);
    return result.user;
  } catch (err) {
    if (!(err instanceof ApiError) || err.code === 'NETWORK') throw err;
    window.location.replace(`/login?error=${err.code}`);
    return new Promise(() => {}); // the page is on its way out
  }
}
