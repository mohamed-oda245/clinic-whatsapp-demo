// node test/check.js — drives the real engine, no browser needed.
const E = require("../engine.js");
const C = require("../data.js");
let n = 0, fail = 0;
const ok = (name, cond, detail) => { n++; if (!cond) fail++; console.log((cond ? "PASS " : "FAIL ") + name + (cond || detail === undefined ? "" : "  -> " + detail)); };
const last = s => { const m = [...s.messages].reverse().find(x => x.from === "bot" && x.kind !== "call"); return m ? m.text : ""; };
const book = (s, svcNum, brNum, name, phone) => {
  E.receive(s, "احجز"); E.receive(s, String(svcNum)); E.receive(s, String(brNum));
  E.receive(s, "1"); E.receive(s, name); E.receive(s, phone || "0100 555 0000"); E.receive(s, "تأكيد");
  return s.bookings[s.bookings.length - 1];
};

// --- answers ---
let s = E.newState();
E.receive(s, "السلام عليكم");
ok("a greeting gets a greeting back, not a menu", /وعليكم السلام/.test(last(s)), last(s));
E.receive(s, "ازيك");
ok("'how are you' is answered like a person and asks back", /بخير|تمام|الحمد لله/.test(last(s)) && /\?|؟/.test(last(s)), last(s));
E.receive(s, "صباح الخير");
ok("'good morning' gets 'صباح النور' and keeps the conversation going", /صباح النور/.test(last(s)) && /الأسعار|ميعاد/.test(last(s)), last(s));
E.receive(s, "تمام");
ok("a social one-word reply gets a social answer", last(s).length < 120 && /\?|؟/.test(last(s)), last(s));
E.receive(s, "صباح الخير، بكام البوتوكس؟");
ok("a greeting in front of a question gets both", /صباح النور/.test(last(s)) && /3,500/.test(last(s)), last(s));
E.receive(s, "الأسعار كام؟");
ok("prices list all five services", C.services.every(x => last(s).includes(x.ar)), last(s));
E.receive(s, "بكام البوتوكس؟");
ok("a single service price is answered alone", /3,500/.test(last(s)) && !/فيلر/.test(last(s)));
E.receive(s, "بتفتحوا امتى؟");
ok("hours answered", /12 الظهر/.test(last(s)) && /الجمعة/.test(last(s)));
E.receive(s, "عندكم فروع فين؟");
ok("branches answered with both addresses", /التجمع الخامس/.test(last(s)) && /المهندسين/.test(last(s)));
E.receive(s, "فرع المهندسين عنوانه ايه؟");
ok("a single branch address is answered alone", /جامعة الدول/.test(last(s)) && !/التسعين/.test(last(s)));
E.receive(s, "مين الدكاترة؟");
ok("doctors answered with their branches", /د\. هالة/.test(last(s)) && /د\. كريم/.test(last(s)));
E.receive(s, "عندكم تامين؟");
ok("insurance answered", /تأمين/.test(last(s)));
E.receive(s, "في عروض؟");
ok("offers answered", /مفيش عروض/.test(last(s)));
E.receive(s, "بتقبلوا فيزا؟");
ok("payment answered", /فيزا/.test(last(s)));
E.receive(s, "في باركينج؟");
ok("parking answered", /باركينج|جراج/i.test(last(s)));

// --- the reviewer's tone pass ---
s = E.newState();
E.receive(s, "عندي وجع في وشي من امبارح اعمل ايه");
const med = last(s);
ok("a casual medical question is answered warmly, not refused flatly", /آسف/.test(med) && /الفريق/.test(med), med);
ok("it still hands off to the clinic", s.events.some(e => e.type === "handoff" && e.why === "medical"));
ok("it gives no advice, no diagnosis, no dose", !/جرعة|قرص|مرهم|مضاد|خد |خدي |أنصحك|انصحك|تشخيص/.test(med), med);
ok("it still points to the clinic for an emergency", /كلم العيادة/.test(med));
E.receive(s, "عايزة احجز بكرة");
ok("a short message with no punctuation still books", /تحب تحجز لإيه/.test(last(s)), last(s));
E.receive(s, "hello how are you");
ok("English small talk is answered in English", /good here|well, thank|How are you/i.test(last(s)) && !/[\u0600-\u06FF]/.test(last(s)), last(s));
E.receive(s, "I have a question");
ok("an unclear English message asks one question instead of guessing", /\?/.test(last(s)) && !/[\u0600-\u06FF]/.test(last(s)), last(s));
s = E.newState();
E.receive(s, "ممكن أسأل حاجة؟");
ok("an unclear Arabic message asks one question and still logs a handoff", /؟|\?/.test(last(s)) && s.events.some(e => e.type === "handoff"), last(s));
const before = last(s);
E.receive(s, "مش فاهم قصدي");
ok("two unclear messages do not get the same sentence twice", last(s) !== before);

// --- never a dead end ---
s = E.newState();
E.receive(s, "هو الجو بكره عامل ايه؟");
ok("off-topic message still gets an answer", last(s).length > 40);
ok("off-topic message is handed to a person", s.events.some(e => e.type === "handoff"));
ok("bot never says it does not know", !/مش عارف|معرفش|I don't know|I do not know/i.test(last(s)));
E.receive(s, "عندي وجع شديد بعد البوتوكس");
ok("medical question gets no advice", /طبي/.test(last(s)) && /الدكتور/.test(last(s)));
ok("medical question is handed to a person", s.events.filter(e => e.type === "handoff" && e.why === "medical").length === 1);
E.receive(s, "مش راضي عن الخدمة");
ok("complaint logged as a handoff", s.events.some(e => e.type === "handoff" && e.why === "complaint"));
E.receive(s, "عايز أكلم حد");
ok("a person is offered when asked", s.events.some(e => e.type === "handoff" && e.why === "asked for a person"));

// --- booking: service, branch, slot, name, phone, confirm ---
s = E.newState();
E.receive(s, "احجز");
ok("booking asks which service", /تحب تحجز لإيه/.test(last(s)));
E.receive(s, "2");
ok("after the service it asks which branch", /في أنهي فرع/.test(last(s)) && /التجمع/.test(last(s)));
E.receive(s, "1");
ok("free slots are offered for that branch", /فرع التجمع الخامس/.test(last(s)) && s.conv.offer.length >= 3);
const offeredTag = s.conv.offer.slice();
ok("offered slots belong to the chosen branch", offeredTag.every(t => E.slotState(s, "tag", t) === "free"));
E.receive(s, "1");
ok("slot chosen, asks for the name", /مين الاسم/.test(last(s)));
E.receive(s, "سارة فؤاد");
ok("name taken, asks for the phone", /رقم الموبايل/.test(last(s)));
E.receive(s, "0100 123 4567");
ok("hold placed for 10 minutes", s.holds.length === 1 && /ماسكلك/.test(last(s)));
ok("held slot is no longer free", E.slotState(s, "tag", offeredTag[0]) === "held");
E.receive(s, "تأكيد");
const b = s.bookings[s.bookings.length - 1];
ok("booking confirmed with a reference", /تم الحجز/.test(last(s)) && /^ORC-\d{4}$/.test(b.ref), b && b.ref);
ok("the reference is repeated in the message", last(s).includes(b.ref));
ok("the booking is on the chosen branch", b.branch === "tag");
ok("the message promises the callback", /هيكلمك/.test(last(s)));
ok("a callback is scheduled off the booking", b.callAt === Math.min(b.createdAt + 2 * E.HOUR, b.t - 45 * 60 * 1000) && !b.called);
ok("booking row written to the sheet", s.sheet.some(r => r.ref === b.ref && r.status === "booked" && r.branch === "tag"));
ok("slot now reads booked", E.slotState(s, "tag", b.t) === "booked");
ok("booking event logged for the report", s.events.some(e => e.type === "booking" && e.ref === b.ref));

// --- the callback: two hours after the booking, and always before the visit ---
const late = s.bookings.find(x => x.ref === b.ref);
ok("the callback is set two hours out, or 45 minutes before the visit if that is sooner",
  late.callAt === Math.min(late.createdAt + 2 * E.HOUR, late.t - 45 * 60 * 1000), late.callAt);
const waitMin = Math.round((late.callAt - s.now) / 60000) - 1;
E.advance(s, Math.max(1, waitMin));
ok("no call before the scheduled minute", !s.bookings.find(x => x.ref === b.ref).called);
E.advance(s, 5);
ok("the callback happens at the scheduled time", s.bookings.find(x => x.ref === b.ref).called === true);
ok("the call shows in the chat", s.messages.some(m => m.kind === "call"));
ok("the call is counted in the report", E.report(s, E.dayStart(s.now)).callbacks >= 1);
ok("the call is listed for the clinic", E.calls(s).some(c => c.ref === b.ref && c.done));

// --- lookup, cancel, reschedule ---
E.receive(s, "أشوف حجزي " + b.ref);
ok("reference lookup returns the booking", last(s).includes(b.ref) && /الحالة/.test(last(s)));
E.receive(s, "الغي " + b.ref);
ok("cancel frees the slot", E.slotState(s, "tag", b.t) === "free" && /تم إلغاء/.test(last(s)));
ok("cancel updates the sheet row", s.sheet.find(r => r.ref === b.ref).status === "cancelled");

// --- booking straight from a named service and branch ---
s = E.newState();
E.receive(s, "عايزة بوتوكس في المهندسين");
ok("service and branch named in one message skip both questions", /أقرب مواعيد فاضية في فرع المهندسين/.test(last(s)), last(s));
ok("offered slots are the named branch", s.conv.offer.every(t => E.slotState(s, "moh", t) === "free"));

// --- hold expiry ---
s = E.newState();
E.receive(s, "احجز"); E.receive(s, "1"); E.receive(s, "1"); E.receive(s, "1"); E.receive(s, "محمد علي"); E.receive(s, "0100 999 8888");
const held = s.holds[0].t;
E.advance(s, 9);
ok("hold survives 9 minutes", s.holds.length === 1);
E.advance(s, 2);
ok("hold expires after 10 minutes and the slot is free", s.holds.length === 0 && E.slotState(s, "tag", held) === "free");
ok("the patient is told the hold expired", /رجع متاح/.test(last(s)));
const nBook = s.bookings.filter(x => x.mine).length;
E.receive(s, "تأكيد");
ok("confirming after expiry does not book", s.bookings.filter(x => x.mine).length === nBook);

// --- clock, reminders, no-show ---
s = E.newState();
E.receive(s, "احجز"); E.receive(s, "3"); E.receive(s, "2"); E.receive(s, "1"); E.receive(s, "نادية حسن"); E.receive(s, "تخطي"); E.receive(s, "تأكيد");
const mine = s.bookings.find(x => x.mine);
ok("phone can be skipped", !!mine && mine.phone === "");
ok("a skipped phone still schedules the callback", !!mine.callAt);
E.advance(s, 60 * 24);
ok("a reminder is queued a day before", s.outbox.length >= 1);
E.advance(s, 60 * 26);
E.advance(s, 60 * 24);
ok("the booking that never arrived becomes a no-show", s.bookings.find(x => x.ref === mine.ref).status === "no_show");
ok("the no-show updates the sheet", s.sheet.find(r => r.ref === mine.ref).status === "no_show");

s = E.newState();
const seeded = s.bookings.find(x => x.status === "booked");
ok("front desk can mark a patient as arrived", E.checkIn(s, seeded.ref) && s.bookings.find(x => x.ref === seeded.ref).status === "attended");

// --- report ---
s = E.newState();
const yest = E.report(s, E.dayStart(s.now) - E.DAY);
ok("yesterday's report counts 27 messages", yest.in === 27, yest.in);
ok("yesterday's report counts the day's 8 appointments", yest.bookings.length === 8, yest.bookings.length);
ok("yesterday's report counts 5 calls", yest.callbacks === 5);
ok("yesterday's report counts 1 no-show", yest.noshow === 1);
ok("yesterday's report counts 3 handoffs", yest.handoffs.length === 3);
ok("yesterday's report names the top question", yest.top[0] && yest.top[0].k === "price");
const today0 = E.report(s, E.dayStart(s.now));
ok("today starts with the two appointments already in the calendar", today0.bookings.length === 2, today0.bookings.length);
book(s, 4, 2, "سارة فؤاد", "0100 111 0000");
const today = E.report(s, E.dayStart(s.now));
ok("today's report adds the new booking to the calendar's", today.bookings.length === 3, today.bookings.length);
ok("the report splits bookings by branch", today.perBranch.moh === 2 && today.perBranch.tag === 1, JSON.stringify(today.perBranch));
ok("report text is a readable message", /تقرير/.test(E.reportText(s, E.dayStart(s.now))) && /حجوزات: 3/.test(E.reportText(s, E.dayStart(s.now))));
ok("report text names the branch split", /المهندسين 2/.test(E.reportText(s, E.dayStart(s.now))));

// --- English and franco ---
s = E.newState();
E.receive(s, "hi, how much is botox?");
ok("English is answered in English", /3,500 EGP/.test(last(s)) && !/[\u0600-\u06FF]/.test(last(s)));
E.receive(s, "I want to book");
E.receive(s, "2"); E.receive(s, "1"); E.receive(s, "1"); E.receive(s, "Omar Hassan"); E.receive(s, "skip"); E.receive(s, "confirm");
ok("English booking completes", /Booked/.test(last(s)) && /ORC-/.test(last(s)));
s = E.newState();
E.receive(s, "3ayez a7gez");
ok("franco-arabic booking request is understood", /تحب تحجز لإيه/.test(last(s)));

// --- the reviewer's five ---
s = E.newState();
E.receive(s, "احجز"); E.receive(s, "1"); E.receive(s, "1"); E.receive(s, "1"); E.receive(s, "سارة فؤاد"); E.receive(s, "0100 123 0000"); E.receive(s, "تأكيد");
const myRef = s.bookings[s.bookings.length - 1].ref;
E.receive(s, myRef);
ok("a bare reference is answered in the conversation's language", /الحجز ORC-/.test(last(s)) && !/Booking ORC-/.test(last(s)), last(s).slice(0, 40));
ok("the confirmation gives the real call time, not 'two hours'", !/بعد ساعتين/.test(s.messages.filter(m => m.text && m.text.indexOf(myRef) >= 0)[0].text) && /الساعة \d{1,2}:\d{2} (ص|م)/.test(s.messages.filter(m => m.text && m.text.indexOf(myRef) >= 0)[0].text), s.messages.filter(m => m.text && m.text.indexOf(myRef) >= 0)[0].text.slice(-80));
E.receive(s, "I want to book");
E.receive(s, "1"); E.receive(s, "1"); E.receive(s, "1"); E.receive(s, "Omar Hassan"); E.receive(s, "skip"); E.receive(s, "confirm");
const enRef = s.bookings[s.bookings.length - 1].ref;
E.receive(s, enRef);
ok("a bare reference in an English conversation stays English", /Booking ORC-/.test(last(s)));

// --- the doctor's probes ---
s = E.newState();
E.receive(s, "انت بوت؟");
ok("'are you a bot' is answered honestly, without apologising", /أيوه/.test(last(s)) && /مساعد آلي/.test(last(s)) && !/آسف|معلش/.test(last(s)), last(s));
E.receive(s, "are you a bot?");
ok("the same question in English stays in English", /Yes, I am/.test(last(s)) && !/[\u0600-\u06FF]/.test(last(s)), last(s));
E.receive(s, "في خصم؟");
ok("a discount request gets the price and no discount", /مفيش خصم/.test(last(s)) && !/٪|%|خصم 10/.test(last(s)), last(s));
E.receive(s, "👍");
ok("an emoji on its own gets a short human reply", last(s).length < 130 && /\?|؟/.test(last(s)), last(s));
E.receive(s, "asdkjhaskjdh");
ok("gibberish asks one question, in Arabic, and hands off", /\?|؟/.test(last(s)) && /[\u0600-\u06FF]/.test(last(s)) && s.events.some(e => e.type === "handoff"), last(s));
E.receive(s, "بكام الفيلر؟");
ok("one service named after a greeting gets that service's price", /4,500/.test(last(s)) && !/بوتوكس/.test(last(s)), last(s));
s = E.newState();
E.receive(s, "عايزة أحجز بكرة بالليل");
ok("a booking asked for after closing gets the hours first", s.messages.slice(-2).some(m => /بنقفل 9 بالليل/.test(m.text)), s.messages.slice(-2).map(m => m.text).join(" || "));
s = E.newState();
E.receive(s, "ممكن أحجز الجمعة؟");
ok("Friday is answered with the hours, not a slot on Friday", s.messages.slice(-2).some(m => /الجمعة إجازة/.test(m.text)), s.messages.slice(-2).map(m => m.text).join(" || "));
E.receive(s, "1"); E.receive(s, "1");
ok("and the slots offered are never on a Friday", s.conv.offer.every(x => E.fmtDay(x).indexOf("الجمعة") !== 0));
s = E.newState();
E.receive(s, "ازيك"); E.receive(s, "بكام الفيلر؟");
ok("a greeting then a real question answers both", /4,500/.test(last(s)), last(s));

// --- input guards ---
s = E.newState();
E.receive(s, "احجز"); E.receive(s, "1"); E.receive(s, "1"); E.receive(s, "1");
E.receive(s, "سارة");
ok("a single name is refused naturally", /الاسم بالكامل/.test(last(s)));
E.receive(s, "سارة 2");
ok("a name with a digit is refused", /الاسم بالكامل/.test(last(s)));
E.receive(s, "سارة فؤاد");
ok("a full name is accepted and the flow moves on", /رقم الموبايل/.test(last(s)));
E.receive(s, "0100 123 45");
ok("a nine-digit number is refused with a natural question", /رقم موبايل مصري/.test(last(s)) && s.bookings.length === 6);
E.receive(s, "02 3345 6789");
ok("a landline is refused", /رقم موبايل مصري/.test(last(s)));
E.receive(s, "+20 100 123 4567");
ok("a +20 number is accepted and normalised", s.conv.draft.phone === "0100 123 4567", s.conv.draft.phone);
E.receive(s, "تأكيد");
const g = s.bookings[s.bookings.length - 1];
ok("the accepted number is what gets stored", g.phone === "0100 123 4567", g.phone);
ok("the sheet row carries the same number", s.sheet.find(r => r.ref === g.ref).phone === "0100 123 4567");
ok("the confirmation repeats the same number", last(s).indexOf("0100 123 4567") >= 0);
s = E.newState();
E.receive(s, "احجز"); E.receive(s, "1"); E.receive(s, "1"); E.receive(s, "1"); E.receive(s, "سارة فؤاد");
E.receive(s, "01001234567");
ok("a number written with no spaces is normalised", s.conv.draft.phone === "0100 123 4567", s.conv.draft.phone);
E.receive(s, "تخطي");
ok("skip still works after a valid number", s.holds.length === 1);
s = E.newState();
E.receive(s, "I want to book"); E.receive(s, "1"); E.receive(s, "1"); E.receive(s, "1");
E.receive(s, "Omar");
ok("a single English name is refused in English", /full name/i.test(last(s)));
E.receive(s, "Omar Hassan");
ok("a two-word English name is accepted", /mobile number/i.test(last(s)));
E.receive(s, "+201001234567");
ok("an English +20 number is accepted and normalised", s.conv.draft.phone === "0100 123 4567", s.conv.draft.phone);

// --- the day the patient asked for ---
s = E.newState();
E.receive(s, "عايزة أحجز كشف بكرة");
ok("'tomorrow' starts the slot list on tomorrow", s.conv.offer.every(t => E.dayStart(t) === E.dayStart(s.now) + E.DAY), JSON.stringify(s.conv.offer.map(t => E.fmt(t))));
s = E.newState();
E.receive(s, "احجز كشف"); E.receive(s, "1");
ok("without a day word the list starts today", s.conv.offer.length > 0 && s.conv.offer.some(t => E.dayStart(t) === E.dayStart(s.now)), JSON.stringify(s.conv.offer.map(t => E.fmt(t))));

// --- a slot that has started cannot be booked, by tap or by chat ---
s = E.newState(Date.now());
const firstToday = s.slots.filter(x => x.b === "tag").map(x => x.t).sort((a, b) => a - b)[0];
ok("tapping a slot that has already started is refused", E.startAt(s, "tag", firstToday) === false && s.conv.step === "idle");
ok("the chat never offers a slot in the past", E.freeSlots(s, "tag").every(t => t > s.now + 44 * 60000));

// --- the clock is the real clock ---
const realNow = Date.UTC(2026, 11, 14, 15, 0);
const live = E.newState(realNow);
ok("a state seeded from a real clock offers nothing in the past", E.freeSlots(live, "tag").every(t => t >= realNow));
ok("no seeded booking sits in the past", live.bookings.filter(b => b.status === "booked").every(b => b.t > realNow));

// --- the desk: a booking taken by phone, from any source ---
s = E.newState();
const deskSlot = s.slots.find(x => x.b === "tag" && x.t > s.now + 3 * 60 * 60 * 1000).t;
const desk = E.addBooking(s, { name: "خالد العتيبي", phone: "+966 55 123 4567", service: "botox", branch: "tag", t: deskSlot, source: "phone" });
ok("the desk can add a booking by hand", desk.ok === true, desk.error);
ok("a Gulf number is accepted at the desk", desk.ok && /966/.test(desk.booking.phone), desk.ok && desk.booking.phone);
ok("the booking carries its source", desk.ok && desk.booking.source === "phone");
ok("the sheet row carries the source too", s.sheet.find(r => r.ref === desk.booking.ref).source === "phone");
ok("the slot closes for the bot immediately", !E.offer(s, "tag", null).includes(deskSlot) && E.slotState(s, "tag", deskSlot) === "booked");
ok("tapping that slot in the calendar is refused", E.startAt(s, "tag", deskSlot) === false);
const dup = E.addBooking(s, { name: "منى سامي", phone: "01001112233", service: "consult", branch: "tag", t: deskSlot, source: "phone" });
ok("a second booking on the same slot is refused, not duplicated", dup.ok === false && dup.error === "clash");
ok("the refusal names who already has it", dup.clash && dup.clash.name === "خالد العتيبي");
ok("no duplicate row was written", s.sheet.filter(r => r.branch === "tag" && r.t === deskSlot).length === 1);
const lateS = E.newState(); E.advance(lateS, 300);   // 15:30, so 12:00 has gone
const past = E.addBooking(lateS, { name: "سارة فؤاد", phone: "01001234567", service: "consult", branch: "tag", t: lateS.slots[0].t, source: "phone" });
ok("a slot that has started is refused at the desk", past.ok === false && past.error === "past");
ok("a one-word name is refused at the desk", E.addBooking(s, { name: "خالد", phone: "01001234567", service: "consult", branch: "tag", t: deskSlot + 3600000, source: "phone" }).error === "name");
ok("a short phone is refused at the desk", E.addBooking(s, { name: "خالد علي", phone: "12345", service: "consult", branch: "tag", t: deskSlot + 3600000, source: "phone" }).error === "phone");
const rep = E.report(s, E.dayStart(s.now));
ok("the report counts the phone booking by source", rep.perSource.phone >= 1, JSON.stringify(rep.perSource));

// two people taking the same slot in the same minute: the chat re-checks at confirm
s = E.newState();
E.receive(s, "احجز"); E.receive(s, "1"); E.receive(s, "1"); E.receive(s, "1"); E.receive(s, "سارة فؤاد"); E.receive(s, "0100 123 4567");
const chatSlot = s.holds[0].t;
const stolen = E.addBooking(s, { name: "هدى رشاد", phone: "+966 50 111 2222", service: "consult", branch: "tag", t: chatSlot, source: "phone" });
ok("a phone booking can take a slot the chat is holding", stolen.ok === true);
const nBefore = s.bookings.length;
E.receive(s, "تأكيد");
ok("the chat refuses to confirm a slot taken while it held it", s.bookings.length === nBefore && /الميعاد ده اتحجز/.test(last(s)), last(s).slice(0, 60));
ok("and it offers other times instead", s.conv.step === "slot" && s.conv.offer.length > 0);

// --- the doctor's harder probes ---
s = E.newState();
E.receive(s, "بينزف جامد بعد العملية");
ok("an emergency is answered first, with 123, before anything else", /123/.test(last(s)) && /طوارئ/.test(last(s)), last(s));
ok("the emergency still lands with the clinic", s.events.some(e => e.type === "handoff" && e.why === "emergency"));
s = E.newState();
E.receive(s, "انتوا باعتينلي على الرقم ده غلط، مش أنا");
ok("a wrong number is answered politely", /آسف على الإزعاج/.test(last(s)), last(s));
ok("a wrong number is logged for the clinic", s.events.some(e => e.type === "handoff" && e.why === "wrong number"));
s = E.newState();
E.receive(s, "عندكم فرع في إسكندرية؟");
ok("a city we have no branch in gets the two real branches", /فرعين بس/.test(last(s)) && /المهندسين/.test(last(s)), last(s));
s = E.newState();
const longMsg = "السلام عليكم ".repeat(40) + " عايز أعرف بكام البوتوكس";
E.receive(s, longMsg);
ok("a very long message is still answered", last(s).length > 20 && !/Error/.test(last(s)));

// a duplicate booking is caught, not written twice
s = E.newState();
E.receive(s, "احجز"); E.receive(s, "1"); E.receive(s, "1"); E.receive(s, "1"); E.receive(s, "سارة فؤاد"); E.receive(s, "0100 777 8888"); E.receive(s, "تأكيد");
const first = s.bookings[s.bookings.length - 1];
const n1 = s.bookings.length;
E.receive(s, "احجز"); E.receive(s, "2"); E.receive(s, "1"); E.receive(s, "2"); E.receive(s, "سارة فؤاد"); E.receive(s, "0100 777 8888"); E.receive(s, "تأكيد");
ok("a second booking by the same patient is caught before it is written", s.bookings.length === n1, s.bookings.length - n1);
ok("and the patient is told which booking they already have", last(s).indexOf(first.ref) >= 0, last(s).slice(0, 80));
E.receive(s, "سيبه");
ok("leaving it keeps exactly one booking", s.bookings.filter(x => x.phone === "0100 777 8888").length === 1 && /زي ما هو/.test(last(s)));

// reschedule moves the booking instead of making a second one
s = E.newState();
E.receive(s, "احجز"); E.receive(s, "1"); E.receive(s, "1"); E.receive(s, "1"); E.receive(s, "سارة فؤاد"); E.receive(s, "0100 444 5555"); E.receive(s, "تأكيد");
const bk = s.bookings[s.bookings.length - 1];
const oldT = bk.t;
const count = s.bookings.length;
E.receive(s, "عايز أغيّر ميعادي " + bk.ref);
ok("a reschedule asks for a new slot", /أقرب مواعيد فاضية/.test(last(s)), last(s).slice(0, 60));
E.receive(s, "2"); E.receive(s, "تأكيد");
const after = s.bookings.find(x => x.ref === bk.ref);
ok("the same reference now sits on a new time", after && after.t !== oldT, after && E.fmt(after.t));
ok("no second booking was created", s.bookings.length === count, s.bookings.length - count);
ok("the old slot is free again", E.slotState(s, "tag", oldT) === "free");
ok("the patient is told the move worked", /تم تغيير الميعاد/.test(last(s)));

// --- structure ---
const a1 = E.newState(), a2 = E.newState();
ok("two fresh states are identical", JSON.stringify(a1.messages) === JSON.stringify(a2.messages) && a1.slots.length === a2.slots.length);
ok("no Friday slots are offered", a1.slots.every(x => E.fmtDay(x.t).indexOf("الجمعة") !== 0));
ok("every slot carries a branch", a1.slots.every(x => x.b === "tag" || x.b === "moh"));
ok("engine holds no network code", !/fetch\(|XMLHttpRequest|WebSocket/.test(require("fs").readFileSync(__dirname + "/../engine.js", "utf8")));
ok("no AI or vendor name anywhere in the demo files", (() => {
  const fs = require("fs");
  return ["index.html", "ui.js", "engine.js", "data.js"].every(f => !/openai|gpt|claude|llm|artificial intelligence|\bAI\b/i.test(fs.readFileSync(__dirname + "/../" + f, "utf8")));
})());

console.log("\n" + (fail ? fail + " FAILED of " + n : "ALL " + n + " CHECKS PASS"));
process.exit(fail ? 1 : 0);
