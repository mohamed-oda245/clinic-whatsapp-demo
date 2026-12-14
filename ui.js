// ui.js - draws the phone. State lives in Engine; this file only renders and routes taps.
(function () {
  const E = window.Engine, C = window.CLINIC;
  let S = E.newState(Date.now());
  let view = "chat";
  let typing = false;
  let reportDay = E.dayStart(S.now);
  let slotsBranch = C.branches[0].id;
  let slotsDay = 0;
  let deskMsg = null;      // {ok, text} shown under the desk form
  let deskDay = 0;
  let deskPicked = false;
  const $ = s => document.querySelector(s);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const nl = s => esc(s).replace(/\n/g, "<br>");
  const dayLabel = d => d === E.dayStart(S.now) ? "النهاردة" : (d === E.dayStart(S.now) - E.DAY ? "امبارح" : E.fmtDay(d));

  // ---------- chat ----------
  function bubble(m) {
    if (m.kind === "call") return '<div class="callog">' + esc(m.text) + "</div>";
    const out = m.from === "patient";
    return '<div class="msg ' + (out ? "out" : "in") + '">' +
      '<div class="b" dir="auto">' + nl(m.text) +
      '<span class="t">' + E.fmtTime(m.at) + (out ? ' <span class="tick">✓✓</span>' : "") + "</span></div></div>";
  }
  function chipsFor() {
    const c = S.conv;
    if (c.step === "service") return C.services.map((s, i) => String(i + 1));
    if (c.step === "branch") return C.branches.map((b, i) => String(i + 1));
    if (c.step === "slot") return c.offer.map((t, i) => String(i + 1));
    if (c.step === "confirm") return ["تأكيد", "إلغاء"];
    if (c.step === "name") return [];
    if (c.step === "phone") return ["تخطي"];
    return ["احجز", "الأسعار", "الفروع", "المواعيد", "الدكاترة"];
  }
  function renderChat() {
    const el = $("#chat");
    let html = '<div class="sys">ديمو: كل الأسماء والأرقام والأسعار وهمية، ومفيش رسالة بتطلع من الصفحة، ومفيش ربط بواتساب.</div>';
    let last = null;
    S.messages.forEach(m => {
      const d = E.dayStart(m.at);
      if (d !== last) { last = d; html += '<div class="daychip">' + esc(dayLabel(d)) + "</div>"; }
      html += bubble(m);
    });
    if (typing) html += '<div class="msg in"><div class="b typing"><i></i><i></i><i></i></div></div>';
    el.innerHTML = html;
    el.scrollTop = el.scrollHeight;
    const ch = $("#chips");
    ch.innerHTML = chipsFor().map(t => '<button type="button" class="chip" data-say="' + esc(t) + '">' + esc(t) + "</button>").join("");
    ch.querySelectorAll("[data-say]").forEach(b => b.onclick = () => send(b.dataset.say));
  }
  async function send(text) {
    const v = String(text == null ? "" : text).trim();
    if (!v || typing) return;
    typing = true;
    // the patient's line shows at once; the reply comes from the layer (engine first, model only when it has to)
    S.messages.push({ from: "patient", text: v, at: S.now });
    renderChat();
    S.messages.pop();
    const started = Date.now();
    try { await window.ChatLayer.respond(S, v); }
    catch (e) { try { E.receive(S, v); } catch (e2) {} }
    const wait = Math.max(0, 320 - (Date.now() - started));
    setTimeout(() => { typing = false; render(); }, wait);
  }

  // ---------- slots ----------
  function renderSlots() {
    const all = S.slots.filter(x => x.b === slotsBranch);
    const days = [...new Set(all.map(x => E.dayStart(x.t)))].sort((a, b) => a - b);
    if (days.indexOf(slotsDay) < 0) slotsDay = days[0];
    const times = all.filter(x => E.dayStart(x.t) === slotsDay).map(x => x.t).sort((a, b) => a - b);
    const free = times.filter(t => !E.isPast(S, t) && E.slotState(S, slotsBranch, t) === "free").length;
    const pill = d => d === E.dayStart(S.now) ? "النهاردة" : (d === E.dayStart(S.now) + E.DAY ? "غدًا" : E.fmtDay(d).replace(" " + new Date(d + E.TZ).getUTCFullYear(), ""));
    let html = '<div class="pad">';
    html += '<div class="seg br">' + C.branches.map(b => '<button type="button" data-br="' + b.id + '" class="' + (slotsBranch === b.id ? "on" : "") + '">' + esc(b.ar) + "</button>").join("") + "</div>";
    html += '<div class="clock"><div><span class="muted">وقت الديمو</span><b>' + E.fmtTime(S.now) + '</b><span class="d">' + E.fmtDay(S.now) + "</span></div>" +
      '<div class="clock-btns"><button type="button" data-adv="15">+15 د</button><button type="button" data-adv="60">+ساعة</button><button type="button" data-adv="1440">+يوم</button></div></div>';
    html += '<div class="daypills">' + days.map(d => '<button type="button" data-day="' + d + '" class="' + (d === slotsDay ? "on" : "") + '">' + esc(pill(d)) + "</button>").join("") + "</div>";
    const pastN = times.filter(t => E.isPast(S, t)).length;
    const takenN = times.filter(t => !E.isPast(S, t) && E.slotState(S, slotsBranch, t) !== "free").length;
    html += '<p class="hint">' + free + " فاضي · " + takenN + " محجوز أو ماسك" + (pastN ? " · " + pastN + " فات" : "") + ". دوس على أي ميعاد فاضي عشان تحجزه من الشات. مكالمة التأكيد بتظهر في الشات بعد ساعتين من الحجز، أو دوس «+ساعة» مرتين.</p>";
    html += '<div class="slots">';
    times.forEach(t => {
      const past = E.isPast(S, t);
      const st = past ? "past" : E.slotState(S, slotsBranch, t);
      const b = S.bookings.find(x => x.branch === slotsBranch && x.t === t && x.status !== "cancelled");
      const label = { free: "فاضي", held: "ماسك", booked: "محجوز", attended: "حضر", no_show: "غياب", past: "فات" }[st] || st;
      html += '<button type="button" class="slot ' + st + '" data-t="' + t + '"' + (st === "free" ? "" : " disabled") + ">" +
        "<b>" + E.fmtTime(t) + "</b><span>" + label + (b ? " · " + esc(b.name.split(" ")[0]) : "") + "</span></button>";
    });
    html += "</div>";
    html += '<div class="legend"><span class="k free"></span>فاضي <span class="k held"></span>ماسك <span class="k booked"></span>محجوز <span class="k attended"></span>حضر <span class="k no_show"></span>غياب <span class="k past"></span>فات</div>';
    const dayB = S.bookings.filter(b => b.branch === slotsBranch && E.dayStart(b.t) === slotsDay).sort((a, b) => a.t - b.t);
    html += '<h3 class="sect">حجوزات ' + esc(pill(slotsDay)) + " في " + esc(E.BR(slotsBranch).shortAr) + "</h3>";
    html += dayB.length
      ? '<div class="booklist">' + dayB.map(b => '<div class="bk"><b>' + E.fmtTime(b.t) + "</b><span>" + esc(b.name) + " · " + esc(E.svc(b.service, "ar")) + " · " + esc(E.srcLabel(b.source, "ar")) + "</span><i>" + esc(b.ref) + '</i><em class="pill ' + b.status + '">' + esc(E.statusAr(b.status)) + "</em></div>").join("") + "</div>"
      : '<p class="hint">مفيش حجوزات في اليوم ده لسه.</p>';
    html += deskForm(times);
    html += "</div>";
    const el = $("#v-slots");
    el.innerHTML = html;
    el.querySelectorAll("[data-adv]").forEach(b => b.onclick = () => { E.advance(S, Number(b.dataset.adv)); reportDay = E.dayStart(S.now); render(); });
    el.querySelectorAll("[data-br]").forEach(b => b.onclick = () => { slotsBranch = b.dataset.br; slotsDay = 0; render(); });
    el.querySelectorAll("[data-day]").forEach(b => b.onclick = () => { slotsDay = Number(b.dataset.day); render(); });
    el.querySelectorAll(".slot[data-t]").forEach(b => b.onclick = () => {
      if (E.startAt(S, slotsBranch, Number(b.dataset.t))) { view = "chat"; render(); }
    });
    wireDesk();
  }

  function deskForm(times) {
    const days = [...new Set(S.slots.filter(x => x.b === slotsBranch).map(x => E.dayStart(x.t)))].sort((a, b) => a - b);
    const hasFree = d => S.slots.some(x => x.b === slotsBranch && E.dayStart(x.t) === d && !E.isPast(S, x.t) && E.slotState(S, slotsBranch, x.t) === "free");
    // open on the first day that still has something free, not on a day that has already gone
    if (days.indexOf(deskDay) < 0 || (!deskPicked && !hasFree(deskDay))) deskDay = days.find(hasFree) || days[0];
    const dayTimes = S.slots.filter(x => x.b === slotsBranch && E.dayStart(x.t) === deskDay).map(x => x.t).sort((a, b) => a - b);
    const firstFree = dayTimes.find(t => !E.isPast(S, t) && E.slotState(S, slotsBranch, t) === "free");
    let h = '<h3 class="sect">تسجيل حجز بالتليفون</h3>';
    h += '<form class="desk" id="deskform">';
    h += '<div class="frow"><label>الاسم</label><input name="name" autocomplete="off" placeholder="الاسم الأول والعيلة"></div>';
    h += '<div class="frow"><label>الموبايل</label><input name="phone" autocomplete="off" inputmode="tel" placeholder="+966 55 123 4567 أو 0100 123 4567"></div>';
    h += '<div class="frow"><label>الخدمة</label><select name="service">' + C.services.map(x => '<option value="' + x.id + '">' + esc(x.ar) + "</option>").join("") + "</select></div>";
    h += '<div class="frow"><label>اليوم</label><select name="day">' + days.map(d => '<option value="' + d + '"' + (d === deskDay ? " selected" : "") + ">" + esc(dayLabel(d)) + "</option>").join("") + "</select></div>";
    h += '<div class="frow"><label>الميعاد</label><select name="time">' + dayTimes.map(t => {
      const free = !E.isPast(S, t) && E.slotState(S, slotsBranch, t) === "free";
      const b = S.bookings.find(x => x.branch === slotsBranch && x.t === t && x.status !== "cancelled");
      const label = E.fmtTime(t) + (free ? " · فاضي" : (E.isPast(S, t) ? " · فات" : " · محجوز" + (b ? " " + b.name.split(" ")[0] : "")));
      // a taken time can still be chosen: the desk then gets a plain refusal instead of a silent gap
      return '<option value="' + t + '"' + (free && t === firstFree ? " selected" : "") + (E.isPast(S, t) ? " disabled" : "") + ">" + esc(label) + "</option>";
    }).join("") + "</select></div>";
    h += '<div class="frow"><label>المصدر</label><select name="source">' + C.sources.map(x => '<option value="' + x.id + '"' + (x.id === "phone" ? " selected" : "") + ">" + esc(x.ar) + "</option>").join("") + "</select></div>";
    h += '<button type="submit" class="deskgo">سجّل الحجز</button>';
    h += "</form>";
    if (deskMsg) h += '<p class="deskmsg ' + (deskMsg.ok ? "ok" : "bad") + '">' + esc(deskMsg.text) + "</p>";
    return h;
  }

  function wireDesk() {
    const f = $("#deskform");
    if (!f) return;
    f.querySelector('[name="day"]').onchange = e => { deskDay = Number(e.target.value); deskPicked = true; render(); };
    f.onsubmit = e => {
      e.preventDefault();
      const v = k => f.querySelector('[name="' + k + '"]').value;
      const r = E.addBooking(S, { name: v("name"), phone: v("phone"), service: v("service"), branch: slotsBranch, t: Number(v("time")), source: v("source") });
      if (r.ok) {
        deskMsg = { ok: true, text: "تم تسجيل حجز " + E.srcLabel(r.booking.source, "ar") + " — " + r.booking.name + "، " + E.fmt(r.booking.t) + "، رقم " + r.booking.ref + ". الميعاد ده قفل على البوت." };
      } else if (r.error === "clash") {
        deskMsg = { ok: false, text: "الميعاد ده محجوز بالفعل لـ " + r.clash.name + " (" + E.srcLabel(r.clash.source, "ar") + "، " + r.clash.ref + "). مفيش حجز مكرر — اختار ميعاد تاني." };
      } else if (r.error === "past") {
        deskMsg = { ok: false, text: "الميعاد ده عدّى. اختار ميعاد جاي." };
      } else if (r.error === "name") {
        deskMsg = { ok: false, text: "الاسم لازم يكون الاسم الأول والعيلة." };
      } else if (r.error === "phone") {
        deskMsg = { ok: false, text: "رقم الموبايل مش مكتمل. اكتبه كامل، عادي لو +966 أو 01." };
      } else {
        deskMsg = { ok: false, text: "مش قادر أسجل الحجز. راجع الخدمة والميعاد." };
      }
      render();
    };
  }

  // ---------- report ----------
  const tile = (n, label) => '<div class="tile"><b>' + n + "</b><span>" + esc(label) + "</span></div>";
  function renderReport() {
    const r = E.report(S, reportDay);
    const txt = E.reportText(S, reportDay);
    const calls = E.calls(S).slice(0, 6);
    let html = '<div class="pad">';
    html += '<div class="seg"><button type="button" data-day="today" class="' + (reportDay === E.dayStart(S.now) ? "on" : "") + '">النهاردة</button>' +
      '<button type="button" data-day="yest" class="' + (reportDay === E.dayStart(S.now) - E.DAY ? "on" : "") + '">امبارح</button></div>';
    html += '<div class="stats">' + tile(r.in, "رسالة اترد عليها") + tile(r.bookings.length, "حجز") +
      tile(r.callbacks, "مكالمة تأكيد") + tile(r.noshow, "غياب") + tile(r.handoffs.length, "اتحوّل لموظف") + tile(r.attended, "حضر") + "</div>";
    if (reportDay === E.dayStart(S.now) && !r.bookings.length) html += '<p class="hint">لسه مفيش حجوزات النهاردة. جرّب تحجز من الشات، أو دوس «امبارح» تشوف تقرير يوم كامل.</p>';
    html += '<h3 class="sect">التقرير اللي بيوصل واتساب العيادة كل يوم 9 مساءً</h3>';
    html += '<div class="report-msg" dir="auto">' + nl(txt) + '<div class="t">9:00 م <span class="tick">✓✓</span></div></div>';
    if (calls.length) {
      html += '<h3 class="sect">مكالمات تأكيد الحجز</h3><div class="calls">' + calls.map(c =>
        '<div class="call' + (c.done ? " done" : "") + '"><b>' + esc(c.name) + "</b><span>" + esc(E.BR(c.branch).shortAr) + " · " + esc(c.ref) + "</span><i>" +
        (c.done ? "اتصلنا " + E.fmtTime(c.at) : "مجدولة " + E.fmtTime(c.at)) + "</i></div>").join("") + "</div>";
    }
    if (r.top.length) {
      html += '<h3 class="sect">أكتر الأسئلة</h3><div class="bars">' + r.top.map(t => {
        const w = Math.max(8, Math.round(100 * t.n / r.top[0].n));
        return '<div class="bar"><span>' + esc(E.intentAr[t.k] || t.k) + '</span><i style="width:' + w + '%"></i><b>' + t.n + "</b></div>";
      }).join("") + "</div>";
    }
    if (r.handoffs.length) html += '<h3 class="sect">اللي اتحوّل لموظف</h3><ul class="hand">' + r.handoffs.slice(0, 6).map(h => "<li>" + esc(h.text || h.why) + "</li>").join("") + "</ul>";
    html += '<div class="resetrow"><button type="button" class="ghost" id="reset">إعادة الديمو من الأول</button><span>بيمسح كل حاجة ويبدأ من جديد.</span></div>';
    html += "</div>";
    const el = $("#v-report");
    el.innerHTML = html;
    el.querySelectorAll("[data-day]").forEach(b => b.onclick = () => { reportDay = b.dataset.day === "yest" ? E.dayStart(S.now) - E.DAY : E.dayStart(S.now); render(); });
  }

  // ---------- sheet ----------
  const shortWhen = t => { const d = new Date(t + E.TZ); return d.getUTCDate() + " " + E.MON[d.getUTCMonth()] + " · " + E.fmtTime(t); };
  const whenCell = t => { const d = new Date(t + E.TZ); return d.getUTCDate() + " " + E.MON[d.getUTCMonth()] + "<br>" + esc(E.fmtTime(t)); };
  function renderSheet() {
    const rows = S.sheet.slice().sort((a, b) => b.t - a.t);
    let html = '<div class="sheetwrap">';
    html += '<div class="sheethd"><span class="dot g"></span>Google Sheets — <b>عيادة أوركيد · المرضى</b></div>';
    html += '<p class="hint">الشيت زي Google Sheets بالظبط: كل صف مريض، والبوت بيقرأ منه ويكتب فيه.</p>';
    html += '<div class="sheetscroll"><table class="sheet"><thead><tr>' +
      ["الاسم", "الموبايل", "الفرع", "الخدمة", "الميعاد", "الحجز #", "المصدر", "الحالة"].map(h => "<th>" + h + "</th>").join("") + "</tr></thead><tbody>";
    rows.forEach(r => {
      const flash = r.flash && Date.now() - r.flash.real < 4000 ? " flash" : "";
      html += '<tr class="' + (r.flash ? "row-" + r.flash.kind : "") + flash + '">' +
        "<td>" + esc(r.name) + "</td><td>" + esc(r.phone) + "</td><td>" + esc(E.BR(r.branch).shortAr) + "</td>" +
        "<td>" + esc(E.svc(r.service, "ar").replace(/ \(.*\)/, "")) + "</td>" +
        '<td class="when">' + whenCell(r.t) + "</td><td>" + esc(r.ref.replace("ORC-", "")) + "</td>" +
        '<td class="src">' + esc(E.srcLabel(r.source || "whatsapp", "ar")) + '</td>' +
        '<td><span class="pill ' + r.status + '">' + esc(E.statusAr(r.status)) + "</span></td></tr>";
    });
    html += "</tbody></table></div>";
    html += '<p class="hint"><b class="mark">الصف الأصفر</b> = صف البوت لسه كاتبه. ده الشيت اللي البوت بيقرأ منه بيانات المريض وبيكتب فيه كل حجز وغياب ومكالمة، وبنفس الشكل في Google Sheets أو Excel.</p></div>';
    $("#v-sheet").innerHTML = html;
  }

  // ---------- shell ----------
  function render() {
    document.querySelectorAll(".view").forEach(v => v.classList.toggle("on", v.id === "v-" + view));
    document.querySelectorAll(".tabs button").forEach(b => b.classList.toggle("on", b.dataset.v === view));
    if (view === "chat") renderChat();
    if (view === "slots") renderSlots();
    if (view === "report") renderReport();
    if (view === "sheet") renderSheet();
    document.querySelector(".phone").classList.toggle("wide", view === "sheet");
  }
  document.querySelectorAll(".tabs button").forEach(b => b.onclick = () => { view = b.dataset.v; render(); });
  $("#composer").addEventListener("submit", e => { e.preventDefault(); const v = $("#txt").value; $("#txt").value = ""; send(v); });
  document.addEventListener("click", e => {
    if (!e.target || e.target.id !== "reset") return;
    S = E.newState(Date.now()); reportDay = E.dayStart(S.now); slotsBranch = C.branches[0].id; slotsDay = 0; view = "chat"; render();
  });
  window.__demo = { get state() { return S; }, send, render, setView: v => { view = v; render(); }, advance: m => { E.advance(S, m); reportDay = E.dayStart(S.now); render(); } };
  render();
})();
