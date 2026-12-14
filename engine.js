// engine.js - the demo's brain: replies, booking per branch, slots, callbacks, clock, daily report.
// No DOM and no network in here, so test/check.js can drive it directly.
(function () {
  const MIN = 60000, HOUR = 60 * MIN, DAY = 24 * HOUR, TZ = 2 * HOUR;
  // Monday 14 Dec 2026, 10:30 in Cairo. The demo clock starts here.
  const T0 = Date.UTC(2026, 11, 14, 8, 30);

  const DOW = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];
  const MON = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];
  const at = ms => new Date(ms + TZ);
  const dayStart = ms => Math.floor((ms + TZ) / DAY) * DAY - TZ;
  const fmtDay = ms => { const x = at(ms); return DOW[x.getUTCDay()] + " " + x.getUTCDate() + " " + MON[x.getUTCMonth()]; };
  const fmtTime = ms => { const x = at(ms); const h = x.getUTCHours(), m = x.getUTCMinutes(); return (h % 12 || 12) + ":" + String(m).padStart(2, "0") + " " + (h < 12 ? "ص" : "م"); };
  const fmt = ms => fmtDay(ms) + " · " + fmtTime(ms);
  const nf = n => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ",");

  const C = (typeof module !== "undefined" && typeof require === "function") ? require("./data.js") : window.CLINIC;

  const BR = id => C.branches.find(b => b.id === id) || C.branches[0];
  const SRC = id => C.sources.find(x => x.id === id) || C.sources[0];
  const srcLabel = (id, lang) => { const x = SRC(id); return lang === "en" ? x.en : x.ar; };
  const svc = (id, lang) => { const s = C.services.find(x => x.id === id) || C.services[0]; return lang === "ar" ? s.ar : s.en; };
  const svcPrice = id => (C.services.find(x => x.id === id) || C.services[0]).price;
  const priceLine = (s, lang) => "• " + (lang === "ar" ? s.ar : s.en) + " — " + nf(s.price) + (lang === "ar" ? " جنيه" : " EGP");
  const priceList = lang => C.services.map(s => priceLine(s, lang)).join("\n");
  // accepts 010/011/012/015 + 8 digits, written plainly, with spaces, dashes, +20 or without the leading zero
  function normPhone(p) {
    let d = String(p || "").replace(/[^\d]/g, "");
    if (d.slice(0, 4) === "0020") d = d.slice(4);
    else if (d.slice(0, 2) === "20" && d.length >= 12) d = d.slice(2);
    if (d.length === 10 && d[0] === "1") d = "0" + d;
    if (!/^01[0125]\d{8}$/.test(d)) return null;
    return d.slice(0, 4) + " " + d.slice(4, 7) + " " + d.slice(7);
  }
  function fmtPhone(p) {
    const d = String(p || "").replace(/[^\d]/g, "");
    if (d.length === 11) return d.slice(0, 4) + " " + d.slice(4, 7) + " " + d.slice(7);
    if (d.length === 10) return d.slice(0, 3) + " " + d.slice(3, 6) + " " + d.slice(6);
    return p || "";
  }
  function whenText(when, from, lang) {
    if (!when) return lang === "en" ? "shortly" : "قريب";
    if (dayStart(when) === dayStart(from)) return (lang === "en" ? "at " : "الساعة ") + fmtTime(when);
    return lang === "en" ? "on " + fmt(when) : "يوم " + fmt(when);
  }
  const statusAr = s => ({ booked: "محجوز", attended: "حضر", no_show: "غياب", cancelled: "ملغي" }[s] || s);
  const statusEn = s => ({ booked: "booked", attended: "attended", no_show: "no-show", cancelled: "cancelled" }[s] || s);

  // ---------- text bank ----------
  const T = {
    ar: {
      greet: () => "أهلًا بيك في " + C.nameAr + "\nأنا مساعد العيادة. أقدر أقولك الأسعار والمواعيد والفروع والدكاترة، وأحجزلك ميعاد في الفرع اللي يناسبك.\nتحب نبدأ بإيه؟",
      greetBack: () => ["الحمد لله بخير، شكرًا إنك سألت. إنت عامل إيه؟", "أنا تمام، ربنا يخليك. إنت أخبارك إيه؟", "بخير والحمد لله. إنت عامل إيه النهاردة؟"],
      greetAsk: () => ["أقدر أقولك الأسعار أو المواعيد، أو أحجزلك ميعاد في الفرع اللي يناسبك.", "تحب أعرفك بالأسعار، ولا أحجزلك ميعاد على طول؟", "قولي تحب تعرف إيه: الأسعار، المواعيد، الفروع، ولا تحجز ميعاد؟"],
      social: () => ["تمام، ربنا يخليك. تحب أساعدك في حاجة؟", "الحمد لله. قولي بس محتاج إيه وأنا معاك.", "كويس. تحب نبدأ بحاجة معينة؟"],
      emoji: () => ["وصلتني. تحب أساعدك في إيه؟ أقدر أقولك الأسعار أو أحجزلك ميعاد.", "تمام. تحب أساعدك في إيه؟"],
      isBot: () => "أيوه، أنا مساعد آلي للعيادة. شغلتي الأسعار والمواعيد والحجز، ولو احتجت حد من الفريق بوصلك بيه على طول.",
      discount: () => "مفيش خصم على الأسعار، هي ثابتة زي ما هي، واللي بيحدد السعر النهائي هو الكشف. تحب أحجزلك كشف؟",
      closed: () => "إحنا بنقفل 9 بالليل، والجمعة إجازة. هوريك أقرب مواعيد فاضية.",
      unclear: () => [
        "مش متأكد إني فهمت قصدك بالظبط، ومش هخمّن. تقصد حاجة عن الأسعار والمواعيد، ولا سؤال طبي تحب حد من الفريق يرد عليه؟",
        "وصلتني رسالتك. عايز أجاوبك صح، فمش هخمّن: تقصد الأسعار والمواعيد، ولا حاجة تخص حالة معينة؟"
      ],
      prices: () => "الأسعار (أرقام تجريبية للديمو):\n" + priceList("ar") + "\nالسعر النهائي بيتحدد في الكشف.",
      priceOne: id => svc(id, "ar") + ": " + nf(svcPrice(id)) + " جنيه (سعر تجريبي). السعر النهائي بيتحدد في الكشف.",
      hours: () => C.hoursAr + " الفروع الاتنين بنفس المواعيد.",
      branches: () => "عندنا فرعين:\n" + C.branches.map((b, i) => (i + 1) + ". " + b.ar + " — " + b.addressAr + "\n   " + b.landmarkAr + "\n   " + b.maps).join("\n"),
      branchOne: id => { const b = BR(id); return b.ar + ":\n" + b.addressAr + "\n" + b.landmarkAr + "\n" + b.maps + "\nالمواعيد: " + C.hoursShortAr + "\nتليفون: " + b.phone; },
      doctors: () => "الدكاترة:\n" + C.doctors.map(d => "• " + d.ar + " — " + d.specAr + " (" + BR(d.branch).shortAr + "، " + d.daysAr + ")").join("\n"),
      services: () => "الخدمات:\n" + priceList("ar"),
      insurance: () => C.faq.insuranceAr,
      pay: () => C.faq.payAr,
      park: () => C.faq.parkAr,
      cancelPolicy: () => C.faq.cancelAr,
      walkin: () => C.faq.walkInAr,
      child: () => C.faq.childAr,
      wait: () => C.faq.waitAr,
      offer: () => C.faq.offerAr,
      emergency: () => "لو في نزيف شديد أو صعوبة في التنفس أو ألم في الصدر، متستناش رد مني: اتصل بالإسعاف على 123 أو روح أقرب طوارئ على طول.\nوأنا ببلغ العيادة دلوقتي، وحد من الفريق هيكلمك.",
      wrongNumber: () => "آسف على الإزعاج. هوقف الرسائل على الرقم ده، ومش هبعت تاني. لو في حجز مربوط بالرقم ده، الفريق هيتصرف فيه.",
      branch3: () => "عندنا فرعين بس دلوقتي: فرع التجمع الخامس وفرع المهندسين. تحب أحجزلك في واحد فيهم؟",
      dup: b => "عندك حجز بالفعل: " + svc(b.service, "ar") + " · " + fmt(b.t) + " في " + BR(b.branch).ar + " · " + b.ref + ".\nتحب أسيبه زي ما هو، ولا أغيّره لميعاد تاني؟",
      dupKept: () => "تمام، حجزك زي ما هو. هبعتلك تذكير قبل الميعاد.",
      moved: b => "تم تغيير الميعاد. حجزك " + b.ref + " بقى " + fmt(b.t) + " في " + BR(b.branch).ar + ". التذكير هيتظبط على الميعاد الجديد.",
      askMoveRef: () => "اكتب رقم الحجز اللي عايز تغيّره (زي ORC-1001).",
      medical: () => "أنا آسف إنك حاسس بكده. مش هقدر أفتي في حاجة طبية زي دي من غير ما الدكتور يشوفها بنفسه، وده مش تهرب — مفيش حد يخمّن في حاجة زي كده.\nسجلت اللي قلته وبعته للعيادة، وحد من الفريق هيكلمك على الرقم ده. ولو الألم شديد أو في تورم أو نزيف، كلم العيادة على " + C.phone + " على طول.",
      human: () => "تمام، بعت للفريق إنك عايز تكلم حد. حد هيرد عليك على نفس الرقم ده.\nلو مستعجل: " + C.phone + ".",
      complaint: () => "آسف إن ده حصل. سجلت الشكوى ورفعتها للمدير، وحد هيكلمك النهاردة.",
      thanks: () => "العفو، تحت أمرك في أي وقت.",
      fallback: () => "مش هخمّن في حاجة مش متأكد منها. سجلت رسالتك وبعتها للفريق يرد عليك، وفي نفس الوقت أقدر أساعدك في: الأسعار، المواعيد، الفروع، الدكاترة، أو حجز ميعاد.\nتحب نبدأ بإيه؟",
      askService: () => "تحب تحجز لإيه؟\n" + C.services.map((s, i) => (i + 1) + ". " + s.ar + " — " + nf(s.price) + " جنيه").join("\n") + "\nاكتب الرقم.",
      askBranch: () => "في أنهي فرع؟\n" + C.branches.map((b, i) => (i + 1) + ". " + b.ar + " — " + b.shortAr).join("\n") + "\nاكتب 1 أو 2.",
      askSlot: (b, l) => "أقرب مواعيد فاضية في " + BR(b).ar + ":\n" + l.map((t, i) => (i + 1) + ". " + fmt(t)).join("\n") + "\nاكتب رقم الميعاد اللي يناسبك.",
      noSlots: b => "مفيش مواعيد فاضية في " + BR(b).ar + " قدامي دلوقتي. سجلت طلبك والفريق هيكلمك يظبطلك ميعاد.",
      askName: () => "تمام. مين الاسم؟",
      askNameAgain: () => "ممكن الاسم بالكامل؟ الاسم الأول واسم العيلة.",
      askPhoneAgain: () => "ممكن رقم موبايل مصري؟ زي 0100 123 4567.",
      askPhone: () => "وممكن رقم الموبايل؟ (اكتب تخطي لو مش عايز)",
      held: (b, t, m) => "ماسكلك " + fmt(t) + " في " + BR(b).ar + " لمدة " + m + " دقايق.\nاكتب تأكيد عشان يثبت، أو إلغاء عشان يفك.",
      booked: b => "تم الحجز\n" + svc(b.service, "ar") + "\n" + BR(b.branch).ar + "\n" + fmt(b.t) + "\nالاسم: " + b.name + "\nرقم الحجز: " + b.ref + "\n\nاحتفظ بالرقم ده. هبعتلك تذكير قبل الميعاد بيوم وقبلها بساعتين، والفريق هيكلمك" + (b.phone ? " على " + b.phone : "") + " " + whenText(b.callAt, b.createdAt) + " يأكد معاك التفاصيل.",
      released: () => "تمام، فكيت الميعاد. تحب تشوف مواعيد تانية؟",
      expired: () => "الميعاد اللي كنت ماسكه عدّى ورجع متاح. اكتب احجز ونشوف غيره.",
      badNum: () => "اكتب رقم من الأرقام اللي فوق.",
      lookup: b => "الحجز " + b.ref + ":\n" + svc(b.service, "ar") + "\n" + BR(b.branch).ar + "\n" + fmt(b.t) + "\nالاسم: " + b.name + "\nالحالة: " + statusAr(b.status),
      notFound: () => "مفيش حجز بالرقم ده عندي. راجع الرقم أو اكتب احجز.",
      cancelled: ref => "تم إلغاء الحجز " + ref + ". الميعاد رجع متاح.",
      remind: b => "تذكير من " + C.nameAr + ": ميعادك " + fmt(b.t) + " في " + BR(b.branch).ar + " (" + svc(b.service, "ar") + ").\nاكتب 1 للتأكيد أو 2 للإلغاء.",
      noshowMsg: () => "افتقدناك النهاردة. تحب نحجزلك ميعاد تاني؟",
      confirmedRem: () => "تمام، أكدنا الميعاد. مستنيينك ",
      bookingCancelledRem: () => "تم إلغاء الميعاد. الميعاد رجع متاح لغيرك.",
      askRef: () => "اكتب رقم الحجز (زي ORC-1001) وأنا أشوفه.",
      callLog: b => "مكالمة من العيادة · " + fmtTime(b.callAt)
    },
    en: {
      greet: () => "Hello, this is " + C.nameEn + "\nI can give you prices, hours, our branches and doctors, and book you a slot at either branch.\nWhat do you need?",
      greetBack: () => ["All good here, thanks for asking. How are you doing?", "I am well, thank you. How is your day going?"],
      greetAsk: () => ["I can give you prices or hours, or book you a slot at either branch.", "Shall I tell you the prices, or book you an appointment?", "Tell me what you need: prices, hours, branches, or a booking."],
      social: () => ["Good to hear. What can I help you with?", "Thanks. Tell me what you need and I am on it."],
      emoji: () => ["Got it. What can I help you with? I can give you prices or book you a slot.", "Noted. Tell me what you need and I am on it."],
      isBot: () => "Yes, I am the clinic's automated assistant. I handle prices, hours and bookings, and I can put you through to the team whenever you need a person.",
      discount: () => "There is no discount on the prices; they are fixed, and the consultation sets the final price. Shall I book you one?",
      closed: () => "We close at 9 pm and we are shut on Friday. I will show you the nearest free slots.",
      unclear: () => [
        "I would rather not guess at that. Is it about prices and appointments, or a medical question for the team?",
        "I have got your message. To answer it properly rather than guess: is it about prices and hours, or about a specific case?"
      ],
      prices: () => "Prices (sample figures for the demo):\n" + priceList("en") + "\nThe final price is set at the consultation.",
      priceOne: id => svc(id, "en") + ": " + nf(svcPrice(id)) + " EGP (sample price). The final price is set at the consultation.",
      hours: () => "Saturday to Thursday, 12 noon to 9 pm. Both branches keep the same hours.",
      branches: () => "We have two branches:\n" + C.branches.map((b, i) => (i + 1) + ". " + b.en + " — " + b.addressAr + "\n   " + b.maps).join("\n"),
      branchOne: id => { const b = BR(id); return b.en + ":\n" + b.addressAr + "\n" + b.landmarkAr + "\n" + b.maps + "\nHours: 12 noon – 9 pm, Sat–Thu\nPhone: " + b.phone; },
      doctors: () => "Our doctors:\n" + C.doctors.map(d => "• " + d.en + " — " + d.specEn + " (" + BR(d.branch).en + ")").join("\n"),
      services: () => "Services:\n" + priceList("en"),
      insurance: () => "We have no insurance contracts at the moment. Payment is cash, card or wallet.",
      pay: () => "Cash, Visa/Mastercard or wallet. Three-month instalments on anything above 5,000 EGP, arranged at the consultation.",
      park: () => "Parking is in the building garage; the first two hours are on the clinic.",
      cancelPolicy: () => "You can cancel or move a booking free of charge up to 6 hours before it. After that it counts as a consultation.",
      walkin: () => "Walk-ins are seen when there is a gap, but booking saves you the wait.",
      child: () => "The clinic sees adults from 18; younger cases are referred to a paediatric clinic.",
      wait: () => "We run on appointment time; the usual wait in the clinic is under 10 minutes.",
      offer: () => "There are no offers at the moment. Prices are fixed and the consultation sets the final price.",
      emergency: () => "If there is heavy bleeding, trouble breathing or chest pain, do not wait for me: call an ambulance on 123 or go to the nearest emergency department now.\nI am telling the clinic as well, and someone will call you.",
      wrongNumber: () => "Sorry for the disturbance. I will stop messaging this number. If a booking is attached to it, the team will sort it out.",
      branch3: () => "We have two branches at the moment: Fifth Settlement and Mohandessin. Shall I book you at one of them?",
      dup: b => "You already have a booking: " + svc(b.service, "en") + " · " + fmt(b.t) + " at " + BR(b.branch).en + " · " + b.ref + ".\nShall I leave it, or move it to another time?",
      dupKept: () => "Fine, your booking stays as it is. I will send a reminder before it.",
      moved: b => "Moved. Your booking " + b.ref + " is now " + fmt(b.t) + " at " + BR(b.branch).en + ". The reminders move with it.",
      askMoveRef: () => "Send the booking reference you want to move (like ORC-1001).",
      medical: () => "I am sorry you are going through that. I will not answer a medical question like this myself — the doctor needs to see it, and guessing would be worse than saying nothing.\nI have logged what you said for the clinic and someone will call you on this number. If there is severe pain, swelling or bleeding, call the clinic on " + C.phone + " now.",
      human: () => "Done, I have told the team you want a person. Someone will reply on this number.\nIn a hurry: " + C.phone + ".",
      complaint: () => "I am sorry that happened. I have logged the complaint and passed it to the manager; someone will call you today.",
      thanks: () => "You are welcome, any time.",
      fallback: () => "I will not guess at something I am not sure about. I have logged your message for the team to answer, and meanwhile I can help with prices, hours, branches, the doctors, or a booking.\nWhere shall we start?",
      askService: () => "What is the visit for?\n" + C.services.map((s, i) => (i + 1) + ". " + s.en + " — " + nf(s.price) + " EGP").join("\n") + "\nReply with the number.",
      askBranch: () => "Which branch?\n" + C.branches.map((b, i) => (i + 1) + ". " + b.en).join("\n") + "\nReply 1 or 2.",
      askSlot: (b, l) => "The nearest free slots at " + BR(b).en + ":\n" + l.map((t, i) => (i + 1) + ". " + fmt(t)).join("\n") + "\nReply with the number you want.",
      noSlots: b => "I have no free slots at " + BR(b).en + " in front of me right now. I have logged the request and the team will call you to arrange one.",
      askName: () => "Good. What is the name?",
      askNameAgain: () => "Could you give me the full name, first and last?",
      askPhoneAgain: () => "Could you send an Egyptian mobile number, like 0100 123 4567?",
      askPhone: () => "And a mobile number? (type skip if you would rather not)",
      held: (b, t, m) => "I am holding " + fmt(t) + " at " + BR(b).en + " for " + m + " minutes.\nType confirm to keep it, or cancel to release it.",
      booked: b => "Booked\n" + svc(b.service, "en") + "\n" + BR(b.branch).en + "\n" + fmt(b.t) + "\nName: " + b.name + "\nBooking reference: " + b.ref + "\n\nKeep that number. I will send a reminder a day before and two hours before, and the team will call you" + (b.phone ? " on " + b.phone : "") + " " + whenText(b.callAt, b.createdAt, "en") + " to confirm the details.",
      released: () => "Released. Want to see other times?",
      expired: () => "The slot I was holding has passed and is free again. Type book and we will find another.",
      badNum: () => "Reply with one of the numbers above.",
      lookup: b => "Booking " + b.ref + ":\n" + svc(b.service, "en") + "\n" + BR(b.branch).en + "\n" + fmt(b.t) + "\nName: " + b.name + "\nStatus: " + statusEn(b.status),
      notFound: () => "I have no booking with that reference. Check it, or type book.",
      cancelled: ref => "Booking " + ref + " is cancelled. The slot is free again.",
      remind: b => "Reminder from " + C.nameEn + ": your appointment is " + fmt(b.t) + " at " + BR(b.branch).en + " (" + svc(b.service, "en") + ").\nReply 1 to confirm or 2 to cancel.",
      noshowMsg: () => "We missed you today. Shall I book you another time?",
      confirmedRem: () => "Confirmed. See you ",
      bookingCancelledRem: () => "Cancelled. The slot is free for someone else.",
      askRef: () => "Send the booking reference (like ORC-1001) and I will look it up.",
      callLog: b => "Call from the clinic · " + fmtTime(b.callAt)
    }
  };

  // ---------- matching ----------
  const norm = t => String(t || "").toLowerCase()
    .replace(/[أإآٱ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه").replace(/ؤ/g, "و").replace(/ئ/g, "ي")
    .replace(/[\u064B-\u0652\u0640]/g, "")
    .replace(/[\u060C\u061B\u061F\u066A-\u066D\u06D4]/g, " ")
    .replace(/[^\w\u0600-\u06FF]+/g, " ")
    .replace(/\s+/g, " ").trim();
  const isArabic = t => /[\u0600-\u06FF]/.test(t);
  // Arabic attaches "ال" and the prepositions و/ب/ل/ف to the front of a word, so a plain
  // substring test matches "الم" (pain) inside "المهندسين". Compare whole tokens instead.
  const strip = w => {
    if (w.length > 4 && w.slice(0, 2) === "ال") return w.slice(2);
    if (w.length > 3 && "وبلف".indexOf(w[0]) >= 0) return w.slice(1);
    return w;
  };
  const tokens = t => { const a = String(t).split(" "); return { raw: a, bare: a.map(strip) }; };
  const deAl = w => (w.length > 3 && w.slice(0, 2) === "ال") ? w.slice(2) : w;
  const wordHit = (tk, w) => {
    if (w.indexOf(" ") >= 0) return (" " + tk.raw.join(" ") + " ").indexOf(w) >= 0;
    const ws = deAl(w);   // only the article comes off a keyword: "فيلر" must not become "يلر"
    return tk.raw.indexOf(w) >= 0 || tk.bare.indexOf(ws) >= 0 || (ws.length >= 5 && tk.bare.join(" ").indexOf(ws) >= 0);
  };
  const hasAny = (t, words) => { const tk = tokens(t); return words.some(w => wordHit(tk, w)); };
  const RE_REF = /orc[-\s]?(\d{3,4})/i;
  const GREET_WORDS = ["صباح", "مساء", "السلام عليكم", "سلام", "ازيك", "اخبارك", "عامل ايه", "عامله ايه", "اهلا", "هاي", "هلو", "مرحبا", "hello", "hi", "hey", "morning", "evening", "how are you"];
  function greetLine(lang, t) {
    if (lang === "en") {
      if (/morning/.test(t)) return "Morning!";
      if (/evening/.test(t)) return "Evening!";
      if (/how are you/.test(t)) return "All good here, thanks for asking.";
      return "Hi!";
    }
    if (/صباح/.test(t)) return "صباح النور.";
    if (/مساء/.test(t)) return "مساء النور.";
    if (/السلام عليكم/.test(t)) return "وعليكم السلام ورحمة الله.";
    if (/ازيك|اخبارك|عامل ايه|عامله ايه/.test(t)) return "أنا بخير، شكرًا إنك سألت.";
    return "أهلًا بيك.";
  }
  const isGreet = t => hasAny(norm(t), GREET_WORDS);
  // "بكرة" / "بعد بكرة" / "النهاردة" move the slot list to the day the patient asked for
  function dayWord(raw) {
    const t = norm(raw);
    if (/بعد بكرة|بعد بكره|day after tomorrow/.test(t)) return 2;
    if (/بكرة|بكره|بكرا|غدا|غدًا|غدوة|tomorrow/.test(t)) return 1;
    if (/النهاردة|النهارده|اليوم|today/.test(t)) return 0;
    return null;
  }

  const K = {
    emergency: ["نزيف", "بينزف", "بنتزف", "اغماء", "اغمي", "مش قادر اتنفس", "صعوبه تنفس", "الم في الصدر", "طوارئ", "اسعاف", "emergency", "bleeding", "cant breathe", "can't breathe", "chest pain"],
    wrongNumber: ["الرقم غلط", "رقم غلط", "مش انا", "مش رقمي", "غلط الرقم", "باعتينلي", "بعتولي", "مش بتاعي", "wrong number", "not me", "wrong person"],
    branch3: ["اسكندرية", "الاسكندرية", "alexandria", "اسوان", "المنصورة", "طنطا", "بورسعيد", "السويس", "الاقصر", "شرم", "الغردقة", "المعادي", "مدينه نصر", "6 اكتوبر", "الشيخ زايد", "مدينتي"],
    medical: ["الم", "وجع", "بتوجعني", "ورم", "تورم", "نزيف", "حامل", "حمل", "مضاعف", "التهاب", "حساسيه", "اثار", "ندبه", "نتيجه", "نتيجة", "pain", "hurt", "swell", "bleed", "pregnan", "side effect", "infection", "complication", "allerg"],
    human: ["اكلم حد", "موظف", "بني ادم", "مسؤول", "مدير", "حد يرد", "human", "real person", "manager", "staff", "agent", "someone"],
    complaint: ["شكوى", "شاكي", "مش راضي", "زعلان", "وحش", "اتأخرتوا", "استنيت", "complaint", "unhappy", "rude", "waited"],
    cancel: ["الغاء", "الغي", "الغى", "مش هقدر اجي", "مش جاي", "cancel"],
    resched: ["تاجيل", "اجل", "غير الميعاد", "اغير الميعاد", "اغير ميعادي", "غير ميعادي", "تغيير الميعاد", "اعدل الميعاد", "ميعاد تاني", "reschedule", "move my"],
    lookup: ["رقم الحجز", "حجزي", "حجزى", "my booking", "reference", "المرجع"],
    book: ["احجز", "اححز", "حجز", "موعد", "ميعاد", "معاد", "book", "appointment", "reserve", "a7gez", "a7gz", "7agz", "ahgez"],
    price: ["بكام", "كام", "سعر", "اسعار", "تكلفه", "ثمن", "price", "cost", "how much", "fees", "kam", "sa3r", "se3r"],
    hours: ["مواعيد العمل", "بتفتحوا", "بتقفلوا", "امتي تفتحوا", "ساعات العمل", "open", "hours", "closing", "close", "when do you", "مفتوح"],
    address: ["فين", "عنوان", "مكان", "مكانكم", "فرع", "فروع", "لوكيشن", "address", "where", "location", "directions", "feen", "3enwan", "branch"],
    doctors: ["دكتور", "دكتوره", "دكاتره", "الطبيب", "مين بيعمل", "doctor", "dr ", "who does", "specialist"],
    services: ["خدمات", "بتعملوا ايه", "ايه الخدمات", "services", "what do you offer", "treatments"],
    insurance: ["تامين", "insurance"],
    pay: ["فيزا", "كاش", "تقسيط", "محفظه", "فودافون", "instal", "visa", "cash", "pay", "card"],
    park: ["باركينج", "باركنج", "اركن", "parking", "park"],
    cancelPolicy: ["سياسه الالغاء", "رسوم", "cancel policy", "cancellation fee"],
    walkin: ["بدون ميعاد", "من غير ميعاد", "walk in", "walk-in"],
    child: ["اطفال", "طفل", "عيل", "child", "kids"],
    wait: ["انتظار", "هستني", "wait", "delay"],
    offer: ["عرض", "عروض", "خصم", "discount", "offer", "package", "باكدج"],
    thanks: ["شكرا", "متشكر", "تسلم", "thanks", "thank you"],
    social: ["الحمد لله", "تمام", "كويس", "ربنا يخليك", "fine", "good thanks", "not bad"],
    isbot: ["بوت", "روبوت", "bot", "robot", "برنامج", "ماشين", "انت مين", "مين انت", "are you real", "human or"],
    discount: ["خصم", "تخفيض", "تخفض", "ارخص", "أرخص", "نفس السعر", "اوفر", "discount", "cheaper", "lower the price", "best price"],
    greet: ["مرحبا", "السلام عليكم", "اهلا", "هاي", "هلو", "صباح", "مساء", "ازيك", "hello", "hi", "hey", "good morning", "good evening"],
    yes: ["تاكيد", "اكد", "موافق", "ايوه", "نعم", "ماشي", "confirm", "yes", "ok", "okay", "sure"],
    no: ["الغاء", "لا", "مش عايز", "cancel", "no", "nope"],
    skip: ["تخطي", "تخطى", "skip"]
  };

  // keywords are normalised once, so "إسكندرية" matches "اسكندريه" like every message does
  Object.keys(K).forEach(k => { K[k] = K[k].map(norm); });

  function findService(raw) {
    const tk = tokens(norm(raw));
    const hit = C.services.find(s => {
      const words = (norm(s.ar) + " " + norm(s.en)).split(" ").filter(w => w.length >= 4 || w === "كشف");
      return words.some(w => wordHit(tk, w));
    });
    return hit ? hit.id : null;
  }
  function findBranch(raw) {
    const t = norm(raw);
    if (hasAny(t, ["مهندسين", "mohandessin", "mohandeseen", "جامعه الدول", "دقي", "جيزه", "giza"])) return "moh";
    if (hasAny(t, ["تجمع", "تجميع", "tagamoa", "teseen", "تسعين", "قاهره الجديده", "new cairo", "خامس"])) return "tag";
    return null;
  }

  function detect(raw) {
    const t = norm(raw);
    // "الرقم ده غلط" puts a word between the two, so match the pair rather than the phrase
    if (/غلط|غلطانه/.test(t) && /رقم|نمره|number/.test(t)) return "wrongNumber";
    const hit = k => hasAny(t, K[k]);
    if (hit("emergency")) return "emergency";
    if (hit("wrongNumber")) return "wrongNumber";
    if (hit("medical")) return "medical";
    if (hit("isbot")) return "isbot";
    if (hit("discount")) return "discount";
    if (hit("complaint")) return "complaint";
    if (hit("human")) return "human";
    if (hit("cancelPolicy")) return "cancelPolicy";
    if (hit("resched")) return "resched";
    if (hit("cancel")) return "cancel";
    if (RE_REF.test(raw) || hit("lookup")) return "lookup";
    if (hit("book")) return "book";
    if (hit("branch3")) return "branch3";
    if (hit("price")) return "price";
    if (hit("hours")) return "hours";
    if (hit("address")) return "address";
    if (hit("doctors")) return "doctors";
    if (hit("insurance")) return "insurance";
    if (hit("pay")) return "pay";
    if (hit("park")) return "park";
    if (hit("walkin")) return "walkin";
    if (hit("child")) return "child";
    if (hit("wait")) return "wait";
    if (hit("offer")) return "offer";
    if (hit("services")) return "services";
    if (hit("thanks")) return "thanks";
    if (hit("social")) return "social";
    if (hit("greet")) return "greet";
    if (findService(raw)) return "services";
    return "unknown";
  }

  // ---------- state ----------
  function newState(nowMs) {
    // the page passes the real clock, rounded up to five minutes, so no offered slot is ever in the past
    const start = nowMs ? Math.ceil(nowMs / (5 * MIN)) * 5 * MIN : T0;
    const s = {
      now: start, slots: [], holds: [], bookings: [], messages: [], events: [],
      outbox: [], sheet: [],
      conv: { step: "idle", draft: {}, lang: "ar", lastRef: null, offer: [], offerBranch: null },
      seq: 1001, today: dayStart(start)
    };
    C.branches.forEach(b => {
      for (let d = 0; d < 6; d++) {
        const day = s.today + d * DAY;
        if (at(day).getUTCDay() === 5) continue; // Friday closed
        for (let h = C.openFromHour; h < C.openToHour; h++) s.slots.push({ b: b.id, t: day + h * HOUR });
      }
    });
    seed(s);
    return s;
  }

  function seed(s) {
    const y = s.today - DAY;
    const nextFree = (br, after) => {
      const hit = s.slots.find(v => v.b === br && v.t >= after && slotState(s, br, v.t) === "free");
      return hit ? hit.t : null;
    };
    const rows = [
      { name: "سارة فؤاد", phone: "0100 111 2233", service: "consult", branch: "tag", after: s.now + 45 * MIN, status: "booked", created: y + 15 * HOUR },
      { name: "منى سامي", phone: "0111 222 3344", service: "botox", branch: "moh", after: s.now + 2 * HOUR, status: "booked", created: y + 16 * HOUR },
      { name: "أحمد زكي", phone: "0122 333 4455", service: "laser", branch: "tag", after: s.today + DAY + 12 * HOUR, status: "booked", created: y + 17 * HOUR },
      { name: "هدى رشاد", phone: "0100 444 5566", service: "hydra", branch: "moh", after: s.today + DAY + 17 * HOUR, status: "booked", created: y + 18 * HOUR },
      { name: "نادية حسن", phone: "0111 555 6677", service: "filler", branch: "tag", t: y + 14 * HOUR, status: "attended", created: y - DAY + 20 * HOUR },
      { name: "رانيا مجدي", phone: "0128 666 7788", service: "consult", branch: "moh", t: y + 17 * HOUR, status: "no_show", created: y - DAY + 21 * HOUR }
    ];
    rows.forEach(r => { if (!r.t && r.after) r.t = nextFree(r.branch, r.after); });
    rows.filter(r => r.t).forEach((r, i) => {
      const ref = "ORC-" + (s.seq++);
      const source = r.source || (i === 1 ? "phone" : "whatsapp");
      s.bookings.push({ ref, name: r.name, phone: r.phone, service: r.service, branch: r.branch, t: r.t, status: r.status, createdAt: r.created, reminded: false, called: true, mine: false, source });
      s.sheet.push({ ref, name: r.name, phone: r.phone, service: r.service, branch: r.branch, t: r.t, status: r.status, source, last: i < 4 ? (source === "phone" ? "حجز تليفون" : "حجز من الشات") : "تذكير اتبعت", updAt: 0, flash: null });
    });

    const Y = C.yesterday;
    const ev = (h, m, type, extra) => s.events.push(Object.assign({ at: y + h * HOUR + m * MIN, type }, extra || {}));
    let slot = 0;
    Object.keys(Y.intents).forEach(intent => {
      for (let n = 0; n < Y.intents[intent]; n++) {
        const h = 12 + ((slot * 7) % 9), m = (slot * 13) % 60;
        ev(h, m, "in", { intent, text: "" }); ev(h, m, "out"); slot++;
      }
    });
    for (let i = 0; i < Y.bookings; i++) ev(12 + i, 5, "booking", { ref: "ORC-" + (900 + i), branch: i % 2 ? "moh" : "tag" });
    for (let i = 0; i < Y.attended; i++) ev(14 + i, 40, "attended");
    for (let i = 0; i < Y.calls; i++) ev(13 + i, 15, "callback");
    ev(18, 20, "noshow", { ref: "ORC-905" });
    ev(13, 10, "cancel", { ref: "ORC-903" });
    Y.handoffTexts.forEach((txt, i) => ev(15 + i, 25, "handoff", { text: txt }));
    ev(21, 0, "report");

    const say = (from, text, m, kind) => s.messages.push({ from, text, at: s.now - (28 - m) * MIN, kind });
    say("bot", T.ar.greet(), 0);
    say("patient", "الأسعار عندكم كام؟", 3);
    say("bot", T.ar.prices(), 4);
    say("patient", "وعندكم فروع فين؟", 8);
    say("bot", T.ar.branches(), 9);
    [0, 1].forEach(i => { s.events.push({ at: s.now - (25 - i * 3) * MIN, type: "in", intent: i ? "address" : "price", text: "" }); s.events.push({ at: s.now - (24 - i * 3) * MIN, type: "out" }); });
  }

  const pick = (arr, s) => arr[(s.rot = ((s.rot || 0) + 1)) % arr.length];
  const isPast = (s, t) => t <= s.now;   // a slot that has started is not bookable
  const slotState = (s, b, t) => {
    const bk = s.bookings.find(x => x.branch === b && x.t === t && x.status !== "cancelled");
    if (bk) return bk.status;
    if (s.holds.some(h => h.b === b && h.t === t)) return "held";
    return "free";
  };
  const freeSlots = (s, b) => s.slots.filter(x => x.b === b && x.t >= s.now + 45 * MIN && slotState(s, b, x.t) === "free").map(x => x.t);
  function offer(s, b, day) {
    const out = [], per = {};
    let pool = freeSlots(s, b);
    if (day !== null && day !== undefined) {
      const want = s.today + day * DAY;
      const only = pool.filter(t => dayStart(t) === want);
      if (only.length) return only.slice(0, 6);
    }
    for (const t of pool) {
      const d = Math.floor(t / DAY);
      per[d] = (per[d] || 0) + 1;
      if (per[d] <= 2) out.push(t);
      if (out.length >= 6) break;
    }
    return out;
  }
  const branchLoad = s => C.branches.map(b => ({ b: b.id, free: freeSlots(s, b.id).length, booked: s.bookings.filter(x => x.branch === b.id && x.status === "booked").length }));

  // ---------- writing ----------
  function bot(s, text, kind) {
    if (s.conv && s.conv._prefix) { text = s.conv._prefix + " " + text; s.conv._prefix = null; }
    s.messages.push({ from: "bot", text, at: s.now, kind });
    s.events.push({ at: s.now, type: "out" });
  }
  function ev(s, type, extra) { s.events.push(Object.assign({ at: s.now, type }, extra || {})); }
  function handoff(s, text, why) { s.events.push({ at: s.now, type: "handoff", text, why }); }
  function upsertSheet(s, b, kind) {
    let row = s.sheet.find(r => r.ref === b.ref);
    if (!row) { row = { ref: b.ref, updAt: 0, flash: null }; s.sheet.push(row); }
    row.name = b.name; row.phone = b.phone || "—"; row.service = b.service; row.branch = b.branch; row.source = b.source || "whatsapp";
    row.t = b.t; row.status = b.status; row.last = kind || "حجز من الشات";
    row.updAt = s.now; row.flash = { kind: row.flash ? "upd" : "new", real: Date.now() };
  }

  // ---------- conversation ----------
  function receive(s, raw, forcedIntent) {
    const text = String(raw == null ? "" : raw).trim();
    if (!text) return;
    const c = s.conv;
    s.messages.push({ from: "patient", text, at: s.now });
    const franco = !isArabic(text) && /[a-z]/i.test(text) && /[237]/.test(text);
    // a bare reference ("ORC-1001"), a number or a phone number carries no language cue:
    // strip those first, and when nothing is left keep the language the conversation is already in.
    const bare = text.replace(/orc[-\s]?\d{3,4}/gi, " ").replace(/[\d\s+()-]/g, " ");
    const latinWords = (bare.match(/[a-z]{2,}/gi) || []);
    const looksEnglish = latinWords.length >= 2 ||
      /(^|\s)(hi|hello|hey|price|prices|cost|book|booking|appointment|hours|open|address|where|doctor|insurance|pay|card|thanks|yes|no|the|is|are|you|i|want|need|how|much|what|can|do|bot|discount|night|friday)(\s|$)/i.test(text);
    if (isArabic(text) || franco) c.lang = "ar";
    else if (looksEnglish) c.lang = "en";
    const L = T[c.lang];
    const intent = forcedIntent || detect(text);
    // "صباح الخير، بكام البوتوكس؟" gets the greeting back and then the answer
    if (intent !== "greet" && intent !== "social" && isGreet(text)) s.conv._prefix = greetLine(c.lang, norm(text));
    s.events.push({ at: s.now, type: "in", intent, text });

    const num = /^\d{1,2}$/.test(text) ? Number(text) : null;

    // an emoji on its own, or a sticker-style message: answer like a person, no guessing
    if (!/[a-z\u0600-\u06FF\d]/i.test(text)) {
      s.events[s.events.length - 1].intent = "social";
      return bot(s, pick(L.emoji(), s));
    }

    if (c.step === "service" && num && num >= 1 && num <= C.services.length) {
      c.draft.service = C.services[num - 1].id;
      return nextAfterService(s);
    }
    if (c.step === "branch" && num && num >= 1 && num <= C.branches.length) {
      c.draft.branch = C.branches[num - 1].id;
      return askSlot(s);
    }
    if (c.step === "slot" && num) {
      const t = c.offer[num - 1];
      if (!t) return bot(s, L.badNum());
      if (slotState(s, c.offerBranch, t) !== "free") return askSlot(s, true);
      c.draft.t = t;
      // moving an existing booking: the name and number are already known, so go straight to the hold
      if (c.moving) {
        const old = s.bookings.find(x => x.ref === c.moving);
        if (old) {
          const h = { b: old.branch, t, name: old.name, phone: old.phone, service: old.service, until: s.now + C.holdMinutes * MIN };
          s.holds.push(h); c.step = "confirm";
          return bot(s, L.held(h.b, t, C.holdMinutes));
        }
        c.moving = null;
      }
      c.step = "name";
      return bot(s, L.askName());
    }
    if (c.step === "dup") {
      const keep = /سيبه|سيبو|خلاص|keep|leave|ok/i.test(text);
      const move = /غير|غيّر|بدل|move|change/i.test(text);
      const old = s.bookings.find(x => x.ref === c.draft.dupRef);
      if (move && old) {
        c.moving = old.ref; c.step = "slot"; c.draft = { service: old.service, branch: old.branch };
        return askSlot(s);
      }
      c.step = "idle"; c.draft = {};
      return bot(s, L.dupKept());
    }
    if (c.step === "moveRef") {
      const m = String(raw).match(RE_REF);
      const b = m ? s.bookings.find(x => x.ref.toUpperCase() === ("ORC-" + m[1])) : (c.lastRef ? s.bookings.find(x => x.ref === c.lastRef) : null);
      if (!b || b.status !== "booked") return bot(s, L.askMoveRef());
      c.moving = b.ref; c.step = "slot"; c.draft = { service: b.service, branch: b.branch };
      return askSlot(s);
    }
    if (c.step === "confirm") {
      const yes = hasAny(norm(text), K.yes) || /^(1|y|yes|تاكيد)$/.test(norm(text));
      const no = hasAny(norm(text), K.no) || /^(2|n|no|الغاء)$/.test(norm(text));
      const h = s.holds.find(x => x.t === c.draft.t && x.b === c.draft.branch);
      if (!h) { c.step = "idle"; c.draft = {}; return bot(s, L.expired()); }
      if (no && !yes) {
        s.holds = s.holds.filter(x => x !== h); c.step = "idle"; c.draft = {};
        return bot(s, L.released());
      }
      if (yes) return commit(s, h);
      return bot(s, L.held(h.b, h.t, C.holdMinutes));
    }
    if (c.step === "name") {
      const nm = text.replace(/\s+/g, " ").trim();
      const words = nm.split(" ");
      const good = nm.length <= 40 && words.length >= 2 && !/\d/.test(nm) &&
        words.every(w => /^[\u0600-\u06FF]{2,}$/.test(w) || /^[A-Za-z][A-Za-z'.-]+$/.test(w));
      if (!good) return bot(s, L.askNameAgain());
      c.draft.name = nm; c.step = "phone";
      return bot(s, L.askPhone());
    }
    if (c.step === "phone") {
      const skip = hasAny(norm(text), K.skip);
      if (!skip) {
        const p = normPhone(text);
        if (!p) return bot(s, L.askPhoneAgain());
        c.draft.phone = p;
      } else c.draft.phone = "";
      const b = c.draft.branch, t = c.draft.t;
      if (slotState(s, b, t) !== "free") { c.step = "slot"; return askSlot(s, true); }
      const h = { b, t, name: c.draft.name, phone: c.draft.phone, service: c.draft.service, until: s.now + C.holdMinutes * MIN };
      s.holds.push(h); c.step = "confirm"; ev(s, "hold", { t, b });
      return bot(s, L.held(b, t, C.holdMinutes));
    }

    const mine = s.bookings.filter(x => x.mine && x.status === "booked" && x.reminded).sort((a, b) => a.t - b.t)[0];
    if (c.step === "idle" && mine && /^(1|2)$/.test(text.trim())) {
      if (text.trim() === "1") { mine.confirmed = true; return bot(s, L.confirmedRem()); }
      mine.status = "cancelled"; upsertSheet(s, mine, "إلغاء من التذكير");
      ev(s, "cancel", { ref: mine.ref }); return bot(s, L.bookingCancelledRem());
    }

    switch (intent) {
      case "lookup": {
        const m = String(raw).match(RE_REF);
        const b = m ? s.bookings.find(x => x.ref.toUpperCase() === ("ORC-" + m[1])) : (c.lastRef ? s.bookings.find(x => x.ref === c.lastRef) : null);
        return bot(s, b ? L.lookup(b) : L.notFound());
      }
      case "emergency": handoff(s, text.slice(0, 80), "emergency"); return bot(s, L.emergency());
      case "wrongNumber": handoff(s, text.slice(0, 80), "wrong number"); return bot(s, L.wrongNumber());
      case "branch3": return bot(s, L.branch3());
      case "medical": handoff(s, text.slice(0, 80), "medical"); return bot(s, L.medical());
      case "isbot": return bot(s, L.isBot());
      case "discount": return bot(s, L.discount());
      case "complaint": handoff(s, text.slice(0, 80), "complaint"); return bot(s, L.complaint());
      case "human": handoff(s, text.slice(0, 80), "asked for a person"); return bot(s, L.human());
      case "cancel": {
        const m = String(raw).match(RE_REF);
        const b = m ? s.bookings.find(x => x.ref.toUpperCase() === ("ORC-" + m[1])) : (c.lastRef ? s.bookings.find(x => x.ref === c.lastRef && x.status === "booked") : null);
        if (!b) { c.step = "idle"; return bot(s, L.askRef()); }
        b.status = "cancelled"; upsertSheet(s, b, "إلغاء"); ev(s, "cancel", { ref: b.ref });
        return bot(s, L.cancelled(b.ref));
      }
      case "resched": {
        const m = String(raw).match(RE_REF);
        const b = m ? s.bookings.find(x => x.ref.toUpperCase() === ("ORC-" + m[1])) : (c.lastRef ? s.bookings.find(x => x.ref === c.lastRef && x.status === "booked") : null);
        if (!b) { c.step = "moveRef"; return bot(s, L.askMoveRef()); }
        c.moving = b.ref; c.step = "slot"; c.draft = { service: b.service, branch: b.branch };
        return askSlot(s);
      }
      case "book": {
        c.step = "service"; c.draft = {}; c.offer = [];
        const day = dayWord(text);
        if (day !== null) c.draft.day = day;
        if (/بالليل|بعد التسعة|بعد 9|الفجر|at night|after 9|friday|الجمعه|الجمعة/.test(norm(text))) bot(s, L.closed());
        const svcHit = findService(text), brHit = findBranch(text);
        if (svcHit) { c.draft.service = svcHit; }
        if (brHit) { c.draft.branch = brHit; }
        if (c.draft.service) return nextAfterService(s);
        return bot(s, L.askService());
      }
      case "price": {
        const id = findService(text);
        return bot(s, id ? L.priceOne(id) : L.prices());
      }
      case "hours": return bot(s, L.hours());
      case "address": {
        const brHit = findBranch(text);
        if (brHit) return bot(s, L.branchOne(brHit));
        return bot(s, L.branches());
      }
      case "doctors": return bot(s, L.doctors());
      case "services": {
        const id = findService(text);
        const wants = hasAny(norm(text), ["عايز", "عايزه", "عاوز", "عاوزه", "محتاج", "محتاجه", "حابه", "نفسي", "want", "need"]);
        if (id && wants) {
          c.step = "service"; c.draft = { service: id }; c.offer = [];
          const dw = dayWord(text);
          if (dw !== null) c.draft.day = dw;
          const br = findBranch(text);
          if (br) c.draft.branch = br;
          return nextAfterService(s);
        }
        return bot(s, L.services());
      }
      case "insurance": return bot(s, L.insurance());
      case "pay": return bot(s, L.pay());
      case "park": return bot(s, L.park());
      case "cancelPolicy": return bot(s, L.cancelPolicy());
      case "walkin": return bot(s, L.walkin());
      case "child": return bot(s, L.child());
      case "wait": return bot(s, L.wait());
      case "offer": return bot(s, L.offer());
      case "thanks": return bot(s, L.thanks());
      case "social": return bot(s, pick(L.social(), s));
      case "greet": {
        const t = norm(text);
        const back = /ازيك|اخبارك|عامل ايه|عامله ايه|how are you/.test(t);
        const head = back ? pick(L.greetBack(), s) : greetLine(c.lang, t);
        return bot(s, head + " " + pick(L.greetAsk(), s));
      }
      default: {
        // no guessing: one clarifying question, and the clinic still sees the message
        handoff(s, text.slice(0, 80), "no answer in the answer list");
        const bank = L.unclear();
        return bot(s, bank[(s.unclear = ((s.unclear || 0) + 1)) % bank.length]);
      }
    }
  }

  function nextAfterService(s) {
    const c = s.conv, L = T[c.lang];
    if (c.draft.branch) return askSlot(s);
    c.step = "branch";
    return bot(s, L.askBranch());
  }

  function askSlot(s, again) {
    const c = s.conv, L = T[c.lang], b = c.draft.branch || C.branches[0].id;
    const list = offer(s, b, c.draft.day);
    if (!list.length) { c.step = "idle"; handoff(s, "no free slots at " + b, "no slots"); return bot(s, L.noSlots(b)); }
    c.offer = list; c.offerBranch = b; c.step = "slot";
    const lead = again ? (c.lang === "ar" ? "الميعاد ده اتحجز في اللحظة دي. " : "That one was taken just now. ") : "";
    return bot(s, lead + L.askSlot(b, list));
  }

  // booking started by tapping a free slot in the clinic's calendar
  function startAt(s, b, t) {
    if (isPast(s, t) || slotState(s, b, t) !== "free") return false;
    const c = s.conv;
    c.step = "service"; c.draft = { branch: b, t }; c.offer = []; c.offerBranch = b;
    bot(s, T[c.lang].askService());
    return true;
  }

  function commit(s, h) {
    const c = s.conv, L = T[c.lang];
    // someone else may have taken this slot while it was held: a phone booking at the desk, another patient
    const taken = s.bookings.find(x => x.branch === h.b && x.t === h.t && x.status !== "cancelled");
    if (taken) {
      s.holds = s.holds.filter(x => x !== h);
      c.step = "slot"; c.draft.t = null;
      return askSlot(s, true);
    }
    s.holds = s.holds.filter(x => x !== h);
    if (c.moving) {
      const old = s.bookings.find(x => x.ref === c.moving);
      if (old) {
        old.t = h.t; old.branch = h.b;
        old.r24 = false; old.r2 = false; old.reminded = false;
        old.callAt = Math.min(s.now + C.callBackHours * HOUR, h.t - 45 * MIN);
        old.called = false;
        upsertSheet(s, old, "تغيير ميعاد");
        ev(s, "resched", { ref: old.ref, branch: old.branch });
        c.moving = null; c.step = "idle"; c.draft = {}; c.offer = [];
        return bot(s, L.moved(old));
      }
      c.moving = null;
    }
    // the same patient booking twice: say so instead of writing a second row
    const dup = h.phone
      ? s.bookings.find(x => x.mine && x.status === "booked" && x.t > s.now && (x.phone === (normPhone(h.phone) || h.phone)))
      : s.bookings.find(x => x.mine && x.status === "booked" && x.t > s.now && x.name === h.name);
    if (dup) {
      c.step = "dup"; c.draft = { dupRef: dup.ref };
      return bot(s, L.dup(dup));
    }
    const b = {
      ref: "ORC-" + (s.seq++), name: h.name, phone: h.phone ? normPhone(h.phone) || h.phone : "", service: h.service, branch: h.b, t: h.t,
      status: "booked", createdAt: s.now, reminded: false, called: false, mine: true, lang: c.lang, source: "whatsapp",
      callAt: Math.min(s.now + C.callBackHours * HOUR, h.t - 45 * MIN)
    };
    s.bookings.push(b);
    upsertSheet(s, b, "حجز من الشات");
    ev(s, "booking", { ref: b.ref, branch: b.branch });
    ev(s, "call_scheduled", { ref: b.ref, at: b.callAt });
    c.step = "idle"; c.draft = {}; c.lastRef = b.ref; c.offer = [];
    return bot(s, L.booked(b));
  }

  // ---------- clock ----------
  function advance(s, minutes) {
    const target = s.now + minutes * MIN;
    // two events can land on the same minute (a call 45 minutes before a visit, and another
    // visit's no-show at that same minute), so a candidate at the minute just reached still counts
    for (let guard = 0; guard < 500; guard++) {
      const cand = [];
      s.holds.forEach(h => cand.push({ at: h.until, k: "hold", h }));
      s.bookings.filter(b => b.status === "booked").forEach(b => {
        if (!b.r24) cand.push({ at: b.t - 24 * HOUR, k: "r24", b });
        if (!b.r2) cand.push({ at: b.t - 2 * HOUR, k: "r2", b });
        if (b.callAt && !b.called) cand.push({ at: b.callAt, k: "call", b });
        cand.push({ at: b.t + C.graceMinutes * MIN, k: "ns", b });
      });
      const next = cand.filter(e => e.at >= s.now && e.at <= target).sort((a, b) => a.at - b.at)[0];
      if (!next) break;
      s.now = next.at;
      if (next.k === "hold") {
        s.holds = s.holds.filter(x => x !== next.h);
        ev(s, "hold_expired", { t: next.h.t });
        if (s.conv.step === "confirm" && s.conv.draft.t === next.h.t) { s.conv.step = "idle"; s.conv.draft = {}; bot(s, T[s.conv.lang].expired()); }
      } else if (next.k === "r24" || next.k === "r2") {
        const b = next.b;
        if (next.k === "r24") b.r24 = true; else b.r2 = true;
        if (b.status !== "booked") continue;
        b.reminded = true;
        ev(s, "reminder", { ref: b.ref, kind: next.k });
        s.outbox.push({ at: s.now, ref: b.ref, text: T[b.lang || "ar"].remind(b) });
        if (b.mine) bot(s, T[b.lang || "ar"].remind(b));
      } else if (next.k === "call") {
        const b = next.b;
        b.called = true;
        ev(s, "callback", { ref: b.ref, branch: b.branch });
        if (b.mine) bot(s, T[b.lang || "ar"].callLog(b), "call");
      } else if (next.k === "ns") {
        const b = next.b;
        if (b.status !== "booked") continue;
        b.status = "no_show"; upsertSheet(s, b, "غياب");
        ev(s, "noshow", { ref: b.ref });
        if (b.mine) bot(s, T[b.lang || "ar"].noshowMsg());
      }
    }
    s.now = target;
  }

  // staff take a booking by hand (a phone call from a Gulf caller, a walk-in, anything).
  // Same availability rule as the chat: one booking per slot, whatever its source.
  function normPhoneLoose(p) {
    const d = String(p || "").replace(/[^\d]/g, "");
    if (d.length < 7 || d.length > 15) return null;
    return d.length <= 7 ? d : d.replace(/(\d{3,4})(\d{3})(\d{2,4})$/, "$1 $2 $3");
  }
  function addBooking(s, input) {
    const name = String(input.name || "").replace(/\s+/g, " ").trim();
    const words = name.split(" ");
    if (words.length < 2 || /\d/.test(name)) return { ok: false, error: "name" };
    const phone = normPhoneLoose(input.phone);
    if (!phone) return { ok: false, error: "phone" };
    if (!C.services.some(x => x.id === input.service)) return { ok: false, error: "service" };
    const branch = C.branches.some(x => x.id === input.branch) ? input.branch : C.branches[0].id;
    const t = Number(input.t);
    if (!s.slots.some(x => x.b === branch && x.t === t)) return { ok: false, error: "slot" };
    if (isPast(s, t)) return { ok: false, error: "past" };
    const clash = s.bookings.find(x => x.branch === branch && x.t === t && x.status !== "cancelled");
    if (clash) return { ok: false, error: "clash", clash };
    const src = C.sources.some(x => x.id === input.source) ? input.source : "phone";
    const b = {
      ref: "ORC-" + (s.seq++), name, phone, service: input.service, branch, t,
      status: "booked", createdAt: s.now, source: src, reminded: false, called: true, mine: false, staff: true
    };
    s.bookings.push(b);
    upsertSheet(s, b, src === "phone" ? "حجز تليفون" : "حجز من الاستقبال");
    ev(s, "booking", { ref: b.ref, branch, source: src });
    return { ok: true, booking: b };
  }

  function checkIn(s, ref) {
    const b = s.bookings.find(x => x.ref === ref);
    if (!b || b.status !== "booked") return false;
    b.status = "attended"; upsertSheet(s, b, "حضر");
    ev(s, "attended", { ref });
    return true;
  }

  // ---------- report ----------
  function report(s, day) {
    const a = dayStart(day), z = a + DAY;
    const e = s.events.filter(x => x.at >= a && x.at < z);
    const count = t => e.filter(x => x.type === t).length;
    const intents = {};
    e.filter(x => x.type === "in").forEach(x => { intents[x.intent || "unknown"] = (intents[x.intent || "unknown"] || 0) + 1; });
    const top = Object.keys(intents).filter(k => k !== "unknown" && k !== "other").map(k => ({ k, n: intents[k] })).sort((x, y) => y.n - x.n).slice(0, 3);
    // bookings taken that day, plus the appointments standing in that day's calendar,
    // so the report and the calendar cannot disagree in front of a clinic owner
    const seen = new Map();
    e.filter(x => x.type === "booking").forEach(x => { if (!seen.has(x.ref)) seen.set(x.ref, x.branch); });
    s.bookings.filter(b => dayStart(b.t) === a && b.status !== "cancelled").forEach(b => { if (!seen.has(b.ref)) seen.set(b.ref, b.branch); });
    const slotOf = ref => { const b = s.bookings.find(x => x.ref === ref); return b ? b.t : a; };
    const bookings = [...seen.keys()].map(ref => ({ ref })).sort((x, y) => slotOf(x.ref) - slotOf(y.ref));
    const perBranch = {};
    [...seen.values()].forEach(br => { if (br) perBranch[br] = (perBranch[br] || 0) + 1; });
    const perSource = {};
    [...seen.keys()].forEach(ref => {
      const b = s.bookings.find(x => x.ref === ref);
      const src = b ? (b.source || "whatsapp") : "whatsapp";
      perSource[src] = (perSource[src] || 0) + 1;
    });
    return {
      day: a, in: count("in"), out: count("out"),
      bookings: bookings.map(x => x.ref), perBranch, perSource,
      attended: count("attended"), noshow: count("noshow"), cancel: count("cancel"),
      reminders: count("reminder"), callbacks: count("callback"), callsScheduled: count("call_scheduled"),
      handoffs: e.filter(x => x.type === "handoff").map(x => ({ text: x.text, why: x.why })),
      top, intents
    };
  }

  const intentAr = { price: "الأسعار", hours: "المواعيد", book: "حجز", address: "العنوان والفروع", medical: "أسئلة طبية", doctors: "الدكاترة", other: "أسئلة تانية", unknown: "أسئلة تانية", cancel: "إلغاء", lookup: "استعلام عن حجز", pay: "الدفع", insurance: "التأمين", greet: "ترحيب", thanks: "شكر", services: "الخدمات", park: "الباركينج", wait: "الانتظار", complaint: "شكاوى", human: "طلب موظف", child: "الأطفال", walkin: "بدون ميعاد", resched: "تأجيل", offer: "عروض", cancelPolicy: "سياسة الإلغاء" };

  function reportText(s, day) {
    const r = report(s, day);
    const lines = [];
    lines.push("تقرير " + fmtDay(day) + " — " + C.nameAr);
    lines.push("");
    lines.push("رسايل اترد عليها: " + r.in);
    let bk = "حجوزات: " + r.bookings.length;
    if (r.bookings.length) {
      bk += " (" + r.bookings.join("، ") + ")";
      const pb = Object.keys(r.perBranch).map(k => BR(k).shortAr + " " + r.perBranch[k]).join(" · ");
      if (pb) bk += "\n   " + pb;
      const ps = Object.keys(r.perSource).map(k => srcLabel(k, "ar") + " " + r.perSource[k]).join(" · ");
      if (ps) bk += "\n   " + ps;
    }
    lines.push(bk);
    lines.push("مكالمات تأكيد: " + r.callbacks);
    lines.push("حضروا: " + r.attended);
    lines.push("غياب: " + r.noshow);
    lines.push("إلغاء: " + r.cancel);
    lines.push("اتحوّل لموظف: " + r.handoffs.length);
    if (r.handoffs.length) r.handoffs.slice(0, 3).forEach(h => lines.push("   • " + h.text));
    if (r.top.length) { lines.push(""); lines.push("أكتر الأسئلة: " + r.top.map(t => (intentAr[t.k] || t.k) + " (" + t.n + ")").join("، ")); }
    return lines.join("\n");
  }

  function calls(s) {
    return s.bookings
      .filter(b => b.callAt && b.mine !== null && b.status !== "cancelled")
      .filter(b => b.called || b.callAt > s.now - DAY)
      .map(b => ({ ref: b.ref, name: b.name, phone: b.phone || "—", branch: b.branch, at: b.callAt, done: !!b.called, status: b.status }))
      .sort((x, y) => x.at - y.at);
  }

  // ---- doors for the conversation layer (chat-layer.js) ----
  function plan(s, raw) {
    const text = String(raw == null ? "" : raw).trim();
    const intent = detect(text);
    return { intent, confident: intent !== "unknown" };
  }
  function answer(s, raw, text, opts) {
    const o = opts || {};
    const t = String(raw == null ? "" : raw).trim();
    s.messages.push({ from: "patient", text: t, at: s.now });
    s.events.push({ at: s.now, type: "in", intent: o.intent || "chat", text: t });
    if (o.handoff) handoff(s, t.slice(0, 80), o.why || "the assistant passed it to the clinic");
    bot(s, text);
  }
  function knowledge(lang) {
    const L = lang === "en";
    const out = [];
    out.push((L ? "Clinic: " : "العيادة: ") + (L ? C.nameEn : C.nameAr));
    C.branches.forEach(b => out.push("- " + (L ? b.en : b.ar) + ": " + b.addressAr + " (" + b.landmarkAr + "). " + (L ? "Phone " : "تليفون ") + b.phone));
    out.push((L ? "Hours: Saturday to Thursday 12:00-21:00. Closed Friday." : "المواعيد: السبت للخميس من 12 الظهر لـ 9 بالليل، والجمعة إجازة."));
    C.services.forEach(sv => out.push("- " + (L ? sv.en : sv.ar) + ": " + nf(sv.price) + (L ? " EGP" : " جنيه")));
    C.doctors.forEach(d => out.push("- " + (L ? d.en : d.ar) + " (" + (L ? d.specEn : d.specAr) + ", " + BR(d.branch).ar + ")"));
    out.push((L ? "No insurance contracts. " : "مفيش تعاقد تأمين. ") + C.faq.payAr);
    out.push(C.faq.cancelAr + " " + C.faq.walkInAr + " " + C.faq.parkAr + " " + C.faq.childAr + " " + C.faq.offerAr);
    return out.join("\n");
  }

  const API = {
    CLINIC: C, T0, MIN, HOUR, DAY, TZ, DOW, MON, fmt, fmtDay, fmtTime, dayStart, nf, svc, svcPrice, BR,
    statusAr, statusEn, intentAr, SRC, srcLabel, addBooking, normPhoneLoose, plan, answer, knowledge, fmtPhone, normPhone, dayWord, newState, receive, advance, checkIn, report, reportText, calls,
    slotState, isPast, freeSlots, offer, branchLoad, detect, norm, startAt, findService, findBranch
  };
  if (typeof module !== "undefined") module.exports = API;
  if (typeof window !== "undefined") window.Engine = API;
})();
