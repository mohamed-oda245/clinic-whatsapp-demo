# Clinic WhatsApp assistant — demo

[![tests](https://github.com/mohamed-oda245/clinic-whatsapp-demo/actions/workflows/tests.yml/badge.svg)](https://github.com/mohamed-oda245/clinic-whatsapp-demo/actions/workflows/tests.yml)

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
node test/check.js                                  # 150 checks on the engine, no dependencies
node test/browser.mjs http://localhost:8099/        # 54 checks in real Chrome at 390 and 1280 px
node test/chat-layer.test.js                        # 25 checks on the layer, network mocked
node test/layer-proof.mjs                           # 4 end-to-end proofs of the layer behind a local proxy
```

Serve with `cd . && python3 -m http.server 8099` (the browser and proof scripts start their own server).

`.github/workflows/tests.yml` runs `test/check.js` and `test/chat-layer.test.js` on every push: 150 engine checks and 25 chat-layer checks. The suite was shown to fail before the badge went up: multiplying the price in the `priceOne` reply by ten failed four of the 150, the price checks for a single service, a service after a greeting, and two greetings-then-question turns.

The two Chrome scripts need `puppeteer-core` (`npm i puppeteer-core`) and a Chrome binary (`CHROME=/usr/bin/google-chrome` by default). `test/check.js` and `test/chat-layer.test.js` need nothing.

## The conversation layer (off by default)

`chat-layer.js` is a model layer over the engine. It is **disabled on the live page**: with no proxy configured it does nothing and the engine answers every message, exactly as before.

How it behaves when it is switched on:

- The engine answers first. Anything the pattern engine recognises never reaches the network.
- Only a message the engine cannot route is sent to the model, which returns an intent and a short sentence.
- If the intent is a topic the engine owns (price, hours, branches, doctors, services, booking, insurance, payment, parking, cancellation), the **engine** answers from its own table and the model's words are thrown away. The model never states a price.
- If the intent is ordinary conversation, the model's sentence is used, but only after a check: any number that is not in the clinic knowledge block, any self-reference, any medical advice, or anything over 260 characters is discarded and the engine answers instead.
- Timeout is 2 seconds. No proxy, a rate limit, an error, a malformed reply or a slow answer all fall back to the engine with nothing shown to the patient.

**Why it is off:** the key must not live in a public page. The provider endpoints tried for a keyless browser call (pollinations) now answer `403 Missing Turnstile token`, so there is no keyless route, and there is no server-side host available for this demo. A proxy is the only correct way to turn it on.

### Turning it on

Host this contract anywhere that runs a server (15 lines), then set `window.CLINIC_LLM_PROXY` to its URL before `chat-layer.js` loads:

```
POST <proxy>   {"messages":[{"role":"system","content":"..."},{"role":"user","content":"..."}],"max_tokens":220,"temperature":0.3}
 -> 200        {"choices":[{"message":{"content":"{\"intent\":\"price\",\"answer\":\"...\"}"}}]}
```

The proxy adds the provider key server-side and forwards to any OpenAI-compatible provider. Never put the key in this repository.

Tests: `node test/chat-layer.test.js` (25 checks, network mocked: routing, the number guard, medical guard, timeout, four failure modes, no key in any file) and `node test/layer-proof.mjs` (a real browser against a 40-line local proxy that plays the provider, so the whole path is exercised with no key: a routed price question answered by the engine, small talk in the model's words, a handoff reaching the report).
