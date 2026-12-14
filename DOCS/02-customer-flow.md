# Customer Flow

Keep it to one simple path. Mobile first.

## Screens
1. **Home**: big "Order a delivery" button, recent trips list.
2. **New order**
   - Pickup location (search box or tap on map, with "use my location")
   - Drop-off location (same)
   - Package size: small, medium, large (maps to vehicle type)
   - Vehicle choice: foot, motorcycle, car (default suggested from package size, customer can change)
   - Notes (optional, one line)
   - Receiver name and phone
   - Price estimate (per-km, see 04-pricing-payments-tracking.md)
   - Payment: Cash on delivery (live). Prepay with M-Pesa (shown as "Coming soon", or "manual, call us" for long distance).
   - Button: "Confirm order"
3. **Finding a rider**: spinner, "Looking for a rider nearby", cancel button.
4. **Live trip**
   - Map with pickup and drop-off pins
   - Rider marker moving live, with route line from rider to pickup (before pickup) or pickup to drop-off (after pickup)
   - Countdown card: "Arriving in 6 min" (updates from rider position and average speed)
   - Rider card: name, photo, vehicle type, average rating and number of deliveries, call button, WhatsApp button
   - Status timeline: Accepted, Heading to pickup, Picked up, On the way, Delivered
5. **Rate your rider** (after delivery): 1 to 5 stars, optional short comment, submit.
6. **Trip history**: list with status, date, price, and a tap to view details and receipt.
7. **Profile**: name, phone, sign out.

## Rider selection
- Default: system assigns the nearest available rider of the chosen vehicle type.
- Each job card shows the rider's average rating and number of deliveries, so the customer knows who is coming.
- Phase 1 keeps it to one matched rider. Customers do not browse a list of riders.

## Ratings shown to customers
- Average rating (one decimal) and total number of rated deliveries, for example "4.7 from 23 deliveries".
- New riders with no ratings show "New rider".

## Statuses the customer sees
`searching` → `accepted` → `heading_to_pickup` → `picked_up` → `on_the_way` → `delivered`
Also: `cancelled` (with reason), `no_rider_found`.

## Cancellation
- Customer can cancel before pickup, free within 2 minutes of accepting.
- After pickup, cancellation is by admin only.

## Rules
- Pickup and drop-off required. Other fields optional where noted.
- Price is shown before confirming. Price is final once the order is confirmed.
- If distance is above the cash-on-delivery cutoff (default 20 km, set by admin), the order flow asks for prepayment and shows the manual payment message.

## Done when
- Customer can place an order from a phone in under a minute.
- Customer sees the rider move on the map and the countdown update.
- Customer can rate and see trip history.
