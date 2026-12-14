// data.js - everything the demo "knows" about the clinic.
// Every name, phone number, price and patient row here is invented for the demo.
(function () {
  const CLINIC = {
    nameAr: "عيادة أوركيد للتجميل",
    nameEn: "Orchid Clinic (demo)",
    tagAr: "ديمو · بيانات وهمية",
    phone: "0100 000 0000",
    hoursAr: "من السبت للخميس، من 12 الظهر لـ 9 بالليل. الجمعة إجازة.",
    hoursShortAr: "12 ظهرًا – 9 مساءً، السبت للخميس",
    openFromHour: 12,
    openToHour: 21,
    holdMinutes: 10,
    graceMinutes: 15,
    callBackHours: 2,

    branches: [
      {
        id: "tag", ar: "فرع التجمع الخامس", shortAr: "التجمع", en: "Fifth Settlement",
        addressAr: "27 شارع التسعين الشمالي، التجمع الخامس، القاهرة الجديدة",
        landmarkAr: "فوق صيدلية المدينة، الدور الثاني، قبل مول كايرو بلازا",
        maps: "https://maps.google.com/?q=30.0086,31.4913",
        phone: "0100 000 0001"
      },
      {
        id: "moh", ar: "فرع المهندسين", shortAr: "المهندسين", en: "Mohandessin",
        addressAr: "12 شارع جامعة الدول العربية، المهندسين، الجيزة",
        landmarkAr: "برج النيل، الدور الخامس، أمام محطة مترو جامعة الدول",
        maps: "https://maps.google.com/?q=30.0561,31.2000",
        phone: "0100 000 0002"
      }
    ],

    // where a booking came from: add an entry here and it shows up in the desk form and on every card
    sources: [
      { id: "whatsapp", ar: "واتساب", en: "WhatsApp" },
      { id: "phone", ar: "تليفون", en: "Phone" },
      { id: "walkin", ar: "زيارة", en: "Walk-in" }
    ],

    services: [
      { id: "consult", ar: "كشف واستشارة", en: "Consultation", price: 300, mins: 20 },
      { id: "botox", ar: "بوتوكس", en: "Botox", price: 3500, mins: 30 },
      { id: "filler", ar: "فيلر شفايف", en: "Lip filler", price: 4500, mins: 45 },
      { id: "laser", ar: "ليزر إزالة شعر (الجلسة)", en: "Laser hair removal (session)", price: 1200, mins: 30 },
      { id: "hydra", ar: "هايدرافيشل", en: "Hydrafacial", price: 1500, mins: 60 }
    ],

    doctors: [
      { ar: "د. هالة منصور", en: "Dr Hala Mansour", specAr: "تجميل الوجه والحقن", specEn: "facial aesthetics and injectables", branch: "tag", daysAr: "السبت والثلاثاء والخميس" },
      { ar: "د. كريم عادل", en: "Dr Karim Adel", specAr: "الليزر والجلدية", specEn: "laser and dermatology", branch: "moh", daysAr: "الأحد والاثنين والأربعاء" }
    ],

    faq: {
      insuranceAr: "مفيش تعاقد مع شركات التأمين في الوقت الحالي. الدفع كاش أو فيزا أو محفظة إلكترونية.",
      payAr: "الدفع كاش أو فيزا/ماستركارد أو محفظة. تقسيط على 3 شهور للخدمات اللي فوق 5,000 جنيه، وبيتحدد في الاستشارة.",
      parkAr: "الباركينج في جراج المبنى، وأول ساعتين على حساب العيادة.",
      cancelAr: "تقدر تلغي أو تأجل من غير أي رسوم لو قبل الميعاد بـ 6 ساعات. أقل من كده بيتحسب كشف.",
      walkInAr: "بنستقبل حالات بدون ميعاد لو في فاضي، بس الأفضل تحجز عشان متستناش.",
      childAr: "العيادة للكبار من 18 سنة، والحالات الأقل من كده بتحوّل لعيادة أطفال متخصصة.",
      waitAr: "بنمشي على الميعاد، ومتوسط الانتظار في العيادة أقل من 10 دقايق.",
      offerAr: "مفيش عروض دلوقتي. الأسعار ثابتة، واللي بيحدد السعر النهائي هو الكشف.",
      resultAr: "النتيجة بتختلف من حالة لحالة، وده بيفسره الدكتور في الكشف."
    },

    // what the clinic received yesterday (invented), used to fill the daily report
    yesterday: {
      in: 27,
      intents: { price: 9, hours: 5, book: 6, address: 3, medical: 2, other: 2 },
      bookings: 6,
      attended: 4,
      noshow: 1,
      cancel: 1,
      calls: 5,
      handoffs: 3,
      handoffTexts: [
        "سؤال عن نتيجة شد الوجه بعد شهر",
        "سؤال عن حساسية من البوتوكس",
        "طلب فاتورة قديمة بالاسم"
      ]
    }
  };
  if (typeof module !== "undefined") module.exports = CLINIC;
  if (typeof window !== "undefined") window.CLINIC = CLINIC;
})();
