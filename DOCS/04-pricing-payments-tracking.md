# Pricing, Payments and Tracking

## Pricing (per kilometre)
Price = base fee + (distance in km × per-km rate), for the chosen vehicle type.

Starting defaults (admin can change them anytime, stored in the database, not in code):

| Vehicle | Base fee (KES) | Per km (KES) |
|---------|----------------|--------------|
| foot | 100 | 30 |
| motorcycle | 150 | 50 |
| car | 300 | 80 |

These are placeholder numbers to make the app work. Confirm real rates with Peter before launch.

### Distance
- Calculated from pickup and drop-off coordinates using the road-distance API (Google Distance Matrix or OSRM, pick one in setup).
- Shown to customer as an estimate. Final price uses the actual route distance recorded on the trip.
- Works across Kenya, not only Nairobi.

- On foot is only offered up to 5 km by road. Longer trips need a motorcycle or car.

### Minimum charge
- Each order has a minimum fare (admin setting, default KES 150).

## Payments

### Short distance (at or below the cash-on-delivery cutoff)
- Payment mode: `cash_on_delivery`.
- Rider collects cash from the receiver on drop-off.
- Rider records the amount collected. Admin reconciles later.

### Long distance (above the cutoff, default 20 km)
- Payment mode: `prepaid_manual` for now.
- Customer sees: "For long distance, please pay before dispatch. Call us to arrange payment." with the admin phone number.
- Admin marks the order as paid after receiving payment outside the app.
- Dispatch is blocked until the order is marked paid.

### M-Pesa (coming soon)
- Show a disabled "Pay with M-Pesa" option with "Coming soon".
- Data model already has `payment_method: 'mpesa'` and `payment_status` so it plugs in later.
- Do not build the Daraja integration in Phase 1.

### Payment states
`unpaid` → `paid` (manual or M-Pesa later), and `cod_collected` for cash on delivery.

## Tracking

### Rider location
- Socket.io event `location:update` with lat, lng, heading, speed, timestamp.
- Server stores location history (TTL 30 days) and broadcasts to the trip room.

### Customer map
- Subscribes to the trip room only.
- Draws the rider marker, moves it smoothly between updates (requestAnimationFrame interpolation, same as CargoFleet).
- Route line: from rider to pickup before pickup, then pickup to drop-off after.
- ETA: remaining route distance divided by average speed of the last few minutes, shown as a countdown. Fallback to 25 km/h in town if speed is missing.

### Admin map
- Subscribes to the admin room, sees all online riders and all active trips.
- Full route history for a finished trip is drawn from stored location points.

### Privacy
- Customers see rider position only for their own active trip.
- Customers never see route history.

## Done when
- Price estimate matches the formula for each vehicle type.
- Changing a rate in admin changes new estimates without a redeploy.
- A cash order completes with no payment step beyond cash recording.
- A long-distance order cannot be dispatched until admin marks it paid.
- Customer sees the rider move and the countdown change.
