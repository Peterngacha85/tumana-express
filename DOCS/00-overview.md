# Tumana Express Rides and Deliveries: Overview

## What this is
A standalone MERN web app on a subdomain (app.tumanaexpress.com) that customers use to order a pickup and delivery, with live tracking. The WordPress site (tumanaexpress.com) keeps its marketing pages and has an "Order Delivery" button that sends people to the app.

## Brand
- Navy (headings, header cards, logo blue): about #1F3A6B (estimated, confirm from Elementor)
- Crimson (primary buttons, active states, accents): about #D6294A (estimated, confirm from Elementor)
- Background: soft off-white about #F5F7FA, with white cards and light gray borders
- Keep all colours in one palette file (see 05-setup-env.md) so they can be swapped in one place.
- Flat colours only, no gradients (same rule as CargoFleet).

## Users
1. **Customer.** Orders a delivery, watches it live, rates the rider, sees trip history.
2. **Rider.** Signs up, picks a vehicle type (foot, motorcycle, car), gets jobs, shares location, completes deliveries.
3. **Admin.** Approves riders, sets prices and the cash-on-delivery distance, sees every rider and every trip live, reviews full route history, and marks prepaid orders as paid.

## Scope for Phase 1
- Sign up and log in (email and password, plus Google)
- Customer order flow with price estimate
- Rider job acceptance and status updates
- Live map tracking (rider position, route line, ETA countdown)
- Ratings (customer rates rider after delivery; average shown when choosing or viewing a rider)
- Cash on delivery (short distance) and manual prepay (long distance)
- Admin dashboard: approvals, pricing, live map, trip history
- Mobile responsive throughout (phone first)

## Coming soon (show in UI, do not build yet)
- M-Pesa payments (structure ready, marked "Coming soon")
- Push or SMS notifications
- Multi-stop deliveries
- Courier handoff tracking for long-distance parcels (Phase 2 status flow)

## Stack
- Frontend: React + Vite + TypeScript, Leaflet maps, Socket.io client
- Backend: Node.js + Express + TypeScript, Socket.io, Mongoose
- Database: MongoDB Atlas (new cluster or database, separate from CargoFleet)
- Storage: Cloudinary (proof-of-delivery photos)
- Hosting: Vercel (frontend), Render (backend)
- Testing: Jest

## Build order
1. Setup and environment (05-setup-env.md)
2. Roles and auth (01-roles-and-auth.md)
3. Customer order flow (02-customer-flow.md)
4. Rider and admin screens (03-rider-and-admin.md)
5. Pricing, payments and tracking (04-pricing-payments-tracking.md)
