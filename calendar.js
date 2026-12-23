/* Heirloom Events — public calendar page
   index.html          → events splash page (hero, schedule, photos, links home)
   index.html?embed=1  → calendar only, for the Squarespace embed */
(function () {
  const C = window.HEIRLOOM, H = window.HL;
  const params = new URLSearchParams(location.search);
  const EMBED = params.has("embed");
  const $ = (s, el = document) => el.querySelector(s);
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const safeUrl = u => /^https?:\/\//i.test(u || "") ? u : "";

  if (EMBED) document.body.classList.add("embed");
  if (EMBED) { const h = $("#events .toolbar h2"); if (h) h.textContent = "Calendar"; }

  /* ---------- Fill in links from config ---------- */
  const LINKS = {
    main: C.MAIN_SITE,
    visit: C.MAIN_SITE + "/visit-the-farm-1",
    supper: C.MAIN_SITE + "/supper-church",
    newsletter: C.MAIN_SITE + "/newsletter",
    stay: C.STAY, donate: C.DONATE, instagram: C.INSTAGRAM,
    directions: "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(C.ADDRESS),
    email: "mailto:" + C.EMAIL
  };
  document.querySelectorAll("[data-link]").forEach(a => {
    a.href = LINKS[a.dataset.link];
    if (a.dataset.link === "email") a.textContent = C.EMAIL;
    else a.target = "_blank", a.rel = "noopener";
  });
  document.querySelectorAll('[data-text="address"]').forEach(el => el.textContent = C.ADDRESS);
  document.querySelectorAll(".subscribe").forEach(a => a.href = H.subscribeLink());
  // In the embed, links should open outside the iframe
  if (EMBED) document.querySelectorAll('a[href="submit.html"], a[href="volunteer.html"], a[href="mine.html"]').forEach(a => a.target = "_top");

  const ICON = {
    clock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
    pin: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/></svg>',
    plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4M12 13v5M9.5 15.5h5"/></svg>',
    arrow: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
    left: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 6l-6 6 6 6"/></svg>',
    right: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6"/></svg>',
    share: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12"/><path d="M7 8l5-5 5 5"/><path d="M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/></svg>',
  };

  /* ---------- Share an event ----------
     Phones: the phone's own share sheet. Elsewhere (computers, or inside the website's frame where
     that's blocked): a small panel with Copy link, Email, Text and Facebook. The link opens that event. */
  function shareUrl(e) {
    return H.eventUrl(e); // its own page
  }
  async function shareEvent(e, btn) {
    const url = shareUrl(e), when = H.fmt(e.start, { weekday: "short", month: "short", day: "numeric" }) + (e.allDay ? "" : ", " + H.fmtTimeRange(e.start, e.end, e.allDay));
    const text = e.title + " · " + when + " at Heirloom";
    if (navigator.share) {
      try { await navigator.share({ title: e.title, text, url }); return; }
      catch (err) { if (err && err.name === "AbortError") return; /* blocked (e.g. in the website frame): use the panel */ }
    }
    let dlg = $("#shareDlg");
    if (!dlg) { dlg = document.createElement("dialog"); dlg.id = "shareDlg"; dlg.className = "share-dlg"; document.body.appendChild(dlg);
      dlg.addEventListener("click", ev => { if (ev.target === dlg) dlg.close(); }); }
    const enc = encodeURIComponent, top = EMBED ? ' target="_top"' : "";
    dlg.innerHTML = `<button type="button" class="x" aria-label="Close">×</button><h3>Share this event</h3><p class="st">${esc(e.title)}<br><span>${esc(when)}</span></p>
      <div class="sl"><input type="text" readonly value="${esc(url)}" aria-label="Link to this event"><button type="button" class="btn btn-primary btn-sm" id="shCopy">Copy link</button></div>
      <div class="sa"><a class="btn btn-outline btn-sm" href="mailto:?subject=${enc(e.title)}&body=${enc(text + "\n\n" + url)}"${top}>Email</a>
        <a class="btn btn-outline btn-sm" href="sms:?&body=${enc(text + " " + url)}"${top}>Text</a>
        <a class="btn btn-outline btn-sm" href="https://www.facebook.com/sharer/sharer.php?u=${enc(url)}" target="_blank" rel="noopener">Facebook</a></div>`;
    dlg.querySelector(".x").onclick = () => dlg.close();
    const inp = dlg.querySelector("input");
    inp.onfocus = () => inp.select();
    $("#shCopy").onclick = async ev => {
      const b = ev.currentTarget; let done = false;
      try { await navigator.clipboard.writeText(url); done = true; } catch (x) { inp.focus(); inp.select(); try { done = document.execCommand("copy"); } catch (y) { /* select it so they can copy */ } }
      b.textContent = done ? "Copied!" : "Select & copy"; setTimeout(() => { b.textContent = "Copy link"; }, 2000);
    };
    if (EMBED && btn) { dlg.style.position = "absolute"; dlg.style.margin = "0 auto"; dlg.style.top = Math.max(8, btn.getBoundingClientRect().top + window.scrollY - 120) + "px"; }
    if (dlg.showModal) dlg.showModal(); else dlg.setAttribute("open", "");
    resize();
  }

  let events = [];
  let view = ["month", "week"].indexOf(params.get("view")) !== -1 ? params.get("view") : "list";
  let weekStart = null; // Sunday (noon) of the week the Week view shows
  const now = new Date();
  let monthCursor = (() => { const p = H.parts(now); return { y: p.y, m: p.m }; })();
  let selectedDay = null;
  let source = "all";
  // The list shows every date (repeating events too), 10 at a time
  const PAGE = 10;
  let listLimit = PAGE;
  let partners = (C.PARTNERS || []).slice();
  // Neighbors and friends hosting something: grouped with community partners
  const COMMUNITY = { slug: "community", label: "Community members", name: "Community member", color: "#4f7a64" };
  const partnerOf = e => e.source === "community" ? COMMUNITY : partners.find(p => p.slug === e.source);
  const byId = {};
  // source: "all" | "heirloom" | "partners" (every community partner) | "p:<slug>" (one partner)
  const isPartner = e => !e.residents && (e.source || "heirloom") !== "heirloom";
  // Signed-in residents and admins see the residents' calendar here too (not on the website embed)
  const SESSION0 = (() => { try { return JSON.parse(localStorage.getItem("heirloom-session") || "null"); } catch (e) { return null; } })();
  const ROLES0 = (() => { try { const r = JSON.parse(localStorage.getItem("heirloom-roles") || "null"); return r && SESSION0 && r.email === SESSION0.email ? r : {}; } catch (e) { return {}; } })();
  const INSIDER = !EMBED && !!(SESSION0 && SESSION0.token) && !!(ROLES0.resident || ROLES0.admin || (!C.API_URL && params.get("demo") === "resident"));
  let pubEvents = [], resEvents = [];
  const RES_COLOR = "#7a5c8e";
  const isChurch = e => (e.types || []).indexOf("Church") !== -1;
  const shownEvents = () => source === "all" ? events
    : source === "heirloom" ? events.filter(e => !isPartner(e) && !e.residents)
    : source === "residents" ? events.filter(e => e.residents)
    : source === "partners" ? events.filter(isPartner)
    : source === "volunteer" ? events.filter(e => e.volunteer)
    : source === "church" ? events.filter(isChurch)
    : events.filter(e => e.source === source.slice(2));

  /* ---------- Load ---------- */
  // The last events we loaded are kept in the visitor's browser, so a repeat
  // visit shows them instantly while the latest list loads in the background.
  const STORE = "heirloom-feed-v1";
  let linkOpened = false;
  function applyFeed(data) {
    if (data.partners) partners = data.partners;
    if (data.publicCalendarId) { // the Sheet decides which calendar is live
      C.PUBLIC_CALENDAR_ID = data.publicCalendarId;
      document.querySelectorAll(".subscribe").forEach(a => a.href = H.subscribeLink());
    }
    pubEvents = data.events.map(prep);
    mergeEvents();
  }
  function prep(e) { return Object.assign({}, e, { start: new Date(e.start), end: e.end ? new Date(e.end) : null,
    image: e.image || H.matchImage(e.title + " " + (e.description || ""), null, null, e.title) }); }
  function mergeEvents() { events = pubEvents.concat(resEvents).sort((a, b) => a.start - b.start); }
  // Residents' calendar (signed-in residents and admins): saved copy first, then the latest
  const RSTORE = "heirloom-resfeed-v1";
  async function loadResidents() {
    if (!INSIDER) return;
    if (!C.API_URL) { const d = new Date(); d.setDate(d.getDate() + 2); d.setHours(19, 0, 0, 0); const d2 = new Date(d); d2.setDate(d2.getDate() + 3); d2.setHours(18, 0, 0, 0);
      resEvents = [{ id: "r1", title: "House meeting", start: d.toISOString(), end: new Date(d.getTime() + 5400000).toISOString(), location: "Common Room", description: "Monthly house meeting. Bring your calendar.", residents: true, source: "residents" },
        { id: "r2", title: "Residents' potluck", start: d2.toISOString(), end: new Date(d2.getTime() + 7200000).toISOString(), location: "Farmhouse", residents: true, source: "residents" }].map(prep);
      mergeEvents(); render(); return; }
    try { const saved = JSON.parse(localStorage.getItem(RSTORE) || "null"); if (saved && saved.email === SESSION0.email && Date.now() - saved.savedAt < 3 * 86400000) { resEvents = saved.events.map(prep); mergeEvents(); render(); } } catch (e) { /* fine */ }
    try {
      const res = await fetch(C.API_URL, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify({ action: "homeCalendar", token: SESSION0.token }) });
      const d = await res.json(); if (!d.ok) return;
      resEvents = (d.events || []).map(prep); mergeEvents();
      try { localStorage.setItem(RSTORE, JSON.stringify({ email: SESSION0.email, savedAt: Date.now(), events: d.events || [] })); } catch (e) { /* fine */ }
      if (!$("#rsvpDialog").open) render();
    } catch (e) { /* the public calendar still shows */ }
  }
  function openLinkOnce() { if (!linkOpened) { linkOpened = true; openFromLink(); } }

  async function load() {
    if (!C.API_URL) {
      renderSkeleton();
      $("#demoBanner").hidden = false;
      pubEvents = H.sampleEvents(); mergeEvents();
      render(); loadResidents(); return openFromLink();
    }
    let shown = false;
    try {
      const saved = JSON.parse(localStorage.getItem(STORE) || "null");
      if (saved && saved.ok && Date.now() - saved.savedAt < 7 * 86400000) { applyFeed(saved); render(); shown = true; }
    } catch (e) { /* no saved copy; that's fine */ }
    if (!shown) renderSkeleton();
    try {
      const res = await fetch(C.API_URL + "?action=events", { redirect: "follow" });
      const data = await res.json();
      if (!data.ok) throw new Error(data.error || "Could not load events");
      try { localStorage.setItem(STORE, JSON.stringify(Object.assign({}, data, { savedAt: Date.now() }))); } catch (e) { /* storage off */ }
      applyFeed(data);
      if (!$("#rsvpDialog").open) render(); // don't redraw under someone mid-RSVP
      openLinkOnce();
      loadResidents();
    } catch (err) {
      console.error(err);
      if (shown) { openLinkOnce(); return; } // keep showing the saved list
      $("#view").innerHTML = `<div class="empty"><h3>We couldn't load the calendar</h3>
        <p>Please try again in a minute, or <a href="${esc(H.subscribeLink())}" target="_blank" rel="noopener">view it in Google Calendar</a>.</p></div>`;
      resize();
    }
  }

  /* ---------- Render ---------- */
  function render() {
    document.querySelectorAll(".seg button[data-view]").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.view === view)));
    renderSourceTabs();
    renderNextUp();
    if (EMBED) renderEmbed();
    else if (view === "list") renderList($("#view")); else if (view === "week") renderWeek($("#view")); else renderMonth($("#view"));
    resize();
  }

  // All · Heirloom · one tab per partner that has upcoming events
  // All · Heirloom · Community partners (with a row to narrow to one partner)
  function renderSourceTabs() {
    const live = partners.concat([COMMUNITY]).filter(p => events.some(e => e.source === p.slug && +(e.end || e.start) >= +now));
    const vols = events.some(e => e.volunteer && +(e.end || e.start) >= +now);
    const church = events.some(e => isChurch(e) && +(e.end || e.start) >= +now);
    const resid = INSIDER && events.some(e => e.residents && +(e.end || e.start) >= +now);
    $("#sourceWrap").hidden = !live.length && !vols && !church && !resid;
    if (!live.length && !vols && !church && !resid) { $("#partnerBar").hidden = true; source = "all"; return; }
    if (source === "residents" && !resid) source = "all";
    if (source === "church" && !church) source = "all";
    if (source.startsWith("p:") && !live.some(p => "p:" + p.slug === source)) source = "partners";
    if ((source === "partners" && !live.length) || (source === "volunteer" && !vols)) source = "all";
    const top = source.startsWith("p:") ? "partners" : source;
    const seg = $("#sourceSeg");
    seg.innerHTML = [["all", "All"], ["heirloom", resid ? "Public" : "Heirloom"], resid ? ["residents", "Residents"] : null, church ? ["church", "Church"] : null, live.length ? ["partners", "Community partners"] : null, vols ? ["volunteer", "Volunteer"] : null].filter(Boolean)
      .map(([v, l]) => `<button type="button" data-source="${v}" aria-pressed="${v === top}">${l}</button>`).join("");
    seg.querySelectorAll("button").forEach(b => b.onclick = () => { source = b.dataset.source; selectedDay = null; listLimit = PAGE; render(); });

    const bar = $("#partnerBar");
    bar.hidden = top !== "partners" && top !== "volunteer";
    if (top === "volunteer") {
      const t = EMBED ? ' target="_top"' : "";
      bar.innerHTML = `<p>Ways to help on the farm. New here? <a href="volunteer.html"${t}>Fill out the volunteer form</a>. Already volunteering? <a href="mine.html"${t}>Log in</a> to see your shifts and the chore chart.</p>`;
    }
    if (top === "partners") {
      bar.innerHTML = `<p>${esc($("#partnerInfo p").textContent)}</p><div class="p-chips" role="group" aria-label="Partner">
        <button type="button" class="p-chip" data-p="partners" aria-pressed="${source === "partners"}">All partners</button>
        ${live.map(p => `<button type="button" class="p-chip" style="--c:${esc(p.color)}" data-p="p:${esc(p.slug)}" aria-pressed="${source === "p:" + p.slug}"><i></i>${esc(p.label)}</button>`).join("")}
      </div>`;
      bar.querySelectorAll(".p-chip").forEach(b => b.onclick = () => { source = b.dataset.p; selectedDay = null; listLimit = PAGE; render(); });
    }
  }
  // The ⓘ next to the tabs: tap to open, tap anywhere else to close
  $("#partnerInfoBtn").onclick = ev => {
    ev.stopPropagation();
    const open = $("#partnerInfo").hidden;
    $("#partnerInfo").hidden = !open; $("#partnerInfoBtn").setAttribute("aria-expanded", String(open));
  };
  document.addEventListener("click", ev => {
    if (!ev.target.closest("#partnerInfo")) { $("#partnerInfo").hidden = true; $("#partnerInfoBtn").setAttribute("aria-expanded", "false"); }
  });

  function renderNextUp() {
    const box = $("#nextUp");
    if (!box) return;
    const e = events.find(x => +(x.end || x.start) >= +now && (x.source || "heirloom") === "heirloom") || events.find(x => +(x.end || x.start) >= +now);
    if (!e) { box.hidden = true; return; }
    box.hidden = false;
    box.innerHTML = `<div class="img"><img src="${esc(e.image)}" alt=""></div>
      <div class="body"><span class="label">Next up</span><h2>${esc(e.title)}</h2>
      <span class="when">${esc(H.fmt(e.start, { weekday: "long", month: "long", day: "numeric" }))} · ${esc(H.fmtTimeRange(e.start, e.end, e.allDay))}</span></div>`;
    // Tap it to see the details
    byId[e.id] = e;
    box.setAttribute("role", "button"); box.tabIndex = 0; box.style.cursor = "pointer";
    box.setAttribute("aria-label", "See details for " + e.title);
    box.onclick = () => openEvent(e, box);
    box.onkeydown = ev => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); openEvent(e, box); } };
  }

  // Volunteer opportunities that need a background check or training: sign up in the volunteer portal
  const needsLogin = e => !!(e.volunteer && (e.volunteer.bg || e.volunteer.training));

  function cardHTML(e) {
    const p = H.parts(e.start);
    const chips = [];
    const partner = partnerOf(e);
    if (e.residents) chips.push(`<span class="chip partner" style="--c:${RES_COLOR}" title="Only residents see this">Residents only</span>`);
    else if (e.source === "community") chips.push(`<span class="chip partner" style="--c:${esc(COMMUNITY.color)}" title="Hosted by a member of the wider Heirloom community">Hosted by ${esc(e.hostName || "a community member")}</span>`);
    else if (partner) chips.push(`<span class="chip partner" style="--c:${esc(partner.color)}" title="Community partner event">With ${esc(partner.label)}</span>`);
    if (e.volunteer) {
      chips.unshift(`<span class="chip vol">Volunteer · ${esc(e.volunteer.area)}</span>`);
      if (e.volunteer.bg) chips.push(`<span class="chip">Background check needed</span>`);
      if (e.volunteer.training) chips.push(`<span class="chip">${esc(e.volunteer.training)} training needed</span>`);
    }
    if (e.recurring) chips.push(`<span class="chip">${esc(e.recurring)}</span>`);
    if (H.publicCost(e.cost)) chips.push(`<span class="chip cost">${esc(H.publicCost(e.cost))}</span>`);
    if (e.rsvp && e.spotsLeft != null) chips.push(e.spotsLeft > 0
      ? `<span class="chip spots">${e.spotsLeft} spot${e.spotsLeft === 1 ? "" : "s"} left</span>`
      : `<span class="chip full">Full · waitlist open</span>`);
    const link = safeUrl(e.link);
    byId[e.id] = e;
    const more = e.hasDetails || e.details;
    const past = +(e.end || e.start) < +now;
    if (past) chips.unshift(`<span class="chip">Already happened</span>`);
    return `<article class="card${past ? " past" : ""}">
      <div class="card-media">
        <img src="${esc(e.image)}" alt="" loading="lazy">
        <button type="button" class="media-btn" data-open="${esc(e.id)}" aria-label="See the photo and details for ${esc(e.title)}"></button>
        <div class="date-tile" aria-hidden="true">
          <div class="dow">${esc(p.wd)}</div><div class="num">${p.d}</div><div class="mon">${esc(H.fmt(e.start, { month: "short" }))}</div>
        </div>
      </div>
      <div class="card-body">
        <h4><button type="button" class="title-btn" data-open="${esc(e.id)}">${esc(e.title)}</button></h4>
        ${e.note && !past ? `<p class="card-note">${esc(e.note)}</p>` : ""}
        <div class="meta">
          <span>${ICON.clock}<span class="visually-hidden">${esc(H.fmt(e.start, { weekday: "long", month: "long", day: "numeric" }))}, </span>${esc(H.fmtTimeRange(e.start, e.end, e.allDay))}</span>
          ${e.location ? `<span>${ICON.pin}${esc(e.location)}</span>` : ""}
        </div>
        ${chips.length ? `<div class="chips">${chips.join("")}</div>` : ""}
        ${e.later && e.later.length ? `<p class="also"><b>Also:</b> ${esc(e.later.slice(0, 4).map(d => H.fmt(d, { month: "short", day: "numeric" })).join(", "))}${e.later.length > 4 ? " and more" : ""}</p>` : ""}
        ${e.description ? `<p class="desc">${esc(e.description)}</p>` : ""}
        <button class="more" type="button" data-open="${esc(e.id)}"${more ? "" : " hidden"}>${more ? "More details" : "Read more"}</button>
        <div class="card-actions">
          ${e.rsvp && !past ? (needsLogin(e) ? `<a class="btn btn-primary btn-sm" href="mine.html"${EMBED ? ' target="_top"' : ""}>Volunteers: log in to sign up</a>`
            : `<button type="button" class="btn btn-primary btn-sm" data-rsvp="${esc(e.id)}">${e.spotsLeft === 0 ? "Join the waitlist" : e.volunteer ? "Sign up to help" : "RSVP"}</button>`) : ""}
          ${link ? `<a class="btn ${e.rsvp && !past ? "btn-outline" : "btn-primary"} btn-sm" href="${esc(link)}" target="_blank" rel="noopener">${esc(H.buttonLabel(e.linkLabel))} ${ICON.arrow}</a>` : ""}
          ${past ? "" : `<a class="btn btn-outline btn-sm" href="${esc(H.addToGoogleLink(e))}" target="_blank" rel="noopener">${ICON.plus} Add to calendar</a>`}
          <a class="btn btn-ghost btn-sm" href="${esc(H.directionsLink(e))}" target="_blank" rel="noopener">${ICON.pin} Directions</a>
          ${past ? "" : `<button type="button" class="btn btn-ghost btn-sm" data-share="${esc(e.id)}">${ICON.share} Share</button>`}
        </div>
      </div>
    </article>`;
  }

  function wireCards(root) {
    root.querySelectorAll("[data-rsvp]").forEach(b => b.onclick = () => openRsvp(byId[b.dataset.rsvp], b));
    root.querySelectorAll("[data-open]").forEach(b => b.onclick = () => openEvent(byId[b.dataset.open], b));
    root.querySelectorAll("[data-share]").forEach(b => b.onclick = () => shareEvent(byId[b.dataset.share], b));
    root.querySelectorAll(".desc").forEach(d => {
      const btn = d.nextElementSibling;
      if (btn && btn.classList.contains("more") && d.scrollHeight > d.clientHeight + 2) btn.hidden = false;
    });
  }

  function upcoming() {
    return shownEvents().filter(e => +(e.end || e.start) >= +now);
  }

  // A repeating event shows once (its next date), with the later dates listed underneath
  function collapseSeries(list) {
    const seen = {}, out = [];
    list.forEach(e => {
      if (!e.recurring) return out.push(e);
      const key = String(e.id).split("_")[0] + "|" + e.title;
      if (seen[key]) seen[key].later.push(e.start);
      else { seen[key] = Object.assign({}, e, { later: [] }); out.push(seen[key]); }
    });
    return out;
  }

  // The embed shows both: the month (past events too) on top, then the upcoming list
  function renderEmbed() {
    const v = $("#view");
    if (!$("#monthView", v)) v.innerHTML = `<section id="monthView" aria-label="Month calendar"></section>
      <section class="list-sec" aria-labelledby="listH"><h2 class="list-title" id="listH">Coming up</h2><div id="listView"></div></section>`;
    renderMonth($("#monthView"));
    renderList($("#listView"));
  }

  function renderList(target) {
    const all = upcoming();
    const list = all.slice(0, listLimit);
    if (!list.length) {
      target.innerHTML = `<div class="empty"><h3>Nothing on the calendar just yet</h3><p>New events are added often, so check back soon.</p></div>`;
      return;
    }
    let html = "", lastMonth = "";
    list.forEach(e => {
      const m = H.fmt(e.start, { month: "long", year: "numeric" });
      if (m !== lastMonth) { html += (lastMonth ? "</div>" : "") + `<div class="month-head"><h3>${esc(m)}</h3></div><div class="cards">`; lastMonth = m; }
      html += cardHTML(e);
    });
    const left = all.length - list.length;
    target.innerHTML = html + "</div>" + (left > 0
      ? `<div class="load-more"><button type="button" class="btn btn-outline" id="loadMore">Load more</button><span>${left} more coming up</span></div>` : "");
    wireCards(target);
    const more = $("#loadMore", target);
    if (more) more.onclick = () => {
      const firstNew = list.length;
      listLimit += PAGE; renderList(target); resize();
      const cards = target.querySelectorAll(".card");
      if (cards[firstNew]) { const b = cards[firstNew].querySelector(".title-btn"); if (b) b.focus({ preventScroll: true }); }
    };
  }

  function eventsByDay() {
    const map = {};
    shownEvents().forEach(e => {
      let d = new Date(e.start);
      const endKey = e.end ? H.dayKey(new Date(+e.end - (e.allDay ? 1 : 0))) : H.dayKey(e.start);
      for (let i = 0; i < 31; i++) {
        const k = H.dayKey(d);
        (map[k] = map[k] || []).push(e);
        if (k >= endKey) break;
        d = new Date(+d + 86400000);
      }
    });
    return map;
  }

  /* ---------- Week view: seven days side by side (stacked on phones), each event a colored block ---------- */
  const DOWS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  function sundayOf(d) { const p = H.parts(d), noon = H.zoned(p.y, p.m, p.d, 12); return new Date(+noon - DOWS.indexOf(p.wd) * 86400000); }
  function colorOf(e) {
    if (e.residents) return RES_COLOR;
    const pt = partnerOf(e); if (pt && pt.color) return pt.color;
    if (e.volunteer) return "#6b5ca5";
    if (isChurch(e)) return "#b08a2e";
    return "#2e4a36";
  }
  function renderWeek(target) {
    const ws = weekStart || sundayOf(now), days = DOWS.map((_, i) => new Date(+ws + i * 86400000));
    const byDay = eventsByDay(), todayKey = H.dayKey(now);
    const label = H.fmt(days[0], { month: "short", day: "numeric" }) + " – " + H.fmt(days[6], H.parts(days[0]).m === H.parts(days[6]).m ? { day: "numeric" } : { month: "short", day: "numeric" });
    const thisWeek = H.dayKey(sundayOf(now)) === H.dayKey(ws);
    const pill = e => {
      const t = e.allDay ? "All day" : H.fmtTimeRange(e.start, e.end, false);
      byId[e.id] = e;
      return `<button type="button" class="wk-ev${+(e.end || e.start) < +now ? " past" : ""}" style="--c:${esc(colorOf(e))}" data-open="${esc(e.id)}">
        <span class="t">${esc(t)}</span><span class="n">${esc(e.title)}</span>${e.location ? `<span class="l">${esc(e.location)}</span>` : ""}</button>`;
    };
    target.innerHTML = `<div class="wk">
      <div class="wk-head"><button type="button" class="wk-nav" data-wk="-1" aria-label="Previous week">‹</button>
        <h3>${esc(label)}</h3><button type="button" class="wk-nav" data-wk="1" aria-label="Next week">›</button>
        ${thisWeek ? "" : `<button type="button" class="btn btn-outline btn-sm wk-today" data-wk="0">This week</button>`}</div>
      <div class="wk-grid">${days.map(d => { const k = H.dayKey(d), evs = (byDay[k] || []).slice().sort((a, b) => (b.allDay ? 1 : 0) - (a.allDay ? 1 : 0) || a.start - b.start);
        return `<section class="wk-day${k === todayKey ? " today" : ""}${k < todayKey ? " before" : ""}" aria-label="${esc(H.fmt(d, { weekday: "long", month: "long", day: "numeric" }))}">
          <h4><span class="dw">${esc(H.parts(d).wd)}</span><span class="dn">${H.parts(d).d}</span></h4>
          <div class="wk-evs">${evs.length ? evs.map(pill).join("") : `<p class="wk-none">Nothing planned</p>`}</div></section>`; }).join("")}</div>
      ${INSIDER ? `<p class="wk-key"><span style="--c:#2e4a36">Heirloom</span><span style="--c:${RES_COLOR}">Residents only</span><span style="--c:#b08a2e">Church</span><span style="--c:#6b5ca5">Volunteer</span><span style="--c:#4f7a64">Community</span></p>` : ""}
    </div>`;
    target.querySelectorAll("[data-open]").forEach(b => b.onclick = () => openEvent(byId[b.dataset.open], b));
    target.querySelectorAll("[data-wk]").forEach(b => b.onclick = () => { const n = +b.dataset.wk; weekStart = n === 0 ? null : new Date(+ws + n * 7 * 86400000); render(); });
    // Swipe left/right on phones to change weeks
    const g = target.querySelector(".wk-grid"); let x0 = null;
    g.addEventListener("touchstart", ev => { x0 = ev.touches[0].clientX; }, { passive: true });
    g.addEventListener("touchend", ev => { if (x0 === null) return; const dx = ev.changedTouches[0].clientX - x0; x0 = null; if (Math.abs(dx) > 70 && window.innerWidth > 760) { weekStart = new Date(+ws + (dx < 0 ? 7 : -7) * 86400000); render(); } }, { passive: true });
    resize();
  }

  function renderMonth(target) {
    const { y, m } = monthCursor;
    const first = H.zoned(y, m, 1, 12);
    const startDow = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(H.parts(first).wd);
    const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const todayKey = H.dayKey(now);
    const byDay = eventsByDay();
    const cells = Math.ceil((startDow + daysInMonth) / 7) * 7;

    let grid = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map(d => `<div class="dow" aria-hidden="true">${d.slice(0, 1)}<span class="visually-hidden">${d}</span></div>`).join("");
    for (let i = 0; i < cells; i++) {
      // Days before and after this month show too (in the lighter color), with their events
      const dt = new Date(Date.UTC(y, m - 1, i - startDow + 1));
      const cy = dt.getUTCFullYear(), cm = dt.getUTCMonth() + 1, dnum = dt.getUTCDate(), out = cm !== m;
      const key = `${cy}-${H.pad(cm)}-${H.pad(dnum)}`;
      const list = byDay[key] || [];
      const cls = ["day", out ? "out" : "", key === todayKey ? "today" : "", key === selectedDay ? "sel" : ""].join(" ");
      const label = `${H.fmt(H.zoned(cy, cm, dnum, 12), { weekday: "long", month: "long", day: "numeric" })}, ${list.length || "no"} event${list.length === 1 ? "" : "s"}`;
      grid += `<button type="button" class="${cls}" data-day="${key}" aria-label="${esc(label)}">
        <span class="n">${out && dnum === 1 ? esc(H.fmt(H.zoned(cy, cm, 1, 12), { month: "short" })) + " 1" : dnum}</span>
        ${list.slice(0, 2).map(e => `<span class="pill${partnerOf(e) ? " partner" : ""}${+(e.end || e.start) < +now ? " past" : ""}"${partnerOf(e) ? ` style="--c:${esc(partnerOf(e).color)}"` : ""}>${e.allDay ? "" : `<b>${esc(H.fmtTimeRange(e.start, null, false))}</b> `}${esc(e.title)}</span>`).join("")}
        ${list.length > 2 ? `<span class="more-n">+${list.length - 2} more</span>` : ""}
        ${list.length ? `<span class="dots">${list.slice(0, 3).map(() => "<i></i>").join("")}</span>` : ""}
      </button>`;
    }

    // Events for the chosen day, or the rest of the month
    let detail = "";
    const monthKey = `${y}-${H.pad(m)}`;
    const shown = selectedDay ? (byDay[selectedDay] || [])
      : shownEvents().filter(e => H.dayKey(e.start).startsWith(monthKey) && +(e.end || e.start) >= +now);
    const heading = selectedDay
      ? H.fmt(H.zoned(+selectedDay.slice(0, 4), +selectedDay.slice(5, 7), +selectedDay.slice(8, 10), 12), { weekday: "long", month: "long", day: "numeric" })
      : "Coming up this month";
    // In the embed the upcoming list sits right below, so only a picked day gets its own list here
    if (EMBED && !selectedDay) detail = "";
    else detail = shown.length
      ? `<div class="day-list"><h3>${esc(heading)}</h3><div class="cards">${shown.map(cardHTML).join("")}</div></div>`
      : `<div class="day-list"><div class="empty"><h3>${esc(heading)}</h3><p>${selectedDay ? "Nothing scheduled this day." : "Nothing else scheduled this month."}</p></div></div>`;

    target.innerHTML = `
      <div class="month-nav">
        <button class="icon-btn" type="button" id="prevM" aria-label="Previous month">${ICON.left}</button>
        <h3>${esc(H.fmt(first, { month: "long", year: "numeric" }))}</h3>
        <button class="icon-btn" type="button" id="nextM" aria-label="Next month">${ICON.right}</button>
      </div>
      <div class="grid">${grid}</div>${detail}`;

    $("#prevM", target).onclick = () => { monthCursor = m === 1 ? { y: y - 1, m: 12 } : { y, m: m - 1 }; selectedDay = null; render(); };
    $("#nextM", target).onclick = () => { monthCursor = m === 12 ? { y: y + 1, m: 1 } : { y, m: m + 1 }; selectedDay = null; render(); };
    target.querySelectorAll(".day[data-day]").forEach(b => b.onclick = () => {
      selectedDay = selectedDay === b.dataset.day ? null : b.dataset.day; render();
    });
    wireCards(target);
  }

  function renderSkeleton() {
    $("#view").innerHTML = `<div class="cards skeleton">${[0, 1].map(() => `<div class="card"><div class="card-media"></div>
      <div class="card-body"><div class="bar" style="width:55%;height:22px"></div><div class="bar" style="width:35%"></div><div class="bar"></div><div class="bar" style="width:80%"></div></div></div>`).join("")}</div>`;
  }

  document.querySelectorAll(".seg button[data-view]").forEach(b => b.onclick = () => { view = b.dataset.view; selectedDay = null; render(); });


  /* ---------- RSVP popup ---------- */
  const dlg = $("#rsvpDialog");
  let rsvpDates = [];
  const occurrencesOf = e => events.filter(x => x.rsvp && x.eventId === e.eventId && +(x.end || x.start) >= +now);

  function openRsvp(e, fromButton) {
    if (!e) return;
    rsvpDates = occurrencesOf(e);
    if (!rsvpDates.length) rsvpDates = [e];
    const sel = $("#rsvpDate");
    sel.innerHTML = rsvpDates.map((x, i) => `<option value="${i}">${esc(H.fmt(x.start, { weekday: "short", month: "short", day: "numeric" }))}${x.spotsLeft === 0 ? " (waitlist)" : x.spotsLeft != null ? ` (${x.spotsLeft} left)` : ""}</option>`).join("");
    sel.value = String(Math.max(0, rsvpDates.indexOf(e)));
    $("#rsvpDateField").hidden = rsvpDates.length < 2;
    $("#rsvpTitle").textContent = e.title;
    $("#rsvpForm").hidden = false; $("#rsvpDone").hidden = true; $("#rsvpError").hidden = true;
    $("#rsvpSubmit").disabled = false;
    $("#rsvpQs").innerHTML = H.qFields(e.questions);
    updateRsvpWhen();
    // In the Squarespace embed the frame is page-tall, so open next to the button
    if (EMBED && fromButton) {
      dlg.style.position = "absolute";
      dlg.style.margin = "0 auto";
      dlg.style.top = Math.max(8, fromButton.getBoundingClientRect().top + window.scrollY - 160) + "px";
    }
    if (dlg.showModal) dlg.showModal(); else dlg.setAttribute("open", "");
    setTimeout(() => $("#rsvpName").focus(), 50);
    resize();
  }
  function selectedOcc() { return rsvpDates[+$("#rsvpDate").value || 0]; }
  function updateRsvpWhen() {
    const x = selectedOcc();
    $("#rsvpWhen").textContent = `${H.fmt(x.start, { weekday: "long", month: "long", day: "numeric" })} · ${H.fmtTimeRange(x.start, x.end, x.allDay)}`;
    $("#rsvpKicker").textContent = x.spotsLeft === 0 ? "Join the waitlist" : x.spotsLeft != null ? `RSVP · ${x.spotsLeft} spot${x.spotsLeft === 1 ? "" : "s"} left` : "RSVP";
    $("#rsvpSubmit").textContent = x.spotsLeft === 0 ? "Add me to the waitlist" : "Count me in";
  }
  $("#rsvpDate").addEventListener("change", updateRsvpWhen);
  const closeRsvp = () => { dlg.close ? dlg.close() : dlg.removeAttribute("open"); };
  $("#rsvpClose").onclick = closeRsvp;
  dlg.addEventListener("click", ev => { if (ev.target === dlg) closeRsvp(); });
  dlg.addEventListener("close", () => { render(); });

  $("#rsvpForm").addEventListener("submit", async ev => {
    ev.preventDefault();
    const x = selectedOcc();
    const name = $("#rsvpName").value.trim(), email = $("#rsvpEmail").value.trim(), people = +$("#rsvpPeople").value;
    const err = msg => { $("#rsvpError").textContent = msg; $("#rsvpError").hidden = false; };
    if (!name) return err("Please add your name."), $("#rsvpName").focus();
    if (!/^\S+@\S+\.\S+$/.test(email)) return err("Please add an email we can send your confirmation to."), $("#rsvpEmail").focus();
    const q = H.qRead($("#rsvpQs"), x.questions);
    if (q.missing) return err("Please answer “" + q.ask + "”"), q.missing.focus();
    $("#rsvpError").hidden = true;
    const btn = $("#rsvpSubmit");
    btn.disabled = true; btn.innerHTML = `<span class="spinner"></span> Saving…`;
    try {
      let r;
      if (!C.API_URL) {
        await new Promise(res => setTimeout(res, 700));
        const going = x.spotsLeft == null || people <= x.spotsLeft;
        r = { ok: true, status: going ? "Going" : "Waitlist", spotsLeft: x.spotsLeft == null ? null : going ? x.spotsLeft - people : x.spotsLeft, demo: true };
      } else {
        const res = await fetch(C.API_URL, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" },
          body: JSON.stringify({ action: "rsvp", eventId: x.eventId, date: x.occurrence, name, email, people, note: $("#rsvpNote").value.trim(), answers: q.answers, website: $("#rsvpWebsite").value }) });
        r = await res.json();
      }
      if (!r.ok) throw new Error(r.error || "Something went wrong");
      x.spotsLeft = r.spotsLeft;
      const wait = r.status === "Waitlist";
      $("#rsvpForm").hidden = true;
      $("#rsvpDone").innerHTML = `<div class="tick"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></div>
        <h2>${wait ? "You're on the waitlist" : r.updated ? "RSVP updated" : "You're on the list!"}</h2>
        <p>${wait ? "It's full right now. If a spot opens up, you'll move in automatically and we'll email you." : `See you ${esc(H.fmt(x.start, { weekday: "long" }))}! We sent a confirmation to ${esc(email)}.`}</p>
        ${r.demo ? `<p class="hint">(Preview mode: nothing was actually saved.)</p>` : ""}
        <a class="btn btn-outline" href="${esc(H.addToGoogleLink(x))}" target="_blank" rel="noopener">${ICON.plus} Add to my calendar</a>
        <button type="button" class="btn btn-primary" id="rsvpOk">Done</button>`;
      $("#rsvpDone").hidden = false;
      $("#rsvpOk").onclick = closeRsvp;
    } catch (e2) {
      err((e2.message && e2.message.length < 120 ? e2.message + ". " : "") + "Please try again.");
      btn.disabled = false; updateRsvpWhen();
    }
  });

  /* ---------- Event details popup (photo uncropped + "More details") ---------- */
  const pop = $("#eventDialog");
  const detailsCache = {};
  function openEvent(e, fromButton) {
    if (!e) return;
    $("#popImg").src = e.image || ""; $("#popImg").alt = e.title;
    $("#popMedia").hidden = !e.image;
    $("#popWhen").textContent = `${H.fmt(e.start, { weekday: "long", month: "long", day: "numeric" })} · ${H.fmtTimeRange(e.start, e.end, e.allDay)}`;
    $("#popTitle").textContent = e.title;
    $("#popMeta").innerHTML = e.location ? `<span>${ICON.pin}${esc(e.address && e.address !== C.ADDRESS && e.address !== e.location ? e.location + " · " + e.address : e.location)}</span>` : "";
    // Prices stay off the cards, but show here once someone taps in (donations, tickets, fees)
    // …only for our own events (and community members' through our form): partners' prices never show here (Brit)
    const ours = (e.source || "heirloom") === "heirloom" || e.source === "community";
    if (ours && e.cost && !H.publicCost(e.cost)) $("#popMeta").innerHTML += `<span class="pop-cost"><b>Cost:</b> ${esc(e.cost)}</span>`;
    // Same chips as the card
    const tmp = document.createElement("div"); tmp.innerHTML = cardHTML(e);
    const chips = tmp.querySelector(".chips"), also = tmp.querySelector(".also");
    $("#popChips").innerHTML = (chips ? chips.innerHTML : "") ;
    $("#popChips").hidden = !chips;
    $("#popDesc").textContent = (e.note ? "Note for this date: " + e.note + "\n\n" : "") + (e.description || "");
    if (also) $("#popDesc").textContent += (e.description ? "\n\n" : "") + also.textContent;
    $("#popDesc").hidden = !$("#popDesc").textContent;
    const link = safeUrl(e.link);
    const past = +(e.end || e.start) < +now;
    $("#popActions").innerHTML = past ? `<a class="btn btn-ghost" href="${esc(H.directionsLink(e))}" target="_blank" rel="noopener">${ICON.pin} Directions</a>` : `
      ${e.rsvp ? (needsLogin(e) ? `<a class="btn btn-primary" href="mine.html"${EMBED ? ' target="_top"' : ""}>Volunteers: log in to sign up</a>`
        : `<button type="button" class="btn btn-primary" id="popRsvp">${e.spotsLeft === 0 ? "Join the waitlist" : e.volunteer ? "Sign up to help" : "RSVP"}</button>`) : ""}
      ${link ? `<a class="btn ${e.rsvp ? "btn-outline" : "btn-primary"}" href="${esc(link)}" target="_blank" rel="noopener">${esc(H.buttonLabel(e.linkLabel))} ${ICON.arrow}</a>` : ""}
      <a class="btn btn-outline" href="${esc(H.addToGoogleLink(e))}" target="_blank" rel="noopener">${ICON.plus} Add to calendar</a>
      <a class="btn btn-ghost" href="${esc(H.directionsLink(e))}" target="_blank" rel="noopener">${ICON.pin} Directions</a>
      <button type="button" class="btn btn-ghost" id="popShareBtn">${ICON.share} Share</button>
      ${EMBED ? "" : `<button type="button" class="btn btn-ghost" id="popQr">QR code</button>`}
      <a class="btn btn-ghost" href="${esc(shareUrl(e))}" target="_blank" rel="noopener">Event page ${ICON.arrow}</a>`;
    if ($("#popQr")) $("#popQr").onclick = () => window.HLQr && HLQr.open({ url: shareUrl(e), title: e.title }).catch(x => alert(x.message));
    if ($("#popShareBtn")) $("#popShareBtn").onclick = ev => shareEvent(e, ev.currentTarget);
    if ($("#popRsvp")) $("#popRsvp").onclick = () => { closePop(); openRsvp(e, fromButton); };
    // Flyer + social images (flyer.js)
    const share = $("#popShare");
    share.innerHTML = "";
    if (window.HLFlyer && !past) {
      const p = partnerOf(e);
      share.appendChild(window.HLFlyer.buttons(async () => Object.assign({}, e, { partnerName: p && e.source !== "community" ? p.name || p.label : "" })));
    }
    // Long description: from the sample data, or fetched once from the Sheet
    const box = $("#popDetails");
    box.innerHTML = "";
    if (e.details) box.innerHTML = H.sanitize(e.details);
    else if (e.hasDetails && (e.ref || e.detailsKey) && C.API_URL) {
      const dk = e.ref || e.detailsKey;
      if (detailsCache[dk] != null) box.innerHTML = H.sanitize(detailsCache[dk]);
      else {
        box.innerHTML = `<p class="loading">Loading details…</p>`;
        fetch(C.API_URL + "?action=details&id=" + encodeURIComponent(dk)).then(r => r.json()).then(d => {
          detailsCache[dk] = d.ok ? d.html : "";
          if ($("#popTitle").textContent === e.title) box.innerHTML = H.sanitize(detailsCache[dk]);
          resize();
        }).catch(() => { box.innerHTML = ""; });
      }
    }
    if (EMBED && fromButton) {
      pop.style.position = "absolute"; pop.style.margin = "0 auto";
      pop.style.top = Math.max(8, fromButton.getBoundingClientRect().top + window.scrollY - 200) + "px";
    }
    if (pop.showModal) pop.showModal(); else pop.setAttribute("open", "");
    pop.scrollTop = 0;
    resize();
  }
  const closePop = () => { pop.close ? pop.close() : pop.removeAttribute("open"); };
  $("#popClose").onclick = closePop;
  pop.addEventListener("click", ev => { if (ev.target === pop) closePop(); });
  pop.addEventListener("close", resize);

  // Links: ?rsvp=EV-123 opens the RSVP popup; ?event=<id> opens an event's details
  function openFromLink() {
    const id = params.get("rsvp"), ev = params.get("event");
    if (id) {
      const e = events.find(x => x.rsvp && x.eventId === id && +(x.end || x.start) >= +now);
      if (e) openRsvp(e);
    } else if (ev) {
      const e = events.find(x => (x.ref === ev || String(x.id).split("_")[0] === ev) && +(x.end || x.start) >= +now);
      if (e) {
        openEvent(e);
        // From My events → "Flyer & images": jump to the share buttons
        if (params.has("flyer")) setTimeout(() => { const k = $("#popShare .share-kit"); if (k) { k.scrollIntoView({ block: "center" }); k.classList.add("flash"); } }, 150);
      }
    }
  }

  /* ---------- Tell the parent page how tall we are (embed) ---------- */
  // Measures the content itself (not the frame), so the frame can shrink as well as grow.
  // An open popup counts too, since it's placed next to the button that opened it.
  function contentHeight() {
    let h = Math.ceil(document.documentElement.getBoundingClientRect().height);
    [pop, dlg].forEach(d => { if (d.open) h = Math.max(h, Math.ceil(d.getBoundingClientRect().bottom + window.scrollY) + 16); });
    return h + 2;
  }
  let lastH = 0;
  function resize() {
    if (!EMBED || window.parent === window) return;
    // On the next frame, or soon anyway (frames pause in background tabs)
    let done = false;
    const later = f => { const go = () => { if (!done) { done = true; f(); } }; requestAnimationFrame(go); setTimeout(go, 120); };
    later(() => {
      const h = contentHeight();
      if (h !== lastH) { lastH = h; window.parent.postMessage({ heirloomHeight: h }, "*"); }
    });
  }
  window.addEventListener("load", resize);
  window.addEventListener("resize", () => { lastH = 0; resize(); });
  if (EMBED && "ResizeObserver" in window) new ResizeObserver(resize).observe(document.body);
  if (EMBED) {
    // The host page says hello when its listener is ready (and answers each height),
    // so we resend, and turn off our own scrollbar once we know it's sizing the frame.
    window.addEventListener("message", ev => {
      if (!ev.data) return;
      if (ev.data.heirloomHello) { lastH = 0; resize(); }
      if (ev.data.heirloomHello || ev.data.heirloomAck) document.documentElement.classList.add("sized");
    });
    [400, 1200, 3000].forEach(t => setTimeout(() => { lastH = 0; resize(); }, t)); // fonts and photos settle
  }

  load();
})();
