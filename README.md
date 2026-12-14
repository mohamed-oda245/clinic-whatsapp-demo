# Clinic WhatsApp assistant — demo

A browser demo of a clinic's WhatsApp assistant, shaped like a phone so it can be shown on one.

**Live:** https://mohamed-oda245.github.io/clinic-whatsapp-demo/

## What it is

A simulation. The clinic, the branches, the patients, the prices and the daily numbers are invented and labelled as invented on the page. Nothing is sent: no WhatsApp message, no SMS, no calendar entry, no network call. The replies come from a scripted answer list, not from a live model.

## What it shows

- **Chat** — a patient writes in Arabic, English or franco-arabic; the assistant answers prices, hours, both branches, doctors, services, payment, parking, insurance, offers and booking. Medical questions get no advice and go to a person. Anything outside the answer list is logged for a person and never left unanswered.
- **Booking** — service, branch, one of the free slots, name, phone, then a 10-minute hold and a reference like `ORC-1007` the patient can repeat back. The reference can be looked up and the booking cancelled.
- **Callback** — two hours after a booking (or 45 minutes before the visit, whichever is sooner) the clinic calls; the call shows in the chat and in the clinic's list.
- **Daily report** — messages answered, bookings split by branch, confirmation calls, arrivals, no-shows, cancellations, hand-offs and the top questions, as the WhatsApp message the clinic receives at 9 pm.
- **Sheet** — the patient rows the assistant reads and writes: name, mobile, branch, service, slot, reference, status.

## Tests

```
node test/check.js                                  # 74 checks on the engine, no dependencies
node test/browser.mjs http://localhost:8099/        # 36 checks in real Chrome at 390 and 1280 px
```

Serve with `cd . && python3 -m http.server 8099`.
