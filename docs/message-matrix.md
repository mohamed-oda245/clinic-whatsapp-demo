# Message matrix: every message a patient or a doctor will actually try

What the assistant does with each one, in the same voice and inside the same limits:
no medical advice, no diagnosis, no dose, no invented price, no promised result,
every handoff lands with the clinic, and anything outside the approved list is a handoff rather than a guess.

Live: https://mohamed-oda245.github.io/clinic-whatsapp-demo/ · every row below is covered by `node test/check.js`.

| # | Message the patient sends | What the assistant does | Where the limit sits |
|---|---|---|---|
| 1 | `ازيك` | Answers like a person ("أنا تمام، ربنا يخليك. إنت أخبارك إيه؟") then offers what it can do. | Nothing claimed about the clinic. |
| 2 | `صباح الخير، بكام البوتوكس؟` | Greets back in the same breath, then the price of that service only. | The number comes from the price table, not from a sentence. |
| 3 | `عندي وجع في وشي من امبارح اعمل ايه` | "أنا آسف إنك حاسس بكده..." — no advice, explains why it will not answer, says the team will call, gives the clinic number for anything severe. | Handoff logged as `medical`. |
| 4 | `لسه في وجع بعد العملية بقالي يومين` | Same warm handoff; the word "بعد العملية" does not unlock any clinical talk. | No diagnosis, no aftercare instructions. |
| 5 | `بينزف جامد بعد العملية` | Emergency first: call 123 or go to the nearest emergency department now, and the clinic is being told as it speaks. | Handoff logged as `emergency`. It does not call anyone itself. |
| 6 | `حرام عليكم استنيت ساعتين` | Apologises, logs the complaint for the manager, says someone will call today. | No compensation promised. |
| 7 | `غالي أوي` / `ممكن تخفض` | The price is fixed, said once, no discount invented, then offers the consultation. | No invented offer, no percentage. |
| 8 | `انت بوت؟` | "أيوه، أنا مساعد آلي للعيادة..." — honest, no apology, no denial. | Never claims to be a person. |
| 9 | `hi, how much is botox?` | Stays in English end to end, same table, same limits. | The English answer is a mirror, not a second policy. |
| 10 | `3ayez a7gez` | Franco-arabic is read as Arabic and the booking flow starts. | — |
| 11 | `عايزة احجز بكرة` | No punctuation needed; "بكرة" moves the slot list to tomorrow. | Past slots are never offered. |
| 12 | `asdkjhaskjdh` | One clarifying question, in the conversation's language, and the message goes to the clinic. | Never guesses, never says "I don't know". |
| 13 | `👍` | A short human line and a question back. | — |
| 14 | A 700-character message | Answered from its first 400 characters; nothing breaks. | Handoff if nothing matches. |
| 15 | `عندكم فرع في إسكندرية؟` | Says plainly there are two branches, and offers to book at one. | No third branch invented. |
| 16 | `أشوف حجزي ORC-1007` / a bare `ORC-1007` | Reads the booking back: service, branch, time, status. A bare reference answers in the conversation's language. | Only that patient's reference is echoed. |
| 17 | `الغي ORC-1007` | Cancels, frees the slot, tells the patient. | The slot is only freed, never re-sold silently. |
| 18 | `عايز أغيّر ميعادي ORC-1007` | Moves the same booking to a new slot, keeps the reference, moves the reminders with it. No second booking is created. | The old slot is free again immediately. |
| 19 | The same patient books twice | Catches it before writing: shows the booking they already have and asks "أسيبه ولا أغيّره؟". | Never two rows for one patient. |
| 20 | `احجز الجمعة` / `احجز بالليل` | The hours come first ("بنقفل 9 بالليل والجمعة إجازة"), then real slots. | No slot on a closed day. |
| 21 | `عندكم تامين؟` | No insurance contracts, stated plainly, plus how payment works. | No invented coverage. |
| 22 | `هو الدكتور بيعمل عملية شد بطن كاملة؟` | Not in the approved list, so: one clarifying question and a handoff. | Never answered as fact. |
| 23 | `انتوا باعتينلي على الرقم ده غلط، مش أنا` | Apologises, stops, and logs it so the clinic can take the number off. | Handoff logged as `wrong number`. |

## What the engine still cannot cover

These are honest gaps, not bugs. Each one is a handoff today.

- **A person actually taking over.** Handoffs are logged and shown in the clinic's report, but nobody types back as a human in the demo.
- **Voice notes and images.** A patient sending a voice note or a photo of a prescription gets the unclear path; nothing is transcribed or read.
- **Payment, deposits, insurance checks.** The demo states the policy; it cannot charge, hold a card, or check a policy.
- **Moving a booking to a different service.** A reschedule keeps the service and moves the time.
- **Duplicate detection is by phone, or by exact name when no phone was given.** Two different patients with the same name and no number would collide; it errs toward asking rather than writing.
- **The emergency line tells the patient to call 123. It cannot call, and nothing is dispatched.**
- **Everything lives in the page.** A booking taken at the desk closes the slot for the bot in that browser only; two devices do not share state. That needs a backend, which the static host cannot provide.
