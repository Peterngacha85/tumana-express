# Setup, Environment and Deployment

## Principle
Same variable names as CargoFleet, but every value is new. Separate MongoDB database, separate Cloudinary folder, fresh JWT secrets, separate Google OAuth client. One leak or one bad deploy must not touch both clients.

## Environment variables (server `.env`)

```
# App
NODE_ENV=development
PORT=5000
HOST=0.0.0.0
TIMEZONE=Africa/Nairobi
LOG_LEVEL=info

# URLs
FRONTEND_URL=http://localhost:5173
PUBLIC_API_URL=http://localhost:5000
WEBSOCKET_ORIGIN=http://localhost:5173
CORS_ORIGINS=http://localhost:5173,https://app.tumanaexpress.com

# Database
MONGODB_URI=mongodb+srv://USER:PASS@tumana-cluster.xxxxx.mongodb.net/tumana_express

# Auth
JWT_ACCESS_SECRET=change_me_long_random
JWT_REFRESH_SECRET=change_me_different_long_random
JWT_ACCESS_EXPIRES=15m
JWT_REFRESH_EXPIRES=30d
BCRYPT_ROUNDS=10

# Google OAuth (new client for Tumana)
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
GOOGLE_CALLBACK_URL=http://localhost:5000/auth/google/callback

# Main admins (plain passwords, 12+ characters; stored hashed)
ADMIN_1_EMAIL=
ADMIN_1_PASSWORD=
ADMIN_2_EMAIL=
ADMIN_2_PASSWORD=

# Cloudinary (new folder/account for Tumana)
CLOUDINARY_CLOUD_NAME=
CLOUDINARY_API_KEY=
CLOUDINARY_API_SECRET=
CLOUDINARY_FOLDER=tumana-express

# Uploads
MAX_UPLOAD_MB=5
ALLOWED_IMAGE_TYPES=image/jpeg,image/png,image/webp

# Rate limits
RATE_LIMIT_AUTH_WINDOW_MIN=15
RATE_LIMIT_AUTH_MAX=5
RATE_LIMIT_API_PER_MIN=100

# Business rules (defaults; admin can change in DB)
CASH_ON_DELIVERY_MAX_KM=20
MIN_FARE_KES=150

# Maps / distance (pick one)
DISTANCE_PROVIDER=osrm
GOOGLE_MAPS_API_KEY=

# Payments (coming soon, leave empty)
MPESA_ENABLED=false
```

## Frontend `.env`

```
VITE_API_URL=http://localhost:5000
VITE_WS_URL=http://localhost:5000
VITE_GOOGLE_CLIENT_ID=
VITE_MAP_TILE_URL=https://tile.openstreetmap.org/{z}/{x}/{y}.png
```

## Palette file (single source of colours)
`src/styles/tokens.ts`:
```ts
export const colors = {
  navy: '#1F3A6B',     // estimated, confirm from Elementor
  crimson: '#D6294A',  // estimated, confirm from Elementor
  background: '#F5F7FA',
  surface: '#FFFFFF',
  border: '#E5E7EB',
  textPrimary: '#1F2937',
  textMuted: '#6B7280',
};
```

## Folder structure
```
tumana-express/
  client/   (React + Vite + TS)
  server/   (Express + TS)
  docs/     (these markdown files)
```

## Local setup order
1. Create the MongoDB Atlas cluster or database for Tumana.
2. Create the Google OAuth client with redirect to the callback URL.
3. Create the Cloudinary folder.
4. Fill `.env` files.
5. Nothing to seed by hand: the server creates the main admins and default pricing when it starts.
6. Start server, then client.

## Deployment
- Frontend on Vercel, custom domain `app.tumanaexpress.com`.
- Backend on Render, its own URL (for example api.tumanaexpress.com).
- In the WordPress site, the "Order Delivery" button links to `https://app.tumanaexpress.com`.
- Set all server env vars in the Render dashboard. Never commit `.env`.

## Done when
- Both apps run locally with no shared secrets with CargoFleet.
- Frontend can reach backend and receive live socket events.
- The WordPress button opens the app on the subdomain.
