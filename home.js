/* Heirloom Activities — Home: the first page after logging in, different for each role.
   Admins: alerts first (with a choice of which ones come by email).
   Residents: Submit an event + Book a guest room, a smaller "Reserve a space".
   Everyone: this week's events (residents and admins see the public and residents' calendars
   together, without the copies), then their shifts, shifts to pick up, Supper Church this Sunday
   and Brit's latest note (if it's from the last 3 weeks), where those apply. */
(function () {
  const C = window.HEIRLOOM;
  const $ = (s, el = document) => el.querySelector(s);
  const app = $("#app");
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const DEMO = !C.API_URL;
  const QS = new URLSearchParams(location.search);
  const read = k => { try { return JSON.parse(localStorage.getItem(k) || "null"); } catch (e) { return null; } };
  let session = read("heirloom-session"), D = null, demoD = null;
  const MORE = { list: [], done: false, busy: false, picking: false, through: "" };
  const EVS = {}; // events on Home by id, for the details popup // "Show 8 more" / "Show through…" on This week
  if (DEMO && QS.get("demo")) session = { token: "demo", email: "you@example.com" };
  $("#footLine").textContent = `${C.ADDRESS} · ${C.EMAIL}`;
  const p2 = n => String(n).padStart(2, "0");
  const parse = s => { const [y, m, d] = s.split("-").map(Number); return new Date(Date.UTC(y, m - 1, d)); };
  const fmt = (s, o) => parse(s).toLocaleDateString("en-US", Object.assign({ timeZone: "UTC" }, o));
  const localYmd = d => d.getFullYear() + "-" + p2(d.getMonth() + 1) + "-" + p2(d.getDate());
  const t12 = d => { const h = d.getHours(), m = d.getMinutes(); return ((h % 12) || 12) + (m ? ":" + p2(m) : "") + (h < 12 ? "am" : "pm"); };
  $("#hDate").textContent = new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });

  if (!session || !session.token) { location.replace("mine.html?next=home"); return; }

  async function call(body) {
    if (DEMO) return demo(body);
    const res = await fetch(C.API_URL, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(Object.assign({ token: session.token }, body)) });
    const r = await res.json();
    if (!r.ok) { const e = new Error(r.error || "Something went wrong"); e.signedOut = r.signedOut; throw e; }
    return r;
  }
  // Show the last Home right away, then refresh it
  const CACHE = "heirloom-home-v1";
  const cached = () => { const c = read(CACHE); return c && c.token === session.token ? c.D : null; };
  const keep = d => { try { localStorage.setItem(CACHE, JSON.stringify({ token: session.token, D: d })); } catch (e) { /* fine */ } };
  function flash(text, bad) {
    const el = document.createElement("p"); el.className = "msg " + (bad ? "err" : "ok"); el.textContent = text; el.setAttribute("role", "status");
    app.prepend(el); setTimeout(() => el.remove(), 6000);
  }

  // Home comes in four parts, asked for all at once, each drawn as soon as it arrives:
  // core (name, roles, alerts, your events), this week, shifts, church. The last full Home shows first.
  const PARTS = ["core", "week", "shifts", "church"], state = {};
  const c0 = DEMO ? null : cached();
  const knownRoles = read("heirloom-roles") || {};
  D = c0 || { roles: knownRoles.email === session.email ? knownRoles : {}, first: ((read("heirloom-me") || {}).first || "") };
  PARTS.forEach(p => state[p] = c0 ? "old" : "loading");
  try { draw(); } catch (e) { console.error(e); }
  PARTS.forEach(load);
  async function load(part) {
    state[part] = state[part] === "old" ? "old" : "loading";
    const slow = setTimeout(() => { if (state[part] === "loading") { state[part] = "slow"; safeDraw(); } }, 20000);
    try {
      const r = await call({ action: "homeGet", part });
      clearTimeout(slow);
      ["first", "roles", "email", "today"].forEach(k => { if (r[k] !== undefined) D[k] = r[k]; });
      ({ core: ["alerts", "alertsHidden", "mine", "alertKinds", "alertEmails"], week: ["week"], shifts: ["shifts"], church: ["church", "pastor"] })[part].forEach(k => { D[k] = r[k] === undefined ? null : r[k]; });
      state[part] = (r.failed || []).length ? "failed" : "done";
      if (PARTS.every(p => state[p] === "done")) keep(D);
    } catch (err) {
      clearTimeout(slow);
      if (err.signedOut) { try { localStorage.removeItem("heirloom-session"); } catch (e) { /* fine */ } location.replace("mine.html?next=home"); return; }
      state[part] = state[part] === "old" ? "old" : "failed";
    }
    safeDraw();
  }
  function safeDraw() { try { draw(); } catch (e) { console.error(e); } }
  // A card for a part that's still coming (or didn't come)
  function waiting(part, title) {
    const st = state[part];
    if (st === "failed") return `<section class="hcard"><header><h2>${esc(title)}</h2></header><p class="empty-s">This part didn't load. <button type="button" class="dd-link" data-retry="${part}">Try again</button></p></section>`;
    return `<section class="hcard"><header><h2>${esc(title)}</h2></header><p class="empty-s"><span class="spinner"></span> ${st === "slow" ? "Still loading. This one's slow today…" : "Loading…"}</p></section>`;
  }
  function ready(p) { return state[p] === "done" || state[p] === "old"; }
  // One broken card can't take the page down with it
  function sec(fn, title) { try { return fn(); } catch (e) { console.error(title, e); return `<section class="hcard"><header><h2>${esc(title)}</h2></header><p class="empty-s">This part didn't load. <button type="button" class="dd-link" onclick="location.reload()">Reload</button></p></section>`; } }

  function draw() {
    const R = D.roles || {};
    if (window.HLNav) HLNav.setRoles({ email: D.email, admin: !!R.admin, resident: !!R.resident, volunteer: !!R.volunteer || !!R.resident, church: !!R.church, sabbath: R.sabbath || "", residency: R.residency || "" });
    $("#hHi").textContent = D.first ? `Hi, ${D.first}!` : "Hi there!";
    const cf = $("#hChurch"); if (cf) cf.hidden = !(R.church || R.resident || R.admin);
    const insider = R.resident || R.admin;
    const parts = [], volish = R.volunteer || R.resident || R.admin;
    // Pastor: "This week at church" comes first
    if (R.pastor) parts.push(ready("church") ? sec(() => D.pastor ? pastorCard() : "", "This week at church") : waiting("church", "This week at church"));
    if (R.admin || R.approver) parts.push(ready("core") ? sec(() => D.alerts ? alertsCard() : "", "Alerts") : waiting("core", "Alerts"));
    parts.push(quick(insider, R));
    const week = ready("week") ? sec(() => weekCard(insider), "This week") : waiting("week", "This week");
    const shifts = ready("shifts") ? (D.shifts ? [sec(yourChores, "Your chores"), sec(myShifts, "Your shifts"), sec(pickups, "Shifts to pick up")] : []) : volish ? [waiting("shifts", insider ? "Your shifts" : "Volunteer opportunities")] : [];
    // Residents: the week first. Volunteers (community members): volunteer opportunities right after Submit an event.
    if (insider) { parts.push(week); parts.push(...shifts); }
    else { parts.push(...shifts.slice().reverse()); parts.push(week); }
    if (ready("church")) { if (D.church) { parts.push(sec(supper, "Supper Church")); if ((D.church.audio || []).length) parts.push(sec(listenCard, "Listen this week")); if (D.church.note) parts.push(sec(noteCard, "From Brit")); } }
    else if (R.church || R.resident || R.admin) parts.push(waiting("church", "Supper Church"));
    if (ready("core")) parts.push(sec(() => extras(R), "Yours"));
    app.innerHTML = parts.filter(Boolean).join("");
    wire();
  }

  /* ---------- Admin alerts ---------- */
  function alertsCard() {
    const list = D.alerts || [];
    return `<section class="hcard alerts" aria-labelledby="hA"><header><h2 id="hA">Alerts${list.length ? ` · ${list.length}` : ""}</h2>${D.alertKinds ? `<a href="#" id="aPrefs">Email me about…</a>` : ""}</header>
      ${list.length ? `<ul class="al">${list.slice(0, 12).map((a, i) => `<li>
          <${a.link ? `a class="go" href="${esc(a.link)}"` : "div"}><span class="t">${esc(a.type)}</span><b>${esc(a.title)}</b>${a.sub ? `<span class="s">${esc(a.sub)}</span>` : ""}</${a.link ? "a" : "div"}>
          <span class="al-acts">${a.id ? `<button type="button" class="done" data-done="${esc(a.id)}">Done</button>` : a.link ? `<a class="more" href="${esc(a.link)}">${a.kind === "events" ? "Review" : "Open"}</a>` : ""}${a.key ? `<button type="button" class="hide" data-hide="${esc(a.key)}" aria-label="Hide this alert" title="Hide from my Home">×</button>` : ""}</span></li>`).join("")}</ul>
          ${list.length > 12 ? `<p class="empty-s">And ${list.length - 12} more.</p>` : ""}`
        : `<p class="empty-s">All caught up. Nothing waiting for you.</p>`}
      ${D.alertsHidden ? `<p class="al-hid"><button type="button" class="linkish" id="aUnhide">Show ${D.alertsHidden} hidden</button></p>` : ""}
    </section>`;
  }
  function prefsDialog() {
    let dlg = $("#prefDlg");
    if (!dlg) { dlg = document.createElement("dialog"); dlg.id = "prefDlg"; dlg.className = "dates-dlg"; document.body.appendChild(dlg); dlg.addEventListener("click", e => { if (e.target === dlg) dlg.close(); }); }
    const on = new Set(D.alertEmails || []);
    dlg.innerHTML = `<div class="dd-in"><h2>Email me about…</h2><p class="st-hint" style="margin:-4px 0 8px">Everything shows in Alerts here either way. Tick what you'd also like by email.</p>
      <form class="prefs" id="prefF">${D.alertKinds.map(([k, l]) => `<label><input type="checkbox" value="${esc(k)}"${on.has(k) ? " checked" : ""}><span>${esc(l)}</span></label>`).join("")}</form>
      <div class="dd-btns"><button class="btn btn-outline btn-sm" data-close>Cancel</button><button class="btn btn-forest btn-sm" id="prefGo">Save</button></div></div>`;
    dlg.querySelector("[data-close]").onclick = () => dlg.close();
    dlg.querySelector("#prefGo").onclick = async ev => {
      const b = ev.currentTarget; b.disabled = true; b.innerHTML = `<span class="spinner"></span> Saving…`;
      try { const r = await call({ action: "homeAlertPrefs", kinds: [...dlg.querySelectorAll("input:checked")].map(c => c.value) }); D.alertEmails = r.alertEmails; keep(D); dlg.close(); flash("Saved your alert emails."); }
      catch (err) { b.disabled = false; b.textContent = "Save"; flash(err.message, true); }
    };
    dlg.showModal();
  }

  /* ---------- Quick actions ---------- */
  function quick(insider, R) {
    if (insider) return `<section class="quick" aria-label="Quick actions"><div class="row">
        <a class="qbtn a" href="submit.html"><span aria-hidden="true">＋</span> Submit an event</a><a class="qbtn b" href="stays.html"><span aria-hidden="true">🛏️</span> Book a guest room</a></div>
        <a class="qsmall" href="admin.html?tab=venues">Reserve a space</a></section>`;
    return `<section class="quick" aria-label="Quick actions"><div class="row one"><a class="qbtn a" href="submit.html"><span aria-hidden="true">＋</span> Submit an event</a></div></section>`;
  }

  /* ---------- This week ---------- */
  function weekCard(insider) {
    const extra = (MORE.list || []), evs = (D.week || []).concat(extra.filter(x => !(D.week || []).some(w => w.id === x.id))), today = localYmd(new Date()), tmr = localYmd(new Date(Date.now() + 86400000));
    const byDay = {};
    evs.forEach(e => { const s = new Date(e.start), day = e.allDay ? e.start.slice(0, 10) : localYmd(s); const k = day < today ? today : day; (byDay[k] = byDay[k] || []).push(e); });
    const days = Object.keys(byDay).sort();
    const label = d => d === today ? "Today" : d === tmr ? "Tomorrow" : fmt(d, { weekday: "long", month: "short", day: "numeric" });
    const row = e => {
      const time = e.allDay ? "All day" : t12(new Date(e.start));
      const inner = `<span class="tm">${esc(time)}</span><span class="ev-t"><b>${esc(e.title)}</b>${e.waiting ? `<span class="tag">Not on the website yet</span>` : e.residents ? `<span class="tag">Residents</span>` : ""}${e.location ? `<span class="loc">${esc(e.location)}</span>` : ""}</span>${e.photo ? `<img class="thumb" src="${esc(e.photo)}" alt="" loading="lazy" onerror="this.remove()">` : ""}`;
      EVS[e.id] = e;
      return `<li><a href="calendar.html?event=${encodeURIComponent(e.ref || String(e.id).split("_")[0])}" data-ev="${esc(e.id)}">${inner}</a></li>`;
    };
    return `<section class="hcard" aria-labelledby="hW"><header><h2 id="hW">${extra.length ? "Coming up" : "This week"}</h2>${insider ? `<button type="button" class="hqa" data-qa="${today}">+ Quick add</button>` : ""}<a href="calendar.html">Full calendar</a></header>
      ${days.length ? `<div class="days">${days.map(d => `<div class="day${d === today ? " today" : ""}"><div class="dh"><h3>${esc(label(d))}</h3>${insider ? `<button type="button" class="hplus" data-qa="${d}" aria-label="Add something on ${esc(label(d))}">+</button>` : ""}</div><ul class="evs">${byDay[d].map(row).join("")}</ul></div>`).join("")}</div>`
        : `<p class="empty-s">Nothing on the calendar this week yet.</p>`}
      ${MORE.through ? `<p class="empty-s" style="font-size:13.5px">Showing everything through ${esc(fmt(MORE.through, { weekday: "short", month: "short", day: "numeric" }))}.</p>` : ""}
      ${MORE.done ? `<p class="empty-s" style="font-size:13.5px">That's everything for the next two months. <a href="calendar.html">See the full calendar</a></p>`
        : `<div class="hmore">${MORE.busy ? `<span class="btn btn-outline btn-sm" aria-live="polite"><span class="spinner"></span> Loading…</span>`
          : `<button type="button" class="btn btn-outline btn-sm" id="hMore">Show 8 more</button>
             ${MORE.picking ? `<span class="thru"><label for="hThru">Show through</label><input type="date" id="hThru" min="${today}" max="${localYmd(new Date(Date.now() + 183 * 86400000))}" value="${MORE.through || localYmd(new Date(Date.now() + 30 * 86400000))}"><button type="button" class="btn btn-forest btn-sm" id="hThruGo">Show</button></span>`
               : `<button type="button" class="btn btn-outline btn-sm" id="hThruOpen">Show through…</button>`}`}</div>`}
      ${insider ? `<p class="empty-s" style="font-size:13px">Public and residents' calendars together. <span class="tag" style="margin:0">Residents</span> = residents' calendar only.</p>` : ""}
    </section>`;
  }

  /* ---------- Shifts ---------- */
  function when(s) { return (s.date ? fmt(s.date, { weekday: "short", month: "short", day: "numeric" }) + " · " : "") + s.time; }
  /* ---------- Event details popup ---------- */
  function openEv(e) {
    const H = window.HL, st = new Date(e.start), en = e.end ? new Date(e.end) : null;
    let dlg = $("#evDlg");
    if (!dlg) { dlg = document.createElement("dialog"); dlg.id = "evDlg"; dlg.className = "ev-dlg"; document.body.appendChild(dlg);
      dlg.addEventListener("click", x => { if (x.target === dlg) dlg.close(); }); }
    const ours = !e.residents && ((e.source || "heirloom") === "heirloom" || e.source === "community");
    const img = e.photo || e.image || (H && H.matchImage ? H.matchImage(e.title + " " + (e.description || ""), null, null, e.title) : "");
    const when = (H ? H.fmt(st, { weekday: "long", month: "long", day: "numeric" }) : st.toDateString()) + " · " + (H ? H.fmtTimeRange(st, en, e.allDay) : "");
    const link = /^https?:\/\//i.test(e.link || "") ? e.link : "";
    const calLink = "calendar.html?event=" + encodeURIComponent(e.ref || String(e.id).split("_")[0]);
    const g = H ? { title: e.title, start: st, end: en, allDay: e.allDay, location: e.location, address: e.address, description: e.description } : null;
    dlg.innerHTML = `${img ? `<div class="ev-img"><img src="${esc(img)}" alt=""></div>` : ""}<button type="button" class="ev-x" aria-label="Close">×</button>
      <div class="ev-b"><h2>${esc(e.title)}</h2>
        <p class="ev-when">${esc(when)}</p>
        ${e.location ? `<p class="ev-loc">📍 ${esc(e.location)}</p>` : ""}
        <div class="ev-chips">${e.waiting ? `<span class="tag">Waiting for a yes: not on the website yet</span>` : e.residents ? `<span class="tag res">Residents only</span>` : ""}${e.hostName ? `<span class="tag">Hosted by ${esc(e.hostName)}</span>` : ""}${e.recurring ? `<span class="tag">${esc(e.recurring)}</span>` : ""}
          ${H && H.publicCost(e.cost) ? `<span class="tag">${esc(H.publicCost(e.cost))}</span>` : ""}</div>
        ${ours && e.cost && H && !H.publicCost(e.cost) ? `<p class="ev-cost"><b>Cost:</b> ${esc(e.cost)}</p>` : ""}
        ${e.description ? `<p class="ev-desc">${esc(e.description)}</p>` : ""}
        <div class="ev-more" id="evMore"></div>
        <div class="ev-btns">
          ${e.rsvp ? `<a class="btn btn-primary btn-sm" href="${esc(calLink)}">RSVP</a>` : ""}
          ${link ? `<a class="btn ${e.rsvp ? "btn-outline" : "btn-primary"} btn-sm" href="${esc(link)}" target="_blank" rel="noopener">${esc(H ? H.buttonLabel(e.linkLabel) : "More info")} ↗</a>` : ""}
          ${g && H.addToGoogleLink ? `<a class="btn btn-outline btn-sm" href="${esc(H.addToGoogleLink(g))}" target="_blank" rel="noopener">＋ Add to calendar</a>` : ""}
          ${g && H.directionsLink ? `<a class="btn btn-ghost btn-sm" href="${esc(H.directionsLink(g))}" target="_blank" rel="noopener">Directions</a>` : ""}
          ${e.residents ? "" : `<a class="btn btn-ghost btn-sm" href="${esc(calLink)}">Open on the calendar</a>`}
        </div></div>`;
    dlg.querySelector(".ev-x").onclick = () => dlg.close();
    if (e.hasDetails && C.API_URL && (e.ref || e.detailsKey)) {
      fetch(C.API_URL + "?action=details&id=" + encodeURIComponent(e.ref || e.detailsKey)).then(r => r.json()).then(d => { const m = $("#evMore"); if (m && d && d.html) m.innerHTML = d.html; }).catch(() => {});
    }
    dlg.showModal(); dlg.scrollTop = 0;
  }

  /* ---------- Pastor: this week's church checklist ---------- */
  function pastorCard() {
    const P = D.pastor, done = P.items.filter(i => i.done).length, E = P.email || {};
    const t = s => { if (!s) return ""; const d = new Date(s.replace(" ", "T")); return isNaN(d) ? s : fmt(d, { weekday: "short", month: "short", day: "numeric" }) + ", " + d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }).replace(":00", "").replace(" ", "").toLowerCase(); };
    const email = E.status === "Sent" ? `✅ Sent` : E.status === "Skipped" ? "Skipped this week" : E.status === "Hold" ? "On hold"
      : E.status === "Later" ? `Scheduled for ${esc(t(E.sendAt))}` : E.auto ? `Goes out ${esc(t(E.sendAt))}` : "Not sent yet";
    const S = P.supper;
    const supperLine = !S ? "" : S.style === "No Supper Church" ? `No Supper Church ${esc(fmt(S.day, { weekday: "long" }) === "Sunday" ? "this Sunday" : "")}`
      : S.style === "Potluck" ? `Potluck${S.title ? ": " + esc(S.title) : ""}`
      : S.main ? `Main: ${esc(S.main)}${S.sides ? ` · ${S.sides} side${S.sides === 1 ? "" : "s"}/dessert${S.sides === 1 ? "" : "s"}` : ""}` : `<b class="need">Main still needed</b>${S.sides ? ` · ${S.sides} side${S.sides === 1 ? "" : "s"} so far` : ""}`;
    if (P.done && E.status === "Sent") return `<section class="hcard pastor done" aria-labelledby="hP"><header><h2 id="hP">This week at church</h2><a href="admin.html?tab=church">Admin → Church</a></header>
      <p class="pdone">All set for this week 🎉 <span>${esc(P.weekText)}${supperLine ? " · " + supperLine : ""}</span></p></section>`;
    return `<section class="hcard pastor" aria-labelledby="hP"><header><h2 id="hP">This week at church</h2><a href="admin.html?tab=church">Admin → Church</a></header>
      <p class="psub">${esc(P.weekText)} · ${done} of ${P.items.length} ready</p>
      <ul class="plist">${P.items.map(i => `<li class="${i.done ? "ok" : ""}"><span class="pk" aria-hidden="true">${i.done ? "✓" : ""}</span>
        <span class="pt"><b>${esc(i.label)}</b>${i.detail ? `<small>${esc(i.detail)}</small>` : ""}</span>
        ${i.done ? `<a class="pl" href="${esc(i.href)}">Add another</a>` : `<a class="btn btn-outline btn-sm" href="${esc(i.href)}">${esc(i.cta)}</a>`}</li>`).join("")}
        ${S ? `<li class="info"><span class="pk" aria-hidden="true">🍲</span><span class="pt"><b>Supper Church · ${esc(fmt(S.day, { month: "short", day: "numeric" }))}</b><small>${supperLine}</small></span><a class="pl" href="church.html#sun-${esc(S.day)}">See it</a></li>` : ""}
        <li class="info"><span class="pk" aria-hidden="true">✉️</span><span class="pt"><b>Monday email</b><small>${email}${E.status !== "Sent" && E.count ? ` · ${E.count} people` : ""}</small></span>
          <a class="${E.status === "Sent" ? "pl" : "btn btn-forest btn-sm"}" href="${esc(E.href)}">${E.status === "Sent" ? "See it" : "Preview & send"}</a></li></ul></section>`;
  }
  // Every chore you're on, by day (not dates), and this month's house chores to check off
  function yourChores() {
    const reg = D.shifts.regular || [], mo = D.shifts.monthly, mi = mo && mo.items ? mo.items : [];
    if (!reg.length && !mi.length) return "";
    return `<section class="hcard" aria-labelledby="hC"><header><h2 id="hC">Your chores</h2><a href="portal.html?tab=chores">Chore chart</a></header>
      ${reg.length ? `<ul class="shifts chores">${reg.map(c => `<li><b>${esc(c.dayText)}</b><span class="cw">${esc(c.chore)}</span><span class="n">${esc(c.time)}</span></li>`).join("")}</ul>` : ""}
      ${mi.length ? `<div class="hmonth"><p class="mh"><b>Monthly · ${esc(mo.label.split(" ")[0])}</b><a href="portal.html?tab=chores">${mo.done} of ${mo.total} done in the house</a></p>
      <ul class="shifts">${mi.map(i => `<li class="mc${i.done ? " done" : ""}"><button type="button" class="mcheck" data-mdone="${esc(i.id)}" aria-pressed="${!!i.done}" aria-label="${i.done ? "Uncheck" : "Check off"} ${esc(i.chore)}">${i.done ? "✓" : ""}</button>
        <span><b>${esc(i.chore)}</b><span class="md">${i.done ? "Done " + esc(fmt(i.done, { month: "short", day: "numeric" })) + ". Thank you!" : esc(i.details || "Any day this month")}</span></span></li>`).join("")}</ul></div>` : ""}
    </section>`;
  }
  function myShifts() {
    const m = D.shifts.mine || [];
    const hasChores = (D.shifts.regular || []).length || (D.shifts.monthly && (D.shifts.monthly.items || []).length);
    if (!m.length && hasChores) return "";
    return `<section class="hcard" aria-labelledby="hS"><header><h2 id="hS">Your shifts</h2><a href="portal.html">Volunteer portal</a></header>
      ${m.length ? `<ul class="shifts">${m.map(s => `<li><b>${esc(s.title)}</b><span>${esc(when(s))}</span><span class="n">${s.kind === "cover" ? "Covering" : "Signed up"}</span></li>`).join("")}</ul>`
        : `<p class="empty-s">No shifts coming up. Pick one up below!</p>`}</section>`;
  }
  function pickups() {
    const p = D.shifts.pick || [];
    return `<section class="hcard" aria-labelledby="hP"><header><h2 id="hP">${D.roles.resident || D.roles.admin ? "Shifts to pick up" : "Volunteer opportunities"}</h2><a href="portal.html">${D.shifts.pickTotal > p.length ? "See all " + D.shifts.pickTotal : "Volunteer portal"}</a></header>
      ${p.length ? `<ul class="shifts">${p.map(s => { const off = s.missing && s.missing.length; return `<li class="${off ? "off" : ""}"><b>${esc(s.title)}</b><span>${esc(when(s))}</span>
          <span class="n">${off ? "Needs " + esc(s.missing.join(" and ")) : esc(s.note || "")}</span></li>`; }).join("")}</ul><a class="btn btn-forest btn-sm" href="portal.html" style="justify-self:start">Pick up a shift</a>`
        : `<p class="empty-s">Nothing needs covering right now. Thank you!</p>`}</section>`;
  }

  /* ---------- Supper Church and Brit's note ---------- */
  function supper() {
    const s = D.church.sunday; if (!s) return "";
    const kinds = { Side: "Side", Dessert: "Dessert", Other: "Other", Drink: "Drink" };
    return `<section class="hcard" aria-labelledby="hC"><header><h2 id="hC">Supper Church · ${esc(fmt(s.date, { weekday: "long", month: "short", day: "numeric" }))}</h2><a href="church.html">Church family</a></header>
      <div class="sup">${s.style === "No Supper Church" ? `<div class="main"><span>🕯️ <b>${esc(s.title || "No Supper Church this week")}</b>${s.dayNote ? " · " + esc(s.dayNote) : ""}</span></div>`
        : s.style === "Potluck" ? `<div class="main"><span>🥧 <b>${esc(s.title || "Potluck")}</b>: bring a dish to share!</span><a class="btn btn-primary btn-sm" href="church.html#sun-${esc(s.date)}">I'm bringing…</a></div>`
        : s.main ? `<div class="main"><span>Main dish: <b>${esc(s.main.what || "something good")}</b> · ${esc(s.main.mine ? "you" : s.main.name)}</span></div>`
        : `<div class="main need"><b>Main dish still needed!</b><a class="btn btn-primary btn-sm" href="church.html">I'll make it</a></div>`}
        ${s.bringing.length ? `<ul>${s.bringing.map(b => `<li>${esc(kinds[b.kind] || b.kind)}${b.what ? ": " + esc(b.what) : ""} (${esc(b.mine ? "you" : b.name)})</li>`).join("")}</ul>` : s.style === "No Supper Church" ? "" : `<p class="empty-s">${s.style === "Potluck" ? "Nobody's said what they're bringing yet." : "No sides or desserts yet."}</p>`}
        ${s.style === "No Supper Church" ? "" : `<a class="more" href="church.html#sun-${esc(s.date)}">${s.style === "Potluck" ? "Say what you're bringing →" : "Bring a side or dessert →"}</a>`}</div></section>`;
  }
  function listenCard() {
    const ICON = { "Weekly message": "🎙️", "Psalm of the week": "📖", "Proverb of the week": "📜", "Kids Bible story": "🌱" };
    return `<section class="hcard" aria-labelledby="hLs"><header><h2 id="hLs">Listen this week</h2><a href="church.html#listen">All recordings</a></header>
      <ul class="shifts">${D.church.audio.map(a => `<li><b>${ICON[a.kind] || "🎧"} ${esc(a.title)}</b><span>${esc(a.kind)}</span><span class="n">${a.seconds ? Math.max(1, Math.round(a.seconds / 60)) + " min" : ""}</span></li>`).join("")}</ul>
      <a class="btn btn-forest btn-sm" href="church.html#listen" style="justify-self:start">Listen</a></section>`;
  }
  function noteCard() {
    const n = D.church.note;
    return `<section class="hcard" aria-labelledby="hN"><header><h2 id="hN">From Brit</h2><a href="church.html">All notes</a></header>
      <a class="note" href="church.html#note-${esc(n.id)}">${n.image ? `<img src="${esc(n.image)}" alt="" loading="lazy">` : ""}<h3>${esc(n.title || "A note for the church family")}</h3><p>${esc(n.excerpt)}</p>
        <small>${esc(n.by || "Brit")} · ${esc(fmt(n.posted, { month: "short", day: "numeric" }))}</small></a></section>`;
  }

  /* ---------- Their own things: events, applications ---------- */
  function extras(R) {
    const m = D.mine || {}, bits = [];
    if (m.upcoming || m.waiting) bits.push(`<a href="calendar.html?show=mine"><b>${m.upcoming}</b><span>of your events coming up</span></a>`, m.waiting ? `<a href="calendar.html?show=mine"><b>${m.waiting}</b><span>waiting for review</span></a>` : "");
    if (R.sabbath && !/^Not /.test(R.sabbath)) bits.push(`<a href="sabbath.html"><b>🌿</b><span>Sabbath 365: ${esc(R.sabbath)}</span></a>`);
    if (R.residency && !R.resident && !/^Not /.test(R.residency)) bits.push(`<a href="residency.html"><b>🏡</b><span>Living at Heirloom: ${esc(R.residency)}</span></a>`);
    if (!R.resident && !R.volunteer && !R.admin) bits.push(`<a href="profile.html"><b>🙋</b><span>Want to volunteer? Say so on your profile</span></a>`);
    const shown = bits.filter(Boolean);
    return shown.length ? `<section class="hcard" aria-labelledby="hM"><header><h2 id="hM">Yours</h2><a href="calendar.html?show=mine">My events</a></header><div class="mini">${shown.join("")}</div></section>` : "";
  }

  function wire() {
    app.querySelectorAll("[data-done]").forEach(b => b.onclick = async () => {
      b.disabled = true; b.innerHTML = `<span class="spinner"></span>`;
      try { const r = await call({ action: "homeAlertDone", id: b.dataset.done, part: "core" }); D.alerts = r.alerts; draw(); flash("Cleared for everyone."); }
      catch (err) { b.disabled = false; b.textContent = "Done"; flash(err.message, true); }
    });
    // × on an alert: hide it from your own Home (it comes back if something about it changes)
    app.querySelectorAll("[data-hide]").forEach(b => b.onclick = async () => {
      const li = b.closest("li"); li.style.opacity = ".4"; b.disabled = true;
      try { const r = await call({ action: "homeAlertHide", key: b.dataset.hide, part: "core" }); D.alerts = r.alerts || []; D.alertsHidden = r.alertsHidden || 0; keep(D); draw(); flash("Hidden from your Home. It'll come back if anything changes."); }
      catch (err) { li.style.opacity = ""; b.disabled = false; flash(err.message, true); }
    });
    const un = $("#aUnhide");
    if (un) un.onclick = async () => {
      un.disabled = true;
      try { const r = await call({ action: "homeAlertUnhide", part: "core" }); D.alerts = r.alerts || []; D.alertsHidden = 0; keep(D); draw(); }
      catch (err) { un.disabled = false; flash(err.message, true); }
    };
    app.querySelectorAll("[data-mdone]").forEach(b => b.onclick = async () => {
      const it = D.shifts.monthly.items.find(i => i.id === b.dataset.mdone), on = !it.done;
      b.disabled = true; b.innerHTML = `<span class="spinner"></span>`;
      try {
        const r = await call({ action: "volMonthlyDone", id: it.id, done: on }), M = r.monthly;
        D.shifts.monthly = { month: M.month, label: M.label, endsOn: M.endsOn, items: M.items.filter(x => x.mine), total: M.items.length, done: M.items.filter(x => x.done).length };
        keep(D); draw(); flash(on ? it.chore + ": done. Thank you!" : it.chore + " is unchecked.");
      } catch (err) { b.disabled = false; b.textContent = it.done ? "✓" : ""; flash(err.message, true); }
    });
    // Quick add: the calendar's own box, right here (residents and admins). The list is loaded again once it's saved
    app.querySelectorAll("[data-qa]").forEach(b => b.onclick = () => { const r = b.getBoundingClientRect(); HLQuick.open({ date: b.dataset.qa, anchor: { x: r.right, y: r.top + 40 }, onSaved: async msg => {
      flash(msg); await load("week");
      if (!MORE.list.length) return;
      const wk = D.week || [], last = wk.length ? wk.reduce((m, e) => e.start > m ? e.start : m, "") : new Date().toISOString(), end = MORE.through || MORE.list.reduce((m, e) => { const d = e.allDay ? e.start.slice(0, 10) : localYmd(new Date(e.start)); return d > m ? d : m; }, "");
      try { MORE.list = (await call({ action: "homeMore", after: last, until: end })).events || []; draw(); } catch (e) { /* the list they had is fine */ }
    } }); });
    // Tap an event: its details in a popup, right here
    app.querySelectorAll("[data-ev]").forEach(a => a.onclick = ev => { const e = EVS[a.dataset.ev]; if (!e) return; ev.preventDefault(); openEv(e); });
    // "Show 8 more": the next events after the last one shown (kept for this visit only)
    const hm = $("#hMore"); if (hm) hm.onclick = async () => {
      if (MORE.busy) return; MORE.busy = true; draw();
      const all = (D.week || []).concat(MORE.list), last = all.length ? all.reduce((m, e) => e.start > m ? e.start : m, "") : new Date().toISOString();
      try { const r = await call({ action: "homeMore", after: last, n: 8 }); MORE.list = MORE.list.concat(r.events || []); MORE.done = !r.more; }
      catch (err) { flash(err.message, true); }
      MORE.busy = false; draw();
    };
    const ho = $("#hThruOpen"); if (ho) ho.onclick = () => { MORE.picking = true; draw(); const i = $("#hThru"); if (i) { i.focus(); try { i.showPicker && i.showPicker(); } catch (e) { /* not supported: fine */ } } };
    const hg = $("#hThruGo"); if (hg) hg.onclick = async () => {
      const until = $("#hThru").value; if (!until) return flash("Pick a date first.", true);
      MORE.busy = true; MORE.picking = false; draw();
      const all = (D.week || []).concat(MORE.list), last = all.length ? all.reduce((m, e) => e.start > m ? e.start : m, "") : new Date().toISOString();
      try { const r = await call({ action: "homeMore", after: last, until }); MORE.list = MORE.list.concat(r.events || []); MORE.through = r.through || until; MORE.done = false;
        if (r.capped) flash("Home shows up to 6 months ahead. For further out, use the full calendar."); }
      catch (err) { flash(err.message, true); }
      MORE.busy = false; draw();
    };
    const pf = $("#aPrefs"); if (pf) pf.onclick = e => { e.preventDefault(); prefsDialog(); };
    app.querySelectorAll("[data-retry]").forEach(b => b.onclick = () => { state[b.dataset.retry] = "loading"; safeDraw(); load(b.dataset.retry); });
  }

  /* ---------- Preview mode: home.html?demo=admin | resident | volunteer | other ---------- */
  function demo(b) {
    const who = QS.get("demo") || "resident", t = localYmd(new Date());
    const at = (days, h, m) => { const d = new Date(); d.setDate(d.getDate() + days); d.setHours(h, m || 0, 0, 0); return d.toISOString(); };
    const plus = n => localYmd(new Date(Date.now() + n * 86400000));
    if (!demoD) {
      const pastor = who === "pastor", admin = who === "admin" || pastor, resident = admin || who === "resident", volunteer = who === "volunteer";
      demoD = { ok: true, email: "you@example.com", pastor: pastor ? { week: t, weekText: "Week of " + fmt(plus(5), { month: "long", day: "numeric" }),
          items: [{ key: "note", label: "A note for this week", done: true, detail: "Advent begins", href: "church.html?manage=1&do=note", cta: "Write a note" },
            { key: "Weekly message", label: "Weekly message", done: false, detail: "", href: "church.html?manage=1&do=audio&kind=Weekly%20message", cta: "Add a recording" },
            { key: "Psalm of the week", label: "Psalm or Proverb of the week", done: true, detail: "Psalm 23 · Psalm 23:1-6 · pp. 41-43", href: "church.html?manage=1&do=audio", cta: "Add a recording" },
            { key: "Kids Bible story", label: "Kids Bible story", done: false, detail: "", href: "church.html?manage=1&do=audio&kind=Kids%20Bible%20story", cta: "Add a recording" },
            { key: "song", label: "Song of the month (December)", done: false, detail: "", href: "church.html?manage=1&do=song", cta: "Add the song" }],
          supper: { day: plus(5), style: "Usual", title: "", main: "", sides: 2 }, email: { status: "Auto", auto: false, count: 24, href: "church.html?manage=1&do=weekly" }, done: false } : null,
        first: admin ? (pastor ? "Pastor" : "Robin") : resident ? "Robin" : volunteer ? "Ana" : "Erin", today: t,
        roles: { admin, approver: admin, resident, volunteer, pastor, church: resident || volunteer, partner: who === "other" ? "Soundbird" : "", sabbath: who === "other" ? "Interview" : "", residency: "" },
        week: [{ id: "e1_1", title: "Farm Work Day", start: at(0, 9), end: at(0, 12), location: "Garden", photo: "images/chickens.jpg", description: "Help us get the beds ready for winter. Gloves and snacks provided; bring water.", source: "heirloom", rsvp: true, cost: "$5 suggested donation" }, { id: "r1", title: "House meeting", start: at(1, 18, 45), end: at(1, 20), location: "Farmhouse", residents: true }, { id: "wbd", title: "Barn Dance", start: at(1, 19), end: at(1, 21), location: "Barn", residents: true, waiting: true },
          { id: "e2_1", title: "Sound Bath at the Sanctuary", start: at(2, 19), end: at(2, 20, 30), location: "Yurt", source: "soundbird" }, { id: "r2", title: "Room 2: Kim Lee (Robin's sister)", start: plus(3) + "T00:00:00.000Z", end: plus(5) + "T00:00:00.000Z", allDay: true, residents: true },
          { id: "e3_1", title: "Supper Church", start: at(5, 17, 30), end: at(5, 19), location: "Farmhouse" }].filter(e => resident || !e.residents),
        mine: { upcoming: who === "other" ? 3 : 1, waiting: who === "other" ? 1 : 0 } };
      if (admin) { demoD.alerts = [{ key: "demo1", id: "", kind: "events", type: "Event request", title: "Knit & Sip on the Porch", sub: "Sue Miller · Sat, Nov 22", link: "admin.html" },
          { key: "demo2", id: "A1", kind: "trainings", type: "Training request", title: "Ana Diaz · Goat milking", sub: "", link: "admin.html?tab=people" },
          { key: "demo3", id: "A2", kind: "sabbath", type: "Sabbath 365 request", title: "Jo Rivera", sub: "Nov 29 – Dec 6 · 7 nights", link: "stays.html" },
          { key: "demo4", id: "", kind: "volunteers", type: "New volunteers", title: "2 new volunteers to contact", sub: "Kim Lee, Sam Ortiz", link: "admin.html?tab=people" }];
        demoD.alertKinds = [["events", "New event requests (and changes waiting for review)"], ["volunteers", "New volunteers"], ["trainings", "Training requests"], ["stays", "Guest stays booked by residents"], ["sabbath", "Sabbath 365 applications and date requests"], ["residency", "Resident interest forms"], ["chores", "Chore chart changes (slots taken or given up, coverage)"], ["venues", "Venue reservations"], ["held", "Events typed into Google Calendar, waiting for a yes"]];
        demoD.alertEmails = ["events", "volunteers", "trainings", "stays", "sabbath", "residency"]; }
      if (resident || volunteer) demoD.shifts = { mine: [{ date: plus(1), title: "Animal chores (AM)", time: "7–8am", kind: "chore" }, { date: plus(4), title: "Farm Work Day", time: "9am–12pm", kind: "signup" }],
        pick: [{ date: plus(2), title: "Collecting eggs", time: "5–5:30pm", kind: "cover", note: "Mark needs a sub", missing: [] }, { date: plus(6), title: "Goat milking", time: "6–7am", kind: "cover", note: "Needs someone", missing: volunteer ? ["Goat milking training"] : [] },
          { date: "", title: "Garden watering", time: "Thursday 6–7pm", kind: "slot", note: "Needs a new regular", missing: [] }], pickTotal: 5,
        regular: resident ? [{ dayText: "Tuesday", day: "Tuesday", chore: "Kitchen duty", time: "after dinner" }, { dayText: "Thursday", day: "Thursday", chore: "AM animal chores", time: "by 10am" }] : [],
        monthly: resident ? { month: localYmd(new Date()).slice(0, 7), label: new Date().toLocaleDateString("en-US", { month: "long", year: "numeric" }), total: 8, done: 3,
          items: [{ id: "MC-4", chore: "Main Floor Bathroom", details: "Clean + restock", done: "" }] } : null };
      if (resident || volunteer) demoD.church = { sunday: { date: plus((7 - new Date().getDay()) % 7 || 7), style: "Potluck", title: "Thanksgiving potluck", main: null, bringing: [{ kind: "Side", what: "Roasted squash", name: "Martha S.", mine: false }, { kind: "Dessert", what: "", name: "Ana D.", mine: false }] },
        audio: [{ kind: "Weekly message", title: "Waiting well", seconds: 482 }, { kind: "Psalm of the week", title: "Psalm 130", seconds: 214 }], note: { id: "N1", title: "Advent is almost here", by: "Brit", posted: plus(-4), excerpt: "This Sunday we begin Advent together. Bring a candle if you have one, and come ready to sit with the waiting…", image: "images/farmhouse.jpg", themes: ["Advent"] } };
    }
    if (b.action === "volMonthlyDone") { const it = demoD.shifts.monthly.items.find(x => x.id === b.id); it.done = b.done ? localYmd(new Date()) : ""; demoD.shifts.monthly.done += b.done ? 1 : -1;
      return { ok: true, monthly: { month: demoD.shifts.monthly.month, label: demoD.shifts.monthly.label, items: demoD.shifts.monthly.items.map(x => Object.assign({ mine: true }, x)).concat(Array.from({ length: 7 }, (_, k) => ({ id: "x" + k, done: k < demoD.shifts.monthly.done - (it.done ? 1 : 0) ? "y" : "" }))) } }; }
    if (b.action === "homeMore" && b.until) { const out = [], base = new Date(b.after), end = new Date(b.until + "T23:59:00");
      for (let d = new Date(base.getTime() + 86400000), i = 0; d <= end && i < 60; d = new Date(d.getTime() + 2 * 86400000), i++) { const x = new Date(d); x.setHours(10, 0, 0, 0);
        out.push({ id: "t" + i + "_" + b.until, title: ["Garden workday", "Knit night", "Bee walk", "Potluck"][i % 4], start: x.toISOString(), end: new Date(x.getTime() + 7200000).toISOString(), location: "Event Barn", photo: i % 4 === 0 ? "images/chickens.jpg" : "" }); }
      return { ok: true, events: out, more: true, through: b.until }; }
    if (b.action === "homeMore") { const base = new Date(b.after); const n = MORE.list.length;
      return { ok: true, more: n < 8, events: Array.from({ length: 8 }, (_, i) => { const d = new Date(base.getTime() + (i + 1) * 86400000 * 1.5); d.setHours(10, 0, 0, 0);
        return { id: "m" + n + "_" + i, title: ["Chicken Tractor build", "Knit night", "Garden workday", "Sound Bath", "Potluck", "Bee walk", "Kids craft hour", "Prayer walk"][i], start: d.toISOString(), end: new Date(d.getTime() + 7200000).toISOString(), location: "Event Barn", photo: i % 3 === 0 ? "images/chickens.jpg" : "" }; }) }; }
    if (b.action === "homeAlertDone") demoD.alerts = demoD.alerts.filter(a => a.id !== b.id);
    if (b.action === "homeAlertHide") { demoD.hiddenAl = (demoD.hiddenAl || []).concat(demoD.alerts.filter(a => a.key === b.key)); demoD.alerts = demoD.alerts.filter(a => a.key !== b.key); demoD.alertsHidden = demoD.hiddenAl.length; }
    if (b.action === "homeAlertUnhide") { demoD.alerts = demoD.alerts.concat(demoD.hiddenAl || []); demoD.hiddenAl = []; demoD.alertsHidden = 0; }
    if (QS.has("slow") && b.part === QS.get("slow")) return new Promise(() => {});
    if (b.action === "homeAlertPrefs") demoD.alertEmails = b.kinds;
    return new Promise(r => setTimeout(() => r(JSON.parse(JSON.stringify(demoD))), 250));
  }
})();
