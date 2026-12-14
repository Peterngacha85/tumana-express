import type { CookieOptions } from 'express';

/** The part of an address that browsers treat as one site: app.tumanaexpress.com and api.tumanaexpress.com share theirs. */
const siteOf = (url: string) => new URL(url).hostname.split('.').slice(-2).join('.');

/**
 * Options for the sign-in cookies. Website and API on one site get the strict `lax` cookie. On two sites,
 * such as *.vercel.app and *.onrender.com, browsers only keep a cookie that is `none`, and some only when
 * it is also partitioned: tied to the website it was set from.
 */
export function signInCookie(websiteUrl: string, apiUrl: string, production: boolean): CookieOptions {
  const base = { httpOnly: true, path: '/auth' };
  return siteOf(websiteUrl) === siteOf(apiUrl)
    ? { ...base, sameSite: 'lax', secure: production }
    : { ...base, sameSite: 'none', secure: true, partitioned: true };
}
