# Rider and Admin

## Rider app (mobile first)

### Screens
1. **Sign up**: name, phone, vehicle type (foot, motorcycle, car), photo, Google or email.
2. **Waiting for approval**: shows status and a message from admin if rejected.
3. **Home (online toggle)**
   - Big Online or Offline switch
   - Today's earnings and number of deliveries
   - Map showing own position
4. **Incoming job card**
   - Pickup and drop-off addresses, distance, estimated price, package size
   - Accept or decline buttons
   - Auto-decline after 30 seconds
5. **Active job**
   - Route map with turn-by-turn handoff button (opens Google Maps)
   - Status buttons in order: Arrived at pickup, Picked up, Arrived at drop-off, Delivered
   - Call or WhatsApp customer
   - Proof-of-delivery photo (uploaded to Cloudinary) required before "Delivered"
   - Cash collected field (for cash on delivery)
6. **Earnings**: list of completed deliveries with amount and date.
7. **Profile**: vehicle type (read-only for rider, admin changes it), rating average.

### Location sharing
- While online, the app sends location every 3 seconds during an active job, every 30 seconds when idle.
- Location updates go over Socket.io. Stored in location history, auto-deleted after 30 days.

### Rider rules
- Cannot go online unless status is active.
- Cannot accept a job while another is active.
- Must upload proof photo to complete a delivery.

## Admin dashboard (desktop first, responsive)

### Screens
1. **Live map**
   - Every online rider as a marker, colour by vehicle type
   - Active trips shown as lines from pickup to drop-off
   - Click a rider to see details and current trip
2. **Trips**
   - Table with filters (status, date, rider, customer)
   - Trip detail page with full route history (path drawn from location history), status timeline, photos, ratings, payment
3. **Riders**
   - Pending approvals (approve or reject with reason)
   - All riders with status, vehicle type, rating, delivery count
   - Suspend or reactivate; change vehicle type
4. **Customers**
   - List, search, suspend
5. **Pricing and settings**
   - Base fee and per-km rate for each vehicle type
   - Cash-on-delivery distance cutoff (default 20 km)
   - Payment mode for long-distance orders: manual (live), M-Pesa (coming soon)
6. **Payments**
   - Prepaid orders waiting for payment, with "Mark as paid" button
   - Cash collected from riders, mark as handed over
7. **Reports** (Phase 1 simple): deliveries per day, revenue per day, top riders.

### Admin rules
- Route history only visible to admin, never to customers.
- Admin actions are logged with timestamp and admin id.

## Done when
- A rider can sign up, get approved, go online, accept a job, complete it with a photo.
- Admin sees the rider move live and can open the full route after delivery.
- Admin can change prices and the cash-on-delivery cutoff without a code change.
