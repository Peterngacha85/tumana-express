export const API_URL: string = import.meta.env.VITE_API_URL ?? 'http://localhost:5000';

export type VehicleType = 'foot' | 'motorcycle' | 'car';

export interface User {
  id: string;
  role: 'customer' | 'rider' | 'admin';
  status: 'pending_approval' | 'active' | 'suspended';
  name: string;
  email: string;
  phone: string | null;
  photoUrl: string | null;
  createdAt: string;
  rider?: {
    vehicleType: VehicleType | null;
    rejectionReason: string | null;
    isOnline: boolean;
    rating: { average: number | null; count: number };
    deliveryCount: number;
    activeOrderId: string | null;
  };
}

export interface SignedIn {
  accessToken: string;
  user: User;
}

export class ApiError extends Error {
  readonly code: string;
  /** Message per form field, when the server rejected the form. */
  readonly fields: Record<string, string>;

  constructor(code: string, message: string, fields: Record<string, string> = {}) {
    super(message);
    this.code = code;
    this.fields = fields;
  }
}

// Kept in memory only, so a script on the page cannot read it from storage. After a reload the
// httpOnly refresh cookie gets a new one.
let accessToken: string | null = null;
export const setAccessToken = (token: string | null) => {
  accessToken = token;
};

export const getAccessToken = () => accessToken;

let onSessionEnded = () => {};
export const setOnSessionEnded = (handler: () => void) => {
  onSessionEnded = handler;
};

/** True when the server said no, as opposed to being unreachable or broken. */
export const isSessionOver = (err: unknown) =>
  err instanceof ApiError && ['SESSION_EXPIRED', 'ACCOUNT_SUSPENDED'].includes(err.code);

async function send(method: string, path: string, body?: object): Promise<Response> {
  const isForm = body instanceof FormData;
  try {
    return await fetch(API_URL + path, {
      method,
      credentials: 'include',
      headers: {
        ...(accessToken && { Authorization: `Bearer ${accessToken}` }),
        ...(body && !isForm && { 'Content-Type': 'application/json' }),
      },
      body: isForm ? body : body && JSON.stringify(body),
    });
  } catch {
    throw new ApiError('NETWORK', 'We cannot reach Tumana right now. Check your internet connection and try again.');
  }
}

async function read<T>(response: Response): Promise<T> {
  if (response.status === 204) return undefined as T;
  const body = await response.json().catch(() => null);
  if (response.ok) return body as T;
  const error = body?.error;
  const fields: Record<string, string> = {};
  if (error?.code === 'VALIDATION') for (const { field, message } of error.details) fields[field] ??= message;
  throw new ApiError(error?.code ?? 'INTERNAL', error?.message ?? 'Something went wrong. Please try again.', fields);
}

let refreshing: Promise<User> | null = null;
/** Gets a new access token from the cookie. Calls made at the same time share one request. */
export function refresh(): Promise<User> {
  refreshing ??= send('POST', '/auth/refresh')
    .then((r) => read<SignedIn>(r))
    .then((result) => {
      setAccessToken(result.accessToken);
      return result.user;
    })
    .finally(() => {
      refreshing = null;
    });
  return refreshing;
}

function endIfOver(err: unknown): never {
  if (isSessionOver(err)) onSessionEnded();
  throw err;
}

/** Calls the API. An expired access token is renewed once without the user noticing. */
async function call<T>(method: string, path: string, body?: object): Promise<T> {
  let response = await send(method, path, body);
  if (response.status === 401 && !path.startsWith('/auth/')) {
    await refresh().catch(endIfOver);
    response = await send(method, path, body);
  }
  // An account can also be switched off while someone is using it.
  return read<T>(response).catch(endIfOver);
}

export const api = {
  get: <T>(path: string) => call<T>('GET', path),
  post: <T>(path: string, body?: object) => call<T>('POST', path, body),
  patch: <T>(path: string, body: object) => call<T>('PATCH', path, body),
};

export const googleUrl = (role: 'customer' | 'rider') => `${API_URL}/auth/google?role=${role}`;
