/* Heirloom — one event's own page.
     e/<name>/        made automatically for each public event. The details are already in the page (window.EVENT),
                      so it shows right away and texted links show that event's photo and title.
     event.html?id=…  the same page for any event, loading it from the backend. Older ?event= and ?rsvp= links,
                      and QR codes already printed, come here.
   Either way it then asks the backend for what's current: spots left, changes, cancellations. */
(function () {
  const C = window.HEIRLOOM, H = window.HL, box = document.getElementById("ev"), P = new URLSearchParams(location.search);
  const $ = s => box.querySelector(s);
  const ALL = "https://www.heirloomeastbay.com/upcoming-events"; // where "All events" goes
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const safe = u => /^https?:\/\//i.test(u || "") ? u : "";
  const key = (window.EVENT && window.EVENT.key) || P.get("id") || "";
  let E = window.EVENT || null, done = "", err = "", pick = "";
  const session = (() => { try { return JSON.parse(localStorage.getItem("heirloom-session") || "null"); } catch (e) { return null; } })();

  const D = x => new Date(x), endOf = d => D(d.end || d.start);
  const dates = () => (E.dates || []).filter(d => +endOf(d) >= Date.now());
  const shell = main => `<header class="ev-top"><div class="wrap"><a class="brand" href="index.html" aria-label="Heirloom events"><img class="badge" src="images/logo-badge.png" alt=""><span>Heirloom</span></a><a class="all" href="${ALL}">All events →</a></div></header>
    <main class="wrap ev-main">${main}</main>
    <footer class="ev-foot"><div class="wrap"><p><b>Heirloom</b> · ${esc(C.ADDRESS)} · <a href="mailto:${esc(C.EMAIL)}">${esc(C.EMAIL)}</a> · <a href="${esc(C.MAIN_SITE)}">heirloomeastbay.com</a></p></div></footer>`;
  const long = (d, o) => H.fmt(d, o || { weekday: "long", month: "long", day: "numeric" });
  // All-day events end at midnight after their last day
  const lastDay = d => new Date(+endOf(d) - 1);
  const several = d => d.allDay && H.dayKey(D(d.start)) !== H.dayKey(lastDay(d));
  const dayText = d => several(d) ? `${long(D(d.start), { month: "long", day: "numeric" })} – ${long(lastDay(d), { month: "long", day: "numeric", year: "numeric" })}` : long(D(d.start), { weekday: "long", month: "long", day: "numeric", year: "numeric" });
  const timeText = d => H.fmtTimeRange(D(d.start), d.end ? D(d.end) : null, d.allDay);
  const calEv = d => ({ title: E.title, start: D(d.start), end: d.end ? D(d.end) : null, allDay: d.allDay, description: E.description, link: pageUrl(), address: d.address || E.address, location: d.location || E.location });
  const pageUrl = () => H.eventUrl({ page: E.page, ref: key });
  const needsLogin = () => !!(E.volunteer && (E.volunteer.bg || E.volunteer.training));

  function message(h, p, btns) { document.title = h + " · Heirloom"; box.innerHTML = shell(`<div class="empty" style="margin:60px auto;max-width:560px;text-align:center"><h1 style="font-size:34px;margin-bottom:10px">${h}</h1><p>${p}</p><p style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap">${btns || ""}<a class="btn btn-forest" href="${ALL}">See all events</a></p></div>`); }

  function draw() {
    const up = dates(), d = up.find(x => x.occurrence === pick) || up[0] || (E.dates || []).slice(-1)[0];
    if (!d) return message("We couldn't find that event", "It may have been moved or taken off the calendar.");
    const past = !up.length, off = E.gone === "cancelled", open = E.rsvp && !past && !off, link = safe(E.link), img = d.image || E.image;
    const ours = (E.source || "heirloom") === "heirloom" || E.source === "community", cost = ours ? E.cost : H.publicCost(E.cost);
    const loc = d.location || E.location || "Heirloom", adr = d.address || E.address || C.ADDRESS;
    const chips = [E.residents ? "Residents only" : "", E.source === "community" ? "Hosted by " + (E.hostName || "a community member") : E.partner ? "With " + E.partner : "", E.volunteer ? "Volunteer · " + E.volunteer.area : "", E.volunteer && E.volunteer.bg ? "Background check needed" : "", E.volunteer && E.volunteer.training ? E.volunteer.training + " training needed" : ""].filter(Boolean);
    const spots = d.spotsLeft == null ? "" : d.spotsLeft > 0 ? `${d.spotsLeft} spot${d.spotsLeft === 1 ? "" : "s"} left` : "Full · waitlist open";
    document.title = E.title + " · Heirloom";
    const act = document.activeElement && document.activeElement.id;
    box.innerHTML = shell(`${off ? `<p class="ev-bar off" role="status">This event was cancelled.</p>` : past ? `<p class="ev-bar" role="status">This event has already happened.</p>` : ""}
      <div class="ev-grid">
        ${img ? `<div class="ev-photo"><img src="${esc(img)}" alt=""></div>` : ""}
        <div class="ev-head"><p class="kicker">${esc(long(D(d.start), { weekday: "short", month: "short", day: "numeric" }))} · ${esc(timeText(d))}</p><h1>${esc(E.title)}</h1>${chips.length ? `<div class="chips" style="margin-bottom:14px">${chips.map(c => `<span class="chip">${esc(c)}</span>`).join("")}</div>` : ""}</div>
        <aside class="ev-side" aria-label="Date and place"><dl class="ev-facts">
            <div><dt>When</dt><dd>${esc(dayText(d))}<small>${esc(timeText(d))}${E.recurring ? " · " + esc(E.recurring) : ""}</small></dd></div>
            <div><dt>Where</dt><dd>${esc(loc)}<small>${esc(adr === loc ? "" : adr)}</small></dd></div>
            ${cost ? `<div><dt>Cost</dt><dd>${esc(cost)}</dd></div>` : ""}${open && spots ? `<div><dt>Spots</dt><dd>${spots}</dd></div>` : ""}</dl>
          ${open ? needsLogin() ? `<a class="btn btn-primary" href="mine.html">Volunteers: log in to sign up</a>` : `<button type="button" class="btn btn-primary" id="goR">${d.spotsLeft === 0 ? "Join the waitlist" : E.volunteer ? "Sign up to help" : "RSVP"}</button>` : ""}
          ${link && !off ? `<a class="btn ${open ? "btn-outline" : "btn-primary"}" href="${esc(link)}" target="_blank" rel="noopener">${esc(H.buttonLabel(E.linkLabel))} ↗</a>` : ""}
          <a class="btn btn-outline" href="${esc(H.directionsLink({ address: adr, location: loc }))}" target="_blank" rel="noopener">Directions</a>
          ${past || off ? "" : `<details><summary>Add to calendar</summary><div><a href="${esc(H.addToGoogleLink(calEv(d)))}" target="_blank" rel="noopener">Google Calendar</a><button type="button" id="ics">Apple or Outlook</button></div></details>`}
          <div class="pair"><button type="button" class="btn btn-ghost" id="shr">Share</button><button type="button" class="btn btn-ghost" id="qrb">QR code</button></div></aside>
        <div class="ev-body">${d.note && !past ? `<p class="ev-note">${esc(d.note)}</p>` : ""}${E.description ? `<p class="d">${esc(E.description)}</p>` : ""}<div>${H.sanitize(E.details || "")}</div>
          ${up.length > 1 ? `<h3>Coming up</h3><ul class="ev-dates">${up.slice(0, 12).map(x => `<li>${esc(long(D(x.start), { weekday: "short", month: "short", day: "numeric" }))}${x.changed ? " *" : ""}</li>`).join("")}</ul>${up.slice(0, 12).some(x => x.changed) ? `<p class="small">* Something's different that day.</p>` : ""}` : ""}</div>
        ${open && !needsLogin() ? `<section class="ev-rsvp" id="rsvp" aria-labelledby="rH">${done || form(up, d)}</section>` : ""}
      </div>`);
    wire(d, up);
    if (act && $("#" + act)) $("#" + act).focus({ preventScroll: true });
  }
  // Each date can have its own (same-named repeating events share a page)
  const asks = d => d.questions || E.questions || [];
  let shown = [], said = null; // what they've answered so far, kept when the page redraws
  function form(up, d) {
    return `<h2 id="rH">${d.spotsLeft === 0 ? "Join the waitlist" : E.volunteer ? "Sign up to help" : "RSVP"}</h2><p class="small">No account needed. We'll email you a confirmation.</p>
      <form id="rf" novalidate>${up.length > 1 ? `<label>Which date?<select id="rDate">${up.map(x => `<option value="${esc(x.occurrence)}"${x === d ? " selected" : ""}>${esc(long(D(x.start), { weekday: "short", month: "short", day: "numeric" }))}${x.spotsLeft === 0 ? " (waitlist)" : x.spotsLeft != null ? ` (${x.spotsLeft} left)` : ""}</option>`).join("")}</select></label>` : ""}
        <div class="two"><label>Your name<input id="rName" autocomplete="name" maxlength="80"></label><label>Email<input id="rEmail" type="email" inputmode="email" autocomplete="email" maxlength="120"></label></div>
        <label>How many people, including you?<select id="rPeople">${[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(n => `<option>${n}</option>`).join("")}</select></label>
        ${H.qFields ? H.qFields(shown = asks(d), said) : ""}
        <label>Anything we should know? (optional)<textarea id="rNote" rows="2" maxlength="500" placeholder="Allergies, kids coming, questions…"></textarea></label>
        <input class="hp" id="rWeb" tabindex="-1" autocomplete="off" aria-hidden="true"><p class="err" role="alert" id="rErr"${err ? "" : " hidden"}>${esc(err)}</p>
        <button class="btn btn-primary" id="rGo">${d.spotsLeft === 0 ? "Add me to the waitlist" : "Count me in"}</button></form>`;
  }
  const FIELDS = ["rName", "rEmail", "rPeople", "rNote", "rDate"];
  const keepForm = () => { const v = {}; if (H.qRead && $("#rf")) said = H.qRead($("#rf"), shown).answers.map(x => ({ q: x.q, a: x.a.join(" · ") })); FIELDS.forEach(k => { if ($("#" + k)) v[k] = $("#" + k).value; }); return v; };
  // Redraw without losing what someone has typed
  function redraw() { const v = keepForm(); draw(); FIELDS.forEach(k => { const el = $("#" + k); if (el && v[k] != null && (el.tagName !== "SELECT" || [...el.options].some(o => o.value === v[k]))) el.value = v[k]; }); }

  function wire(d, up) {
    if ($("#goR")) $("#goR").onclick = () => { $("#rsvp").scrollIntoView({ behavior: "smooth", block: "start" }); if ($("#rName")) $("#rName").focus({ preventScroll: true }); };
    if ($("#ics")) $("#ics").onclick = () => ics(d);
    $("#qrb").onclick = () => HLQr.open({ url: pageUrl(), title: E.title }).catch(e => alert(e.message));
    $("#shr").onclick = async ev => { const b = ev.currentTarget, url = pageUrl(), text = `${E.title} · ${long(D(d.start), { weekday: "short", month: "short", day: "numeric" })} at Heirloom`;
      if (navigator.share) try { await navigator.share({ title: E.title, text, url }); return; } catch (e) { if (e && e.name === "AbortError") return; }
      try { await navigator.clipboard.writeText(url); b.textContent = "Link copied"; setTimeout(() => { b.textContent = "Share"; }, 2200); } catch (e) { prompt("Copy this link:", url); } };
    const f = $("#rf"); if (!f) return;
    if ($("#rDate")) $("#rDate").onchange = e => { pick = e.target.value; redraw(); };
    f.onsubmit = async e => {
      e.preventDefault();
      const when = up.find(x => x.occurrence === ($("#rDate") ? $("#rDate").value : d.occurrence)) || d, name = $("#rName").value.trim(), email = $("#rEmail").value.trim(), people = +$("#rPeople").value;
      const bad = (m, id) => { err = m; $("#rErr").textContent = m; $("#rErr").hidden = false; if (id) $("#" + id).focus(); };
      if (!name) return bad("Please add your name.", "rName");
      if (!/^\S+@\S+\.\S+$/.test(email)) return bad("Please add an email we can send your confirmation to.", "rEmail");
      const q = H.qRead ? H.qRead(f, shown) : null;
      if (q && q.missing) { bad("Please answer “" + q.ask + "”"); return q.missing.focus(); }
      const b = $("#rGo"), was = b.textContent; err = ""; $("#rErr").hidden = true; b.disabled = true; b.innerHTML = `<span class="spinner"></span> Saving…`;
      try {
        const r = await (await fetch(C.API_URL, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify({ action: "rsvp", eventId: when.eventId || E.eventId, date: when.occurrence, name, email, people, note: $("#rNote").value.trim(), answers: q ? q.answers : undefined, website: $("#rWeb").value }) })).json();
        if (!r.ok) throw new Error(r.error || "Something went wrong");
        const wait = r.status === "Waitlist"; when.spotsLeft = r.spotsLeft;
        done = `<div role="status" tabindex="-1" id="rOk"><h2 id="rH">${wait ? "You're on the waitlist" : r.updated ? "RSVP updated" : "You're on the list!"}</h2><p>${wait ? "It's full right now. If a spot opens up, you'll move in automatically and we'll email you." : `See you ${esc(long(D(when.start), { weekday: "long", month: "long", day: "numeric" }))}! We sent a confirmation to ${esc(email)}. It has a link to cancel if plans change.`}</p></div>`;
        pick = when.occurrence; draw(); $("#rOk").focus({ preventScroll: true }); $("#rsvp").scrollIntoView({ block: "center" });
      } catch (x) { b.disabled = false; b.textContent = was; bad((x.message && x.message.length < 140 && !/fetch|json|load/i.test(x.message) ? x.message : "We couldn't save that. Please check your connection") + ". Please try again."); }
    };
  }
  function ics(d) {
    const s = D(d.start), e = d.end ? D(d.end) : new Date(+s + 3600000), z = x => x.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, ""), day = x => H.dayKey(x).replace(/-/g, "");
    const t = v => String(v || "").replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/([,;])/g, "\\$1");
    const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Heirloom//Events//EN", "BEGIN:VEVENT", "UID:" + t(key + "-" + (d.occurrence || day(s))) + "@heirloomeastbay.com", "DTSTAMP:" + z(new Date()),
      d.allDay ? "DTSTART;VALUE=DATE:" + day(s) : "DTSTART:" + z(s), d.allDay ? "DTEND;VALUE=DATE:" + day(e) : "DTEND:" + z(e), "SUMMARY:" + t(E.title), "DESCRIPTION:" + t((E.description ? E.description + "\n\n" : "") + pageUrl()), "LOCATION:" + t([d.location || E.location, d.address || E.address].filter((v, i, a) => v && a.indexOf(v) === i).join(", ")), "URL:" + pageUrl(), "END:VEVENT", "END:VCALENDAR"];
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([lines.join("\r\n")], { type: "text/calendar" })); a.download = "heirloom-event.ics"; document.body.appendChild(a); a.click(); a.remove();
  }

  /* ---------- Loading ---------- */
  const get = q => fetch(C.API_URL + "?" + new URLSearchParams(q), { redirect: "follow" }).then(r => r.json());
  // The backend's older version doesn't know single events yet: pick it out of the whole list
  function fromFeed(list, k) {
    const all = (list || []).filter(e => e.ref === k || String(e.id).split("_")[0] === k); if (!all.length) return null;
    const up = all.filter(e => +endOf(e) >= Date.now()), use = up.length ? up : all.slice(-1), e = use[0];
    return Object.assign({}, e, { key: k, dates: use.map(x => ({ start: x.start, end: x.end, allDay: x.allDay, occurrence: x.occurrence || H.dayKey(D(x.start)), spotsLeft: x.spotsLeft, note: x.note, location: x.location, address: x.address, image: x.image, changed: x.changed, eventId: x.eventId })) });
  }
  async function current() {
    if (!C.API_URL) { const s = H.sampleEvents().map(e => Object.assign({}, e, { start: e.start.toISOString(), end: e.end && e.end.toISOString() })); return fromFeed(s, key) || fromFeed(s, String(s.find(e => e.title === "Painting in the Farmhouse").id)); }
    const r = await get({ action: "event", id: key });
    if (r.ok) return r.event || residentsEvent();
    if (r.error !== "Unknown action") throw new Error(r.error || "Couldn't load it");
    const f = await get({ action: "events" }), e = fromFeed(f.events, key);
    if (e && e.hasDetails) { const x = await get({ action: "details", id: e.ref || e.detailsKey }).catch(() => ({})); e.details = x.html || ""; }
    return e || residentsEvent();
  }
  // Residents' events have ids that start with "r". The backend only sends them to signed-in residents and admins
  async function residentsEvent() {
    if (!/^r.+@/.test(key) || !session || !session.token) return null;
    const r = await (await fetch(C.API_URL, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify({ action: "homeCalendar", token: session.token }) })).json();
    return r.ok ? fromFeed(r.events, key) : null;
  }
  async function start() {
    if (!key) return message("Which event?", "This link is missing its event.");
    if (E) draw(); else box.innerHTML = shell(`<p class="ev-load" role="status">Loading the event…</p>`);
    if (P.has("rsvp") && E && $("#rsvp")) $("#rsvp").scrollIntoView();
    let now;
    try { now = await current(); } catch (e) {
      if (E) return; // the saved details are still useful
      return message("We couldn't load this event", "Please check your connection and try again.", `<a class="btn btn-outline" href="${esc(location.href)}">Try again</a>`);
    }
    if (now && now.gone && !(now.dates || []).length) { E = Object.assign({}, E || {}, now, { dates: (E && E.dates) || [] }); if (!E.dates.length) return message(esc(now.title || "This event") + " was cancelled", "Sorry about that! Here's what else is coming up."); return draw(); }
    if (!now) {
      if (E && !dates().length) return; // it's simply over
      if (/^r.+@/.test(key) && !(session && session.token)) return message("Please log in to see this", "This one is for residents. Log in, then open the link again.", `<a class="btn btn-primary" href="mine.html">Log in</a>`);
      return message("This event isn't on the calendar", "It may have been moved, cancelled or taken down.");
    }
    const first = !E; E = Object.assign({}, now, { page: now.page || (E && E.page) });
    if (first) draw(); else redraw();
    if (first && P.has("rsvp") && $("#rsvp")) $("#rsvp").scrollIntoView();
  }
  start();
})();
