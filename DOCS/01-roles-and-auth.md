# Roles and Authentication

## Roles
| Role | Who | Sign-up | Approval |
|------|-----|---------|----------|
| customer | Anyone ordering a delivery | Self (email or Google) | None, can order straight away |
| rider | Delivery person | Self (email or Google), then pick vehicle type | Admin approves |
| admin | Tumana staff | Main admin from environment variables, others added by any admin | Not needed |

## Vehicle types (riders only)
- `foot`: on foot, for small parcels and errands
- `motorcycle`: medium parcels
- `car`: large or heavy items

A rider has exactly one vehicle type. The admin can change it.

## Rider statuses
- `pending_approval` after sign-up. Cannot take jobs.
- `active` after admin approval. Can go online and accept jobs.
- `suspended` set by admin. Cannot go online.

## Customer statuses
- `active` on sign-up.
- `suspended` set by admin.

## Auth methods
1. **Email and password.** Passwords hashed with bcrypt (10 rounds).
2. **Google OAuth.** Sign in with Google. If the Google account is new, create a customer account. A rider signs up with Google, then completes the rider profile (vehicle type) before approval.

## Tokens
- Access token (JWT), 15 minutes.
- Refresh token, 30 days, stored as an httpOnly cookie.
- Socket.io connections authenticate with the same access token during the handshake.

## Admin accounts
- The main admins (one or two) come from environment variables and are created when the server starts (see 05-setup-env.md).
- Any admin can add more admins from the dashboard, with no limit. New admins have the same rights, including adding admins.
- An admin can switch another admin off, but not themselves or a main admin.
- Admin login uses email and password. Optional second factor: a 4-digit code from env, same as CargoFleet, can be added later if needed.

## Rate limiting
- Auth routes: 5 attempts per 15 minutes per IP.
- API: 100 requests per minute per user. Admins are not limited.

## Route guards
- `requireAuth`: valid token required.
- `requireRole(['rider'])`, `requireRole(['admin'])`, and so on.
- `requireActiveRider`: role is rider and status is active.

## Done when
- A customer can sign up with email and with Google, and log in.
- A rider can sign up, pick a vehicle type, and see "waiting for approval".
- An admin can approve a rider, after which the rider can log in and go online.
- Wrong roles get 403 on every protected route.
