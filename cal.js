/* Heirloom Activities — the Calendar page (calendar.html): one calendar with layers to turn on and off.
   Four things are asked for at the same time and drawn as they arrive: the public calendar, the residents' calendar
   (residents and admins), "mine" (hosting, going, needs review) and chores.
   Residents and admins: click a day (or a time in the week) to add something, drag across days for several days,
   drag an event to another day to move it. The box itself is quickadd.js. The public site and the Squarespace
   embed still use index.html + calendar.js.
   Preview (no API_URL): calendar.html?demo=admin | resident | volunteer | none */
(function () {
  "use strict";
  const C = window.HEIRLOOM, H = window.HL, DEMO = !C.API_URL, QS = new URLSearchParams(location.search);
  const $ = (s, el = document) => el.querySelector(s), $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const read = k => { try { return JSON.parse(localStorage.getItem(k) || "null"); } catch (e) { return null; } };
  const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* storage off */ } };
  const safeUrl = u => /^https?:\/\//i.test(u || "") ? u : "";

  /* ---------- Days are "2027-01-14", in farm time ---------- */
  const DAY = 86400000, utc = s => Date.parse(s + "T00:00:00Z");
  const add = (s, n) => new Date(utc(s) + n * DAY).toISOString().slice(0, 10), diff = (a, b) => Math.round((utc(b) - utc(a)) / DAY);
  const fd = (s, o) => new Date(utc(s)).toLocaleDateString("en-US", Object.assign({ timeZone: "UTC" }, o));
  const long = s => fd(s, { weekday: "long", month: "long", day: "numeric" }), short = s => fd(s, { weekday: "short", month: "short", day: "numeric" }), md = s => fd(s, { month: "short", day: "numeric" });
  const dow = s => new Date(utc(s)).getUTCDay(), month1 = s => s.slice(0, 8) + "01";
  const at = (day, hm) => { const [y, m, d] = day.split("-").map(Number), [h, n] = String(hm || "00:00").split(":").map(Number); return H.zoned(y, m, d, h, n); };
  const TODAY = H.dayKey(new Date()), NOW = Date.now();
  const phone = () => window.matchMedia("(max-width: 760px)").matches;

  /* ---------- Who's here ---------- */
  let session = read("heirloom-session"); if (DEMO) session = QS.get("demo") === "none" ? null : { token: "demo", email: "you@example.com" };
  const savedRoles = read("heirloom-roles") || {}, who = DEMO ? (QS.get("demo") || "admin") : "";
  let me = DEMO ? { admin: who === "admin", resident: who === "admin" || who === "resident", church: who === "admin" || who === "resident", volunteer: who === "volunteer" }
    : session && savedRoles.email === session.email ? Object.assign({}, savedRoles) : {};
  const signed = () => !!(session && session.token), house = () => signed() && !!(me.admin || me.resident), admin = () => signed() && !!me.admin;

  /* ---------- Layers ---------- */
  const L = { public: ["Public events", "#3c7a50", "Open to everyone"], residents: ["Residents' events", "#7b5cb8", "Only residents and admins see these"], church: ["Church", "#b07a1c", "Supper Church and church events"],
    stays: ["Guest stays", "#2a78b0", "Who's in the guest rooms"], birthdays: ["Birthdays", "#c0457f", "From people's profiles"], mine: ["My chores and shifts", "#a8392f", "Just yours"],
    chores: ["Everyone's chores", "#a0653f", "The whole chore chart"], venues: ["Venue holds", "#1f8a83", "Spaces held on the venue schedule only"] };
  const allowed = () => house() ? Object.keys(L) : !signed() ? ["public"] : me.church ? ["public", "church", "mine"] : ["public", "mine"];
  const PREF = () => "heirloom-cal-v1:" + (signed() ? session.email || "" : "");
  let pref = read(PREF()) || {}; pref.on = pref.on || {};
  const isOn = k => pref.on[k] !== undefined ? pref.on[k] : k !== "chores" && k !== "venues";
  const layersOn = () => allowed().filter(isOn);
  function setLayer(k, v) { pref.on[k] = v; write(PREF(), pref); }

  let view = ["list", "week", "month"].includes(QS.get("view")) ? QS.get("view") : pref.view || (phone() ? "list" : "month");
  let filter = signed() && QS.get("show") === "mine" ? "mine" : "all", cur = /^\d{4}-\d{2}-\d{2}$/.test(QS.get("d") || "") ? QS.get("d") : TODAY, sel = cur, through = add(TODAY, 13), weekTop = null;

  /* ---------- Talking to the backend ---------- */
  async function call(body) {
    if (DEMO) return demo(body);
    const res = await fetch(C.API_URL, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(Object.assign({ token: session && session.token }, body)) });
    const r = await res.json();
    if (!r.ok) { const e = new Error(r.error || "Something went wrong"); e.r = r; throw e; }
    return r;
  }
  const D = { pub: [], partners: C.PARTNERS || [], house: [], mine: { hosting: [], going: [], pending: [], review: [] }, chores: [] }, state = { pub: "loading" };
  const FEED = "heirloom-feed-v1", HOUSE = "heirloom-house-v1"; // the calendar has always shown its last copy while the new one loads
  const NAMES = { pub: "The public calendar", house: "The residents' calendar", mine: "Your events", chores: "Chores" };
  const usePub = d => { D.pub = d.events || []; if (d.partners) D.partners = d.partners; if (d.publicCalendarId) C.PUBLIC_CALENDAR_ID = d.publicCalendarId; };
  async function load(part) {
    if (state[part] !== "ready") state[part] = "loading";
    try {
      if (part === "pub") {
        const d = DEMO ? demo({ action: "events" }) : await (await fetch(C.API_URL + "?action=events", { redirect: "follow" })).json(); if (!d.ok) throw new Error(d.error);
        usePub(d); if (!DEMO) write(FEED, Object.assign({}, d, { savedAt: Date.now() }));
      }
      if (part === "house") { const r = await call({ action: "calHouseLoad" }); D.house = r.items; if (r.quick && window.HLQuick) HLQuick.setChoices(r.quick); if (!DEMO) write(HOUSE, { email: session.email, savedAt: Date.now(), items: r.items }); }
      if (part === "chores") D.chores = (await call({ action: "calChoresLoad" })).items;
      if (part === "mine") {
        const r = await call({ action: "calMineLoad" }), was = house(); D.mine = r; me = r.me;
        if (!DEMO && window.HLNav) HLNav.setRoles({ email: me.email, admin: me.admin, resident: me.resident, volunteer: me.volunteer || me.resident, church: me.church, sabbath: me.sabbath || "", residency: me.residency || "" });
        if (house() && !was) load("house"); // this device didn't know yet that they're a resident or admin
      }
      state[part] = "ready";
    } catch (e) {
      console.error(part, e);
      if (e.r && e.r.signedOut) { session = null; me = {}; D.house = []; D.chores = []; filter = "all"; state.house = state.mine = state.chores = ""; }
      else state[part] = "failed";
    }
    build(); draw(); openLink();
  }
  function start() {
    if (!DEMO) {
      const f = read(FEED), h = read(HOUSE);
      if (f && f.ok && NOW - f.savedAt < 7 * DAY) { usePub(f); state.pub = "ready"; }
      if (house() && h && h.email === session.email && NOW - h.savedAt < 3 * DAY) D.house = h.items || [];
    }
    build(); draw();
    load("pub"); if (signed()) { load("mine"); load("chores"); if (house()) load("house"); }
  }

  /* ---------- Everything as one list ----------
     a and z are the first and last day. item.k says what it is: form (from the event form), cal (added in Google
     Calendar), import (partners), stay, venue, birthday, chore */
  let items = [];
  const gid = id => { const s = String(id), i = s.lastIndexOf("_"); return i > 0 ? s.slice(0, i) : s; };
  const churchy = e => (e.types || []).includes("Church") || /\bchurch\b/i.test(e.title || "");
  function build() {
    const out = [], host = {}, going = {}, canChurch = allowed().includes("church");
    D.mine.hosting.forEach(h => host[h.id] = h); D.mine.going.forEach(g => going[g.id + "|" + g.date] = g);
    const days = (o, e) => { const s = new Date(e.start), n = e.end ? new Date(e.end) : s; o.start = s; o.end = n; o.allDay = !!e.allDay; o.a = H.dayKey(s); o.z = H.dayKey(new Date(Math.max(+s, +n - 1))); if (o.z < o.a) o.z = o.a;
      if (!o.allDay && o.z > o.a && +n - +s < 16 * 3600000) o.z = o.a; // a party that ends at 1am belongs to its first day
      o.past = +n < NOW; o.time = o.allDay ? "" : H.fmtTimeRange(s, n, false); o.t0 = o.allDay ? "" : H.fmtTimeRange(s, null, false); };
    D.pub.forEach(e => {
      const imported = !e.ref && !["", "heirloom", "community"].includes(e.source || ""), key = e.ref || "cal:public:" + gid(e.id), o = { id: "p" + e.id, e, title: e.title, loc: e.location, k: e.ref ? "form" : imported ? "import" : "cal", cal: "public", ref: e.ref, eventId: gid(e.id), repeats: e.recurring || "" };
      days(o, e); o.layer = canChurch && churchy(e) ? "church" : "public"; o.host = host[key] || null; o.edit = admin() || !!(o.host && o.host.editUrl);
      o.move = house() && !o.repeats && (o.k === "form" && o.edit || o.k === "cal" && admin());
      out.push(o);
    });
    if (house()) D.house.forEach(e => {
      const o = { id: "h" + e.id, e, title: e.title, loc: e.location === "Heirloom" ? "" : e.location, k: e.kind, cal: "residents", ref: e.ref, eventId: e.eventId, repeats: e.recurring || "", residents: true };
      days(o, e); o.layer = e.kind === "stay" ? "stays" : e.kind === "birthday" ? "birthdays" : e.schedule ? "venues" : churchy(e) ? "church" : "residents";
      o.host = e.ref && host[e.ref] || null; o.edit = !!e.canEdit;
      o.move = o.k === "stay" ? !!(e.canEdit && e.stayId) : o.k === "form" ? !!e.canEdit && !o.repeats : o.k === "cal" && admin() && !o.repeats;
      out.push(o);
    });
    D.mine.pending.forEach(e => { if (e.held && D.house.some(h => +new Date(h.start) === +new Date(e.start) && String(h.title).trim().toLowerCase() === String(e.title).trim().toLowerCase())) return; // already here from the residents' calendar
      const o = { id: "w" + e.ref, e, title: e.title, loc: e.location, k: e.held ? "cal" : "form", cal: e.residents ? "residents" : "public", ref: e.held ? "" : e.ref, eventId: e.eventId, held: !!e.held, layer: e.residents && house() ? "residents" : "public", pend: true, repeats: e.recurring || "", host: host[e.ref] || null }; days(o, e); o.edit = admin() || !!(o.host && o.host.editUrl); o.move = house() && o.edit && !o.repeats && !o.held; out.push(o); });
    D.chores.forEach(c => {
      const o = { id: c.id, e: c, title: c.title, k: "chore", layer: c.mine ? "mine" : "chores", need: c.need, who: c.who, a: c.date, z: c.date, allDay: !c.start, loc: "" };
      if (c.start) { o.start = at(c.date, c.start); o.end = c.end ? at(c.date, c.end) : new Date(+o.start + 1800000); o.time = H.fmtTimeRange(o.start, o.end, false); o.t0 = H.fmtTimeRange(o.start, null, false); }
      else { o.start = at(c.date); o.time = o.t0 = ""; o.said = c.time || ""; }
      o.past = c.date < TODAY; out.push(o);
    });
    out.forEach(o => { o.rsvp = o.e.rsvp ? { id: o.e.eventId && !o.residents ? o.e.eventId : o.ref, date: o.e.occurrence } : null; o.going = o.rsvp && going[o.rsvp.id + "|" + o.rsvp.date] || null; o.span = o.z > o.a; });
    items = out.sort((x, y) => (y.span - x.span) || (x.a < y.a ? -1 : x.a > y.a ? 1 : 0) || (y.allDay - x.allDay) || (+x.start - +y.start) || String(x.title).localeCompare(y.title));
  }
  const get = id => items.find(i => i.id === id);
  let vis = []; const onDay = d => vis.filter(i => i.a <= d && i.z >= d);
  const color = i => `--c:${L[i.layer][1]}`;
  const whenOf = i => i.span ? `${md(i.a)} – ${md(i.z)}` : i.time || i.said || "All day";

  /* ---------- Links ---------- */
  const from = u => u + (u.includes("?") ? "&" : "?") + "from=calendar";
  function editLink(i) {
    if (!i.edit) return "";
    if (i.k === "form") return admin() ? from("submit.html?admin=1&edit=" + encodeURIComponent(i.ref)) : i.host && i.host.editUrl ? from(i.host.editUrl) : "";
    if (i.k === "cal") return from("submit.html?admin=1&cal=" + i.cal + "&eid=" + encodeURIComponent(i.eventId) + "&start=" + encodeURIComponent(i.e.start));
    if (i.k === "stay") return i.e.stayId ? "stays.html?stay=" + encodeURIComponent(i.e.stayId) : "";
    if (i.k === "venue") return "admin.html?tab=venues";
    return i.k === "import" ? "admin.html" : "";
  }
  const pen = i => { const u = !i.pend || admin() ? editLink(i) : ""; return u ? `<a class="pen" href="${esc(u)}" aria-label="Edit ${esc(i.title)}" title="Edit" draggable="false">✏️</a>` : ""; };

  /* ---------- The page ---------- */
  function draw() {
    if (!signed() || filter === "review" && !admin()) filter = "all";
    const on = new Set(layersOn()); vis = items.filter(i => on.has(i.layer));
    const nRev = (D.mine.review || []).length, seg = (k, list, curr, label) => `<div class="cseg" role="group" aria-label="${label}">${list.map(([v, l, n]) => `<button type="button" data-${k}="${v}" aria-pressed="${v === curr}">${l}${n ? `<span class="n">${n}</span>` : ""}</button>`).join("")}</div>`;
    const failed = Object.keys(NAMES).filter(p => state[p] === "failed"), sc = $(".wk-sc"); if (sc) weekTop = sc.scrollTop;
    $("#calBar").innerHTML = `<h1>Events</h1>${signed() ? seg("f", [["all", "All"], ["mine", "My events"]].concat(admin() ? [["review", "Needs review", nRev]] : []), filter, "Show") : ""}
      ${filter === "all" ? `<span class="push"></span>${seg("v", [["list", "List"], ["week", "Week"], ["month", "Month"]], view, "View")}` : `<span class="push"></span>`}
      <button type="button" class="btn btn-primary btn-sm" id="cAdd">+ Add</button>`;
    $("#calNote").innerHTML = (!signed() ? `<p class="cal-signin">You're seeing public events. <a href="mine.html?next=calendar">Log in</a> to see yours, RSVP faster and more.</p>` : "")
      + (failed.length ? `<p class="cal-part">${failed.map(p => NAMES[p]).join(" and ")} didn't load. <button type="button" class="lnk" id="cRetry">Try again</button></p>` : "");
    const v = $("#calView"); v.classList.toggle("can", house());
    if (filter === "mine") v.innerHTML = myView(); else if (filter === "review") v.innerHTML = reviewView();
    else if (state.pub === "loading" && !items.length) v.innerHTML = `<p class="ld"><span class="spinner"></span>Loading the calendar…</p>`;
    else v.innerHTML = view === "month" ? monthView() : view === "week" ? weekView() : listView();
    const s2 = $(".wk-sc"); if (s2) s2.scrollTop = weekTop == null ? Math.max(0, 8 * HR - 10 - H0 * HR) : weekTop;
  }
  function per(title) {
    const late = signed() && ["house", "mine", "chores"].some(p => state[p] === "loading");
    return `<div class="per"><h2 aria-live="polite">${esc(title)}</h2>${late ? `<span class="hint cbtn-w" style="font-size:13.5px"><span class="spinner"></span>Adding the rest…</span>` : ""}
      <button type="button" class="btn btn-outline btn-sm" data-go="0">Today</button><button type="button" class="rd" data-go="-1" aria-label="Back">‹</button><button type="button" class="rd" data-go="1" aria-label="Forward">›</button></div>
      ${allowed().length > 1 ? `<div class="ckey" role="group" aria-label="Show or hide on the calendar"><span class="kl">Tap to show or hide:</span>${allowed().map(k => `<button type="button" data-tog="${k}" aria-pressed="${isOn(k)}" style="--c:${L[k][1]}" title="${esc(L[k][2])}">${L[k][0]}</button>`).join("")}<button type="button" class="lnk" id="cLayers" aria-haspopup="dialog">What are these?</button></div>` : ""}`;
  }
  const dayNum = (d, t) => house() && d >= TODAY ? `<button type="button" class="num" data-add="${d}" aria-label="Add something on ${long(d)}" title="Add something">${t}</button>` : `<span class="num">${t}</span>`;

  /* ---------- Month ---------- */
  function monthView() {
    const f = month1(cur), m = f.slice(0, 7), a = add(f, -dow(f));
    let h = per(fd(f, { month: "long", year: "numeric" })) + `<div class="mo"><div class="mo-r mo-h">${["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map(x => `<div>${phone() ? x[0] : x}</div>`).join("")}</div>`;
    for (let s = a; s === a || s.slice(0, 7) === m; s = add(s, 7)) {
      // Things over several days keep the same line all week
      const end = add(s, 6), lanes = [], lane = {};
      vis.filter(i => i.span && i.a <= end && i.z >= s).forEach(i => { let k = 0; while (lanes[k] && lanes[k] >= (i.a > s ? i.a : s)) k++; lanes[k] = i.z; lane[i.id] = k; });
      h += `<div class="mo-r">`;
      for (let n = 0; n < 7; n++) {
        const d = add(s, n), its = onDay(d), rows = []; its.forEach(i => { if (i.id in lane) rows[lane[i.id]] = i; });
        its.forEach(i => { if (i.id in lane) return; let k = 0; while (rows[k]) k++; rows[k] = i; });
        const lim = rows.length > 4 ? 3 : 4; let c = "";
        for (let k = 0; k < Math.min(rows.length, lim); k++) {
          const i = rows[k]; if (!i) { c += `<div class="gap"></div>`; continue; }
          const lab = !i.span || i.a === d || n === 0, mv = i.move ? ` data-mv="${esc(i.id)}"` : "";
          c += `<div class="ch${i.span ? " sp" : ""}${i.span && i.a === d ? " st" : ""}${i.span && i.z === d ? " en" : ""}${i.pend ? " pend" : ""}${i.past ? " past" : ""}" style="${color(i)}"${mv}><button type="button" data-open="${esc(i.id)}" title="${esc((i.t0 ? i.t0 + " " : "") + i.title)}"${lab ? "" : ` tabindex="-1" aria-label="${esc(i.title)}, continued"`}>${lab ? (i.t0 && !i.span ? `<b>${esc(i.t0)}</b> ` : "") + esc(i.title) : "&nbsp;"}</button>${lab ? pen(i) : ""}</div>`;
        }
        const rest = rows.slice(lim).filter(Boolean).length;
        h += `<div class="dy${d.slice(0, 7) !== m ? " out" : ""}${d === TODAY ? " today" : ""}${d < TODAY ? " gone" : ""}${d === sel ? " sel" : ""}" data-d="${d}">${dayNum(d, d.endsWith("-01") && !phone() ? md(d) : +d.slice(8))}${c}${rest ? `<button type="button" class="mor" data-more="${d}">+${rest} more</button>` : ""}
          <div class="dts">${[...new Set(its.map(i => i.layer))].slice(0, 5).map(k => `<i style="--c:${L[k][1]}"></i>`).join("")}</div><button type="button" class="tapd" data-sel="${d}" aria-label="${long(d)}, ${its.length} item${its.length === 1 ? "" : "s"}"></button></div>`;
      }
      h += `</div>`;
    }
    return h + `</div><div class="dayl"><div class="dhd">${long(sel)}</div>${onDay(sel).map(i => row(i)).join("") || `<p class="non">Nothing on this day.</p>`}${house() && sel >= TODAY ? `<button type="button" class="btn btn-outline" data-add="${sel}">+ Add on ${short(sel)}</button>` : ""}</div>`;
  }

  /* ---------- Week: hours down the side (a simple list of days on phones) ---------- */
  const HR = 46, H0 = 6, H1 = 24;
  function weekView() {
    const s = add(cur, -dow(cur)), days = [0, 1, 2, 3, 4, 5, 6].map(n => add(s, n)), title = `${md(s)} – ${s.slice(5, 7) === days[6].slice(5, 7) ? +days[6].slice(8) : md(days[6])}`;
    if (phone()) return per(title) + days.map(d => `<div class="dhd">${long(d)}${d === TODAY ? " <em>Today</em>" : ""}${plus(d)}</div>${onDay(d).map(i => row(i)).join("") || `<p class="hint" style="margin:0 0 6px;color:var(--muted)">Nothing yet</p>`}`).join("");
    const chip = i => `<div class="ch${i.pend ? " pend" : ""}${i.past ? " past" : ""}" style="${color(i)}"${i.move ? ` data-mv="${esc(i.id)}"` : ""}><button type="button" data-open="${esc(i.id)}" title="${esc(i.title)}">${esc(i.title)}</button>${pen(i)}</div>`;
    const col = d => {
      const its = onDay(d).filter(i => !i.allDay && !i.span).map(i => { const p = H.parts(i.start), q = H.parts(i.end), a = Math.max(H0 * 60, p.h * 60 + p.min); let z = q.h * 60 + q.min; if (H.dayKey(i.end) > d) z = 1440; return { i, a: Math.min(a, 1410), z: Math.max(z, a + 30) }; }).sort((x, y) => x.a - y.a || y.z - x.z);
      // Things at the same time sit side by side
      let group = [], end = 0; const flush = () => { const n = Math.max(0, ...group.map(g => g.c + 1)); group.forEach(g => g.n = n); group = []; };
      its.forEach(g => { if (g.a >= end) { flush(); end = 0; } const used = group.filter(x => x.z > g.a).map(x => x.c); g.c = 0; while (used.includes(g.c)) g.c++; group.push(g); end = Math.max(end, g.z); }); flush();
      const y = m => (m - H0 * 60) / 60 * HR, now = H.parts(new Date());
      return `<div class="wcol${d === TODAY ? " today" : ""}${d < TODAY ? " gone" : ""}" data-d="${d}" data-time="1" style="height:${(H1 - H0) * HR}px">${d === TODAY && now.h >= H0 ? `<div class="nowl" style="top:${y(now.h * 60 + now.min)}px"></div>` : ""}${its.map(({ i, a, z, c, n }) =>
        `<div class="wv${i.pend ? " pend" : ""}${i.past ? " past" : ""}" style="${color(i)};top:${y(a)}px;height:${y(Math.min(z, 1440)) - y(a) - 2}px;left:${c / n * 100}%;width:calc(${100 / n}% - 3px)"${i.move ? ` data-mv="${esc(i.id)}"` : ""}><button type="button" data-open="${esc(i.id)}" title="${esc(i.title)}"><b>${esc(i.title)}</b>${esc(i.time)}${i.need ? " · needs cover" : ""}</button>${pen(i)}</div>`).join("")}</div>`;
    };
    return per(title) + `<div class="wkc"><div class="wk-sc" tabindex="0" aria-label="Hours"><div class="wk-g wk-top"><div></div>${days.map(d => `<div class="wk-hd${d === TODAY ? " today" : ""}">${fd(d, { weekday: "short" })}${dayNum(d, +d.slice(8))}</div>`).join("")}
      <div class="wk-lab">All day</div>${days.map(d => `<div class="wk-ad${d < TODAY ? " gone" : ""}" data-d="${d}">${onDay(d).filter(i => i.allDay || i.span).map(chip).join("")}</div>`).join("")}</div>
      <div class="wk-g"><div class="wk-hrs">${Array.from({ length: H1 - H0 - 1 }, (_, n) => `<span style="top:${(n + 1) * HR}px">${(H0 + n + 1) % 12 || 12}${H0 + n + 1 < 12 ? "am" : "pm"}</span>`).join("")}</div>${days.map(col).join("")}</div></div></div>`;
  }

  /* ---------- List ---------- */
  const plus = d => house() && d >= TODAY ? `<button type="button" class="pls" data-add="${d}" aria-label="Add something on ${long(d)}">+</button>` : "";
  function listView() {
    let h = "", any = false; const a = cur < TODAY ? cur : TODAY;
    for (let d = a; d <= through; d = add(d, 1)) {
      const its = vis.filter(i => i.a === d || d === a && i.a < d && i.z >= d); if (!its.length) continue; any = true;
      h += `<div class="dhd">${long(d)}${d === TODAY ? " <em>Today</em>" : d === add(TODAY, 1) ? " <em>Tomorrow</em>" : ""}${plus(d)}</div>` + its.map(i => row(i)).join("");
    }
    return per("Coming up").replace(/<button type="button" class="(btn btn-outline btn-sm|rd)" data-go[\s\S]*?<\/button>/g, "") + (any ? h : `<p class="non">Nothing through ${md(through)}.${signed() ? " Tap a color above to show more." : ""}</p>`)
      + `<div class="lmore"><button type="button" class="btn btn-outline btn-sm" id="lMore">Show 2 more weeks</button><label for="lThru">Show through</label><input type="date" id="lThru" min="${TODAY}" max="${add(TODAY, 183)}" value="${through}"></div>`;
  }

  /* ---------- One row ---------- */
  function tags(i) {
    const b = [], t = (x, c) => b.push(`<span class="tg${c ? " " + c : ""}">${x}</span>`), e = i.e;
    if (i.pend) t(i.held ? "Waiting for a yes: not on the website yet" : "Waiting for approval", "w");
    if (i.host) t("Hosting"); else if (i.going) t(i.going.status === "Waitlist" ? "On the waitlist" : "Going");
    if (e.sabbath) t("🌿 Sabbath 365"); if (e.covering) t("You're covering"); else if (e.note && i.k === "chore") t(esc(e.note)); if (i.need) t("Needs someone", "r");
    if (e.volunteer) t("Volunteer · " + esc(e.volunteer.area));
    const p = i.k === "import" || (i.ref && !["heirloom", "community", "", undefined].includes(e.source) && !i.residents) ? D.partners.find(x => x.slug === e.source) : null; if (p) t("With " + esc(p.label)); if (e.source === "community" && !i.residents) t("Hosted by " + esc(e.hostName || "a community member"));
    if (i.rsvp && !i.past) { if (house() || i.host) t(`${e.going || 0} going${e.spotsLeft != null ? " of " + ((e.going || 0) + e.spotsLeft) : ""}`); else if (e.spotsLeft != null) t(e.spotsLeft ? `${e.spotsLeft} spot${e.spotsLeft === 1 ? "" : "s"} left` : "Full · waitlist open"); }
    return b.join("");
  }
  const bt = (a, i, t, c) => `<button type="button" class="btn ${c || "btn-outline"} btn-sm" data-${a}="${esc(i.id)}">${t}</button>`;
  const needsLogin = e => !!(e.volunteer && (e.volunteer.bg || e.volunteer.training));
  function acts(i, full) {
    const a = [], u = editLink(i), open = i.rsvp && !i.pend && !i.past;
    if (u) a.push(`<a class="btn btn-outline btn-sm" href="${esc(u)}">${i.k === "import" ? "Photo or hide" : "✏️ Edit"}</a>`);
    if (i.rsvp && (admin() || i.host)) a.push(bt("guests", i, "Guest list")); else if (i.rsvp && i.residents) a.push(bt("guests", i, "See who's coming"));
    if (open && i.going) { a.push(bt("rsvp", i, "Change my RSVP")); if (full) a.push(bt("leave", i, "Can't make it")); }
    else if (open && !i.host) a.push(needsLogin(i.e) ? `<a class="btn btn-primary btn-sm" href="portal.html">Sign up in the volunteer portal</a>` : bt("rsvp", i, i.e.spotsLeft === 0 ? "Join the waitlist" : i.e.volunteer ? "Sign up to help" : "RSVP", "btn-primary"));
    if (i.k === "chore") a.push(`<a class="btn btn-outline btn-sm" href="portal.html">${i.layer === "mine" ? "Need cover?" : i.need ? "I can help" : "Chore chart"}</a>`);
    return a.join("");
  }
  function row(i) {
    return `<div class="rw${i.pend ? " pend" : ""}${i.past ? " past" : ""}" style="${color(i)}"><div class="tm">${esc(i.span ? "to " + md(i.z) : whenOf(i))}</div>
      <div><button type="button" class="tt" data-open="${esc(i.id)}">${esc(i.title)}</button><div class="mt">${[i.loc, i.who, i.repeats].filter(Boolean).map(esc).join(" · ")}</div>${tags(i)}</div><div class="ac">${acts(i)}</div></div>`;
  }

  /* ---------- My events ---------- */
  const wait = p => state[p] !== "ready" && state[p] !== "failed" ? `<p class="ld"><span class="spinner"></span>Loading…</p>` : "";
  function myView() {
    const w = wait("mine"); if (w) return w;
    const hs = D.mine.hosting, gs = D.mine.going, hid = h => String(h.id);
    return `<h2 class="gh">Hosting</h2>${hs.map(h => `<div class="rw" style="--c:${L[/public/i.test(h.calendars || "public") ? "public" : "residents"][1]}"><div class="tm"><b>${esc(h.date >= TODAY ? short(h.date) : "Repeating")}</b></div>
        <div><b style="font-size:16.5px">${esc(h.title)}</b><div class="mt">${esc(h.when)}${h.location ? " · " + esc(h.location) : ""}</div>${/^(Pending|Approved)$/.test(h.status) ? `<span class="tg w">Waiting for approval</span>` : ""}${h.changesPending ? `<span class="tg w">Changes waiting for approval</span>` : ""}${h.cohost ? `<span class="tg">Co-hosting${h.host ? " with " + esc(h.host) : ""}</span>` : ""}${h.rsvp ? `<span class="tg">${h.going} going${h.spots ? " of " + h.spots : ""}</span>` : ""}</div>
        <div class="ac">${h.editUrl ? `<a class="btn btn-outline btn-sm" href="${esc(from(h.editUrl))}">✏️ Edit or cancel</a>` : ""}${h.guestsUrl ? `<a class="btn btn-outline btn-sm" href="${esc(safeUrl(h.guestsUrl))}" target="_blank" rel="noopener">Guest list</a>` : ""}</div></div>`).join("") || `<p class="non">You're not hosting anything yet.</p>`}
      <h2 class="gh">Going</h2>${gs.map(g => { const i = items.find(x => x.going === g); return `<div class="rw" style="--c:${L[i ? i.layer : "public"][1]}"><div class="tm"><b>${esc(short(g.date))}</b>${i && i.time ? "<br>" + esc(i.time) : ""}</div><div>${i ? `<button type="button" class="tt" data-open="${esc(i.id)}">${esc(g.title)}</button>` : `<b>${esc(g.title)}</b>`}<div class="mt">${g.people} ${g.people === 1 ? "person" : "people"}${i && i.loc ? " · " + esc(i.loc) : ""}</div>${g.status === "Waitlist" ? `<span class="tg w">On the waitlist</span>` : ""}</div>
        <div class="ac">${i ? bt("rsvp", i, "Change my RSVP") : ""}<button type="button" class="btn btn-outline btn-sm" data-leaveid="${esc(g.rid)}">Can't make it</button></div></div>`; }).join("") || `<p class="non">No RSVPs yet.</p>`}
      <p style="margin-top:18px"><a href="mine.html?mine=1">Past events, flyers, and changing one date of a repeating event</a></p>`;
  }

  /* ---------- Needs review ---------- */
  // Opens the event form with what's in Google Calendar filled in; saving there puts it on the website
  const showLink = (r, c) => `<a class="btn ${c} btn-sm" href="${esc(from("submit.html?admin=1&cal=public&eid=" + encodeURIComponent(r.eventId) + "&start=" + encodeURIComponent(r.start)))}">Show on website</a>`;
  function reviewView() {
    const w = wait("mine"); if (w) return w;
    return `<h2 class="gh">Waiting for an answer</h2>${(D.mine.review || []).map((r, n) => {
      const what = r.kind === "new" ? "Event request" : r.kind === "edit" ? "Changes to a live event" : r.kind === "stay" ? "Sabbath 365 dates" : r.why === "new" ? "Added in Google Calendar: not on the website yet" : r.why === "internal" ? "Hidden from the website: sounds internal" : "Hidden from the website: looks like a guest stay";
      const b = (a, t, c) => `<button type="button" class="btn ${c || "btn-outline"} btn-sm" data-rev="${a}" data-n="${n}">${t}</button>`;
      return `<div class="rw" style="--c:${r.kind === "stay" ? L.stays[1] : "#c99a2e"}"><div class="tm"><b>${esc(short(r.date))}</b></div><div><b style="font-size:16.5px">${esc(r.title)}</b><div class="mt">${[r.when, r.location, r.calendars && r.calendars + " calendar", r.by && "from " + r.by].filter(Boolean).map(esc).join(" · ")}</div><span class="tg w">${what}</span>
        ${r.changes && r.changes.length ? `<ul class="chg">${r.changes.map(c => `<li>${esc(c.what)}: <s>${esc(c.was || "(blank)")}</s> → ${c.what === "Image" ? "a new photo" : esc(c.now || "(blank)")}</li>`).join("")}</ul>` : r.description ? `<p class="note">${esc(r.description)}</p>` : ""}</div>
        <div class="ac">${r.kind === "held" ? (r.why === "room" ? `<a class="btn btn-forest btn-sm" href="admin.html?view=review">Make it a guest stay</a>` : "") + (r.why === "new" ? showLink(r, "btn-forest") : "") + (r.repeats ? "" : b("tores", "Move to residents' calendar")) + (r.why === "new" ? "" : showLink(r, "btn-outline")) : r.kind === "stay" ? `<a class="btn btn-forest btn-sm" href="stays.html">Answer on Guest rooms</a>`
          : b("yes", "Approve", "btn-forest") + b("no", "Decline") + (r.kind === "new" ? `<a class="btn btn-outline btn-sm" href="${esc(from("submit.html?admin=1&edit=" + encodeURIComponent(r.id)))}">✏️ Edit</a>` : "")}</div></div>`; }).join("") || `<p class="non">You're all caught up.</p>`}
      <p style="color:var(--ink-soft);font-size:14px;margin-top:14px">When one admin answers, it clears for everyone.</p>`;
  }
  async function review(what, n) {
    const r = D.mine.review[n]; if (!r) return;
    if (what === "tores") {
      sure("Move it to the residents' calendar?", `“${esc(r.title)}”, ${esc(r.when)}. It comes off the public calendar.`, "Move it", () => call({ action: "adminToResidents", eventId: r.eventId, start: r.start }), x => x.message);
      return;
    }
    const yes = what === "yes", name = (r.by || "them").split(" ")[0];
    const d = dialog(`<h2>${yes ? "Approve" : "Decline"} ${r.kind === "edit" ? "these changes" : "this"}?</h2><p>${esc(r.title)} · ${esc(r.when)}</p><form><label class="fl">Add a note for ${esc(name)} (optional)<textarea name="note" rows="3" maxlength="2000"></textarea></label>
      <label class="ck"><input type="checkbox" name="mail" checked> <span>Email ${esc(name)} this answer<small>Your note goes in the email</small></span></label><p class="er" role="alert"></p>
      <div class="bt"><button type="submit" class="btn ${yes ? "btn-forest" : "btn-primary"} btn-sm">${yes ? "Approve" : "Decline"}</button><button type="button" class="btn btn-ghost btn-sm" data-x>Never mind</button></div></form>`);
    d.querySelector("form").onsubmit = ev => { ev.preventDefault(); const f = ev.target; go(f.querySelector("[type=submit]"), () => call({ action: "calAnswer", id: r.id, kind: r.kind, yes, notify: f.elements.mail.checked, note: f.elements.note.value.trim() }), x => x.message); };
  }

  /* ---------- Dialogs ---------- */
  const dlg = document.createElement("dialog"); dlg.className = "cd"; document.body.appendChild(dlg);
  dlg.addEventListener("click", ev => { if (ev.target === dlg && !dlg.querySelector("form") || ev.target.closest("[data-x]")) dlg.close(); });
  function dialog(html, i, img) {
    dlg.innerHTML = `<div class="cd-x"><button type="button" data-x aria-label="Close">×</button></div>${img ? `<img class="cd-img" src="${esc(img)}" alt="">` : ""}<div class="cd-in" style="${i ? color(i) : ""}">${html}</div>`;
    if (!dlg.open) dlg.showModal(); dlg.scrollTop = 0; return dlg;
  }
  // Run something that saves: the button waits, then everything it might have changed is loaded again
  async function go(b, fn, msg, parts) {
    const was = b.innerHTML; b.disabled = true; b.innerHTML = `<span class="spinner"></span> One moment…`;
    try { const r = await fn(); dlg.close(); toast(msg(r)); refresh(parts); }
    catch (e) { b.disabled = false; b.innerHTML = was; const er = dlg.querySelector(".er"); if (er) er.textContent = String(e.message).replace(/\.?$/, "."); }
  }
  function refresh(parts) { (parts || ["pub", "house", "mine"]).forEach(p => { if (p === "pub" || p === "house" && house() || p !== "house" && signed()) load(p); }); }
  function sure(title, text, yes, fn, msg) {
    const d = dialog(`<h2>${title}</h2><p>${text}</p><p class="er" role="alert"></p><div class="bt"><button type="button" class="btn btn-primary btn-sm" id="cYes">${yes}</button><button type="button" class="btn btn-ghost btn-sm" data-x>Never mind</button></div>`);
    d.querySelector("#cYes").onclick = ev => go(ev.currentTarget, fn, msg);
  }
  let tt = null;
  function toast(text, undo, stay) {
    const t = $("#calToast"); clearTimeout(tt); if (!text) { t.hidden = true; return; }
    t.textContent = text; t.hidden = false; if (undo) { const b = document.createElement("button"); b.type = "button"; b.textContent = "Undo"; b.onclick = undo; t.append(b); }
    if (!stay) tt = setTimeout(() => { t.hidden = true; }, undo ? 9000 : 6000);
  }

  function shareLink(i) { return H.eventUrl(i.e); }
  async function share(i, b) {
    const url = shareLink(i), text = i.title + " · " + short(i.a) + (i.time ? ", " + i.time : "") + " at Heirloom";
    if (navigator.share && phone()) { try { await navigator.share({ title: i.title, text, url }); } catch (e) { /* they closed it */ } return; }
    try { await navigator.clipboard.writeText(url); b.textContent = "Link copied!"; } catch (e) { prompt("Copy this link:", url); }
    setTimeout(() => { b.textContent = "Copy link"; }, 2200);
  }
  const details = {};
  function detail(i) {
    const e = i.e, pub = !i.residents && !i.pend && i.k !== "chore", ours = pub && ["", "heirloom", "community", undefined].includes(e.source), f = [`🗓️ ${i.span ? `${long(i.a)} to ${long(i.z)}` : long(i.a)}${i.time && !i.span ? ", " + esc(i.time) : i.said ? ", " + esc(i.said) : i.allDay && !i.span && i.k !== "birthday" ? ", all day" : ""}`];
    if (i.repeats) f.push("🔁 " + esc(i.repeats)); if (i.loc) f.push("📍 " + esc(e.address && e.address !== C.ADDRESS && e.address !== i.loc ? i.loc + " · " + e.address : i.loc));
    if (i.k === "chore") f.push("👤 " + esc(i.who || (i.layer === "mine" ? "You" : "Nobody yet"))); else if (i.residents && e.by) f.push("👤 Added by " + esc(e.by)); else if (i.pend && e.by) f.push("👤 From " + esc(e.by));
    if (ours && e.cost) f.push("💵 " + esc(e.cost)); if (e.note && i.k !== "chore") f.push("📌 " + esc(e.note));
    const desc = String(e.description || "").trim(), link = safeUrl(e.link), img = pub ? e.image || H.matchImage(e.title + " " + desc, null, null, e.title) : "";
    const a = [acts(i, true)];
    if (pub || i.residents && i.k === "form") { if (link) a.push(`<a class="btn btn-outline btn-sm" href="${esc(link)}" target="_blank" rel="noopener">${esc(H.buttonLabel(e.linkLabel))} ↗</a>`); }
    if (i.layer === "church" && /supper church/i.test(i.title) && !i.past) a.push(`<a class="btn btn-primary btn-sm" href="${me.church ? "church.html" : "sunday.html"}#sun-${i.a}">Bring something</a>`);
    if (!i.past && !i.pend && i.k !== "stay" && i.k !== "birthday") a.push(`<a class="btn btn-ghost btn-sm" href="${esc(H.addToGoogleLink({ title: i.title, start: i.start, end: i.end, allDay: i.allDay, location: i.loc, address: e.address, description: desc }))}" target="_blank" rel="noopener">+ My own calendar</a>`);
    if (pub) a.push(`<a class="btn btn-ghost btn-sm" href="${esc(H.directionsLink(e))}" target="_blank" rel="noopener">Directions</a>`, `<button type="button" class="btn btn-ghost btn-sm" id="cShare">${phone() && navigator.share ? "Share" : "Copy link"}</button>`, `<button type="button" class="btn btn-ghost btn-sm" id="cQr">QR code</button>`, `<a class="btn btn-ghost btn-sm" href="${esc(shareLink(i))}" target="_blank" rel="noopener">Event page ↗</a>`);
    const why = i.k === "import" && admin() ? "This comes in by itself from the partner, so its time and details change on their side." : i.move ? "Tip: on a computer you can drag this to another day." : i.repeats && i.k === "cal" && admin() ? "This repeats and was added in Google Calendar, so its time and dates change there." : "";
    const d = dialog(`<h2>${esc(i.title)}</h2><p><span class="tg">${L[i.layer][0]}</span>${tags(i)}</p><div class="facts">${f.map(x => `<div>${x}</div>`).join("")}</div>${desc ? `<p class="desc2">${esc(desc)}</p>` : ""}<div class="pop-details" id="cMore" style="margin-top:12px"></div><p class="er" role="alert"></p><div class="bt">${a.join("")}</div>${why ? `<p class="hint">${why}</p>` : ""}<div id="cKit"></div>`, i, img);
    const s = d.querySelector("#cShare"); if (s) s.onclick = () => share(i, s);
    const q = d.querySelector("#cQr"); if (q) q.onclick = () => HLQr.open({ url: shareLink(i), title: i.title }).catch(x => toast(x.message));
    if (pub && !i.past && window.HLFlyer) { const p = D.partners.find(x => x.slug === e.source); d.querySelector("#cKit").appendChild(HLFlyer.buttons(async () => Object.assign({}, e, { start: i.start, end: i.end, image: img, partnerName: p ? p.name || p.label : "" }))); }
    const box = d.querySelector("#cMore"), dk = pub && e.hasDetails && (e.ref || e.detailsKey);
    if (e.details) box.innerHTML = H.sanitize(e.details);
    else if (dk && details[dk] != null) box.innerHTML = H.sanitize(details[dk]);
    else if (dk && !DEMO) { box.innerHTML = `<p class="loading">Loading details…</p>`; fetch(C.API_URL + "?action=details&id=" + encodeURIComponent(dk)).then(r => r.json()).then(x => { details[dk] = x.ok ? x.html : ""; box.innerHTML = H.sanitize(details[dk]); }).catch(() => { box.innerHTML = ""; }); }
  }
  async function guests(i) {
    const head = `<h2>${admin() || i.host ? "Guest list" : "Who's coming"}</h2><p>${esc(i.title)} · ${short(i.a)}</p>`; dialog(head + `<p class="ld"><span class="spinner"></span>Loading…</p>`, i);
    try {
      const r = await call({ action: "calGuestsGet", id: i.rsvp.id, date: i.rsvp.date });
      const said = r.full && r.guests.some(g => (g.answers || []).length);
      dialog(head + `<p><b>${r.going} going</b></p>${(r.totals || []).map(t => `<p class="qt"><b>${esc(t.q)}</b><br>${t.items ? t.items.map(x => `${esc(x.a)}: <b>${x.n}</b>`).concat(t.none ? [`No answer yet: <b>${t.none}</b>`] : []).join(" · ") : `<b>${t.sum}</b>`}</p>`).join("")}${r.guests.length ? `<table class="gl"><tr><th>Name</th><th>People</th>${r.full ? `<th>Email</th>${said ? "<th>Answers</th>" : ""}<th>Note</th>` : ""}</tr>${r.guests.map(g => `<tr><td>${esc(g.name)}${g.waitlist ? " (waitlist)" : ""}</td><td data-l="People: ">${g.people}</td>${r.full ? `<td>${esc(g.email)}</td>${said ? `<td>${(g.answers || []).map(x => `${esc(x.q)} <b>${esc(x.a)}</b>`).join("<br>")}</td>` : ""}<td${g.note ? ` data-l="Note: "` : ""}>${esc(g.note)}</td>` : ""}</tr>`).join("")}</table>` : ""}<div class="bt">${bt("open", i, "Back to event")}</div>`, i);
    } catch (e) { dialog(head + `<p class="er">${esc(e.message)}.</p>`, i); }
  }
  function rsvp(i) {
    const g = i.going, e = i.e, asks = (g && g.questions) || e.questions || [], full = !g && e.spotsLeft === 0, m = read("heirloom-me") || {}, val = (n, v, l, t, x) => `<label class="fl">${l}<input name="${n}" type="${t}" value="${esc(v)}"${x || ""}></label>`;
    const d = dialog(`<h2>${g ? "Change my RSVP" : full ? "Join the waitlist" : "RSVP"}</h2><p>${esc(i.title)} · ${short(i.a)}${i.time ? ", " + esc(i.time) : ""}</p><form novalidate>${val("name", g ? g.name : me.name || m.name || "", "Your name", "text", ' autocomplete="name"')}${val("email", g ? g.email : signed() ? me.email || session.email || "" : "", "Email", "email", g || signed() ? " readonly" : ' autocomplete="email"')}
      ${val("people", g ? g.people : 1, "How many people, including you?", "number", ' min="1" max="20"')}${H.qFields(asks, g && g.answers)}<label class="fl">Anything we should know? (optional)<textarea name="note" rows="2" maxlength="500">${esc(g ? g.note : "")}</textarea></label><p class="er" role="alert"></p>
      <div class="bt"><button type="submit" class="btn btn-primary btn-sm">${g ? "Save" : full ? "Add me to the waitlist" : "Count me in"}</button>${g ? bt("leave", i, "Can't make it") : ""}</div></form>`, i);
    d.querySelector("form").onsubmit = ev => { ev.preventDefault(); const f = ev.target.elements, name = f.name.value.trim(), email = f.email.value.trim(), er = d.querySelector(".er");
      if (!name) { er.textContent = "Please add your name."; return; } if (!/^\S+@\S+\.\S+$/.test(email)) { er.textContent = "Please add your email."; return; }
      const q = H.qRead(ev.target, asks); if (q.missing) { er.textContent = "Please answer “" + q.ask + "”"; q.missing.focus(); return; }
      go(ev.target.querySelector("[type=submit]"), () => call({ action: "rsvp", eventId: i.rsvp.id, date: i.rsvp.date, name, email, people: +f.people.value || 1, note: f.note.value.trim(), answers: q.answers }), r => r.status === "Waitlist" ? "You're on the waitlist. We'll email you if a spot opens up." : g ? "RSVP saved." : "You're on the list! We emailed you a confirmation."); };
  }
  const leave = (rid, title) => sure("Can't make it?", `We'll take you off the list for “${esc(title)}”.`, "Take me off", () => call({ action: "calLeave", rid }), r => r.message || "You're off the list.");
  function layersDlg() {
    dialog(`<h2>What shows on your calendar</h2><p>Tick what you want to see in List, Week and Month. This device remembers.</p>${allowed().map(k => `<label class="ck ly"><input type="checkbox" data-layer="${k}"${isOn(k) ? " checked" : ""}><i style="--c:${L[k][1]}"></i><span>${L[k][0]}<small>${L[k][2]}</small></span></label>`).join("")}<div class="bt"><button type="button" class="btn btn-forest btn-sm" data-x>Done</button></div>`);
  }
  function dayDlg(d) { dialog(`<h2>${long(d)}</h2><div style="margin-top:12px">${onDay(d).map(i => row(i)).join("")}</div>${house() && d >= TODAY ? `<div class="bt"><button type="button" class="btn btn-outline btn-sm" data-add="${d}">+ Add on ${short(d)}</button></div>` : ""}`); }

  /* ---------- Quick add ---------- */
  function quick(o) {
    if (!house()) { location.href = from("submit.html"); return; }
    if (dlg.open) dlg.close();
    HLQuick.open(Object.assign({ onClose: unpick, onSaved: (msg, day, kind) => {
      const k = kind === "stay" ? "stays" : kind === "venue" ? "venues" : "residents"; if (!isOn(k)) setLayer(k, true); // so they can see what they just added
      if (view !== "list") cur = sel = day; else if (day > through) through = day;
      toast(msg); refresh(kind === "event" ? ["house", "mine"] : ["house"]); draw();
    } }, o));
  }

  /* ---------- Moving to another day ---------- */
  function askMove(i, to) {
    if (!i || to === i.a) return;
    if (to < TODAY) return toast("That day has already passed.");
    const body = i.k === "stay" ? { action: "calMove", kind: "stay", id: i.e.stayId, to } : i.k === "form" ? { action: "calMove", kind: "form", id: i.ref, to } : { action: "calMove", kind: "cal", cal: i.cal, eventId: i.eventId, start: i.e.start, to };
    const n = i.rsvp ? i.e.going || 0 : 0;
    if (n) return confirmMove(i, to, body, n);
    if (i.k === "stay" || i.cal === "public" && !i.pend) return sure("Move it?", `“${esc(i.title)}” moves from ${short(i.a)} to <b>${short(to)}</b>.${i.cal === "public" ? " It's on the public calendar, so everyone sees the new day." : " The stay keeps the same number of nights."}`, "Move it", () => call(body), r => r.message);
    move(i, to, body);
  }
  function confirmMove(i, to, body, n) {
    const d = dialog(`<h2>Move it?</h2><p>“${esc(i.title)}” moves from ${short(i.a)} to <b>${short(to)}</b>. <b>${n} ${n === 1 ? "person has" : "people have"} RSVP'd</b>, and their RSVPs move with it.</p><label class="ck"><input type="checkbox" id="cTell" checked> <span>Email them about the new day</span></label><p class="er" role="alert"></p>
      <div class="bt"><button type="button" class="btn btn-primary btn-sm" id="cYes">Move it</button><button type="button" class="btn btn-ghost btn-sm" data-x>Never mind</button></div>`, i);
    d.querySelector("#cYes").onclick = ev => { const notify = d.querySelector("#cTell").checked; go(ev.currentTarget, () => call(Object.assign({}, body, { confirm: true, notify })), r => r.message); };
  }
  async function move(i, to, body) {
    toast("Moving “" + i.title + "”…", null, true);
    try {
      const r = await call(body), back = i.a;
      toast(r.message, back >= TODAY ? async () => { toast("Putting it back…", null, true); try { await call(Object.assign({}, body, { to: back }, body.start ? { start: moveIso(i, to) } : {})); toast("It's back on " + short(back) + "."); } catch (e) { toast(e.message + "."); } refresh(["house", "mine"]); } : null);
      refresh(["house", "mine"]);
    } catch (e) { if (e.r && e.r.confirm) { toast(""); return confirmMove(i, to, body, e.r.going); } toast(e.message + "."); }
  }
  const moveIso = (i, to) => { const p = H.parts(i.start); return at(to, H.pad(p.h) + ":" + H.pad(p.min)).toISOString(); };

  /* ---------- Mouse: click or drag across days to add, drag an event to move it ---------- */
  const viewEl = $("#calView"); let drag = null, swallow = false;
  const cell = ev => { const el = document.elementFromPoint(ev.clientX, ev.clientY), c = el && el.closest("#calView [data-d]"); return c || null; };
  const unpick = () => $$(".picking").forEach(x => x.classList.remove("picking"));
  function pick(a, z) { unpick(); $$("#calView [data-d]").forEach(x => { if (x.dataset.d >= a && x.dataset.d <= z) x.classList.add("picking"); }); }
  viewEl.addEventListener("pointerdown", ev => {
    if (ev.pointerType !== "mouse" || ev.button !== 0 || !house()) return;
    const c = ev.target.closest("[data-d]"), mv = ev.target.closest("[data-mv]"); if (!c || ev.target.closest(".pen")) return;
    if (mv) drag = { item: get(mv.dataset.mv), from: c.dataset.d, x: ev.clientX, y: ev.clientY };
    else if (!ev.target.closest("button, a, .ch, .wv") && c.dataset.d >= TODAY) { drag = { a: c.dataset.d, z: c.dataset.d, x: ev.clientX, y: ev.clientY, timed: c.dataset.time ? ev.clientY - c.getBoundingClientRect().top : null }; pick(drag.a, drag.a); ev.preventDefault(); }
  });
  window.addEventListener("pointermove", ev => {
    if (!drag) return; const c = cell(ev);
    if (drag.item) {
      if (!drag.ghost) { if (Math.hypot(ev.clientX - drag.x, ev.clientY - drag.y) < 6) return; drag.ghost = document.createElement("div"); drag.ghost.className = "ghost"; document.body.appendChild(drag.ghost); document.body.classList.add("dragging"); }
      drag.to = c ? add(drag.item.a, diff(drag.from, c.dataset.d)) : null;
      drag.ghost.style.left = ev.clientX + 12 + "px"; drag.ghost.style.top = ev.clientY + 10 + "px"; drag.ghost.textContent = drag.item.title + (drag.to ? " → " + short(drag.to) : "");
      if (drag.to) pick(drag.to, add(drag.to, diff(drag.item.a, drag.item.z))); else unpick();
    } else if (c && c.dataset.d >= TODAY && c.dataset.d !== drag.z) { drag.z = c.dataset.d; drag.moved = true; pick(drag.a < drag.z ? drag.a : drag.z, drag.a < drag.z ? drag.z : drag.a); }
  });
  const stopDrag = () => { if (drag && drag.ghost) drag.ghost.remove(); document.body.classList.remove("dragging"); drag = null; };
  window.addEventListener("pointerup", ev => {
    if (!drag) return; const g = drag; stopDrag();
    if (g.item) { if (g.ghost) { swallow = true; setTimeout(() => { swallow = false; }, 0); unpick(); askMove(g.item, g.to || g.item.a); } return; }
    const a = g.a < g.z ? g.a : g.z, z = g.a < g.z ? g.z : g.a, o = { date: a, anchor: { x: ev.clientX, y: ev.clientY } };
    if (z > a) o.endDate = z; else if (g.timed !== null) { const m = Math.min(1380, H0 * 60 + Math.floor(g.timed / HR * 2) * 30); o.start = H.pad(Math.floor(m / 60)) + ":" + H.pad(m % 60); }
    quick(o);
  });
  window.addEventListener("keydown", ev => { if (ev.key === "Escape" && drag) { stopDrag(); unpick(); } });
  viewEl.addEventListener("click", ev => { if (swallow) { ev.stopPropagation(); ev.preventDefault(); } }, true);
  viewEl.addEventListener("dragstart", ev => ev.preventDefault());

  /* ---------- Everything else that's tapped ---------- */
  function setView(v) { view = v; pref.view = v; write(PREF(), pref); weekTop = null; draw(); }
  document.addEventListener("click", ev => {
    const t = ev.target.closest("button, [data-go]"); if (!t || !t.closest("main, dialog.cd")) return; const d = t.dataset;
    if (d.v) return setView(d.v); if (d.f) { filter = d.f; return draw(); }
    if (d.go !== undefined) { const n = +d.go; weekTop = null; if (!n) cur = sel = TODAY; else if (view === "week") cur = sel = add(cur, 7 * n); else { const [y, m] = cur.split("-").map(Number); cur = new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 10); sel = cur.slice(0, 7) === TODAY.slice(0, 7) ? TODAY : cur; } return draw(); }
    if (d.add) { const b = t.getBoundingClientRect(); return quick({ date: d.add, anchor: t.closest("dialog") ? null : { x: b.right, y: b.top + 40 } }); }
    if (d.sel) { sel = d.sel; return draw(); } if (d.more) return dayDlg(d.more);
    if (d.open) { const i = get(d.open); return i && detail(i); } if (d.guests) return guests(get(d.guests)); if (d.rsvp) return rsvp(get(d.rsvp));
    if (d.leave) { const i = get(d.leave); return leave(i.going.rid, i.title); } if (d.leaveid) { const g = D.mine.going.find(x => x.rid === d.leaveid); return leave(g.rid, g.title); }
    if (d.rev) return review(d.rev, +d.n);
    if (d.tog) { setLayer(d.tog, !isOn(d.tog)); draw(); const b = $(`[data-tog="${d.tog}"]`); return b && b.focus({ preventScroll: true }); }
    if (t.id === "cLayers") return layersDlg(); if (t.id === "cAdd") return quick({ date: view === "list" || sel < TODAY || cur < TODAY && view === "week" ? TODAY : sel });
    if (t.id === "cRetry") return Object.keys(NAMES).filter(p => state[p] === "failed").forEach(p => load(p));
    if (t.id === "lMore") { through = add(through, 14); return draw(); }
  });
  document.addEventListener("change", ev => {
    if (ev.target.dataset.layer) { setLayer(ev.target.dataset.layer, ev.target.checked); draw(); }
    if (ev.target.id === "lThru" && ev.target.value >= TODAY) { through = ev.target.value; draw(); }
  });
  let wasPhone = phone(); window.addEventListener("resize", () => { if (phone() !== wasPhone) { wasPhone = phone(); draw(); } });

  // calendar.html?event=<id> opens that event once it's loaded
  let linked = !QS.get("event");
  function openLink() {
    if (linked) return; const id = QS.get("event"), hit = items.filter(i => i.ref === id || i.eventId === id), i = hit.find(x => !x.past) || hit[0];
    if (i) { linked = true; cur = sel = i.a; draw(); detail(i); }
  }

  /* ---------- Preview mode ---------- */
  let DM = null;
  function demo(b) {
    const iso = (n, h) => at(add(TODAY, n), h).toISOString(), ok = o => Object.assign({ ok: true }, o);
    if (!DM) {
      const ev = (id, title, n, h1, h2, o) => Object.assign({ id: "r" + id + "_1", eventId: id, title, start: iso(n, h1), end: iso(n, h2), allDay: false, location: "", kind: "cal", residents: true, canEdit: me.admin }, o), all = (id, title, n, m, o) => Object.assign(ev(id, title, n, "00:00", "00:00", o), { end: iso(m, "00:00"), allDay: true });
      DM = { n: 0, pub: H.sampleEvents().map(e => Object.assign({}, e, { start: e.start.toISOString(), end: e.end.toISOString(), ref: e.eventId || "", going: e.rsvp ? 4 : 0 })), house: [
        ev("hm", "House Meeting", 6, "18:45", "20:00", { location: "Main House" }), ev("gn", "Residents' Game Night", 3, "19:00", "22:00", { kind: "form", ref: "EV-gn", by: "Sam Ortiz", location: "Main House", rsvp: true, occurrence: add(TODAY, 3), going: 3, spotsLeft: null, canEdit: true }), ev("gp", "Garden planning", 9, "18:00", "19:30", { kind: "form", ref: "EV-gp", by: "Kim Park", location: "Garden", canEdit: true }),
        ev("bn", "Band practice", 2, "18:30", "20:00", { recurring: "Repeats" }), all("s1", "Room 2: Priya & Dev", 1, 6, { kind: "stay", stayId: "ST-1", canEdit: true }), all("s2", "Rooms 1 & 3: Chen family", 8, 13, { kind: "stay", stayId: "ST-2", sabbath: true, canEdit: true }), all("b1", "🎂 Kim's birthday", 10, 11, { kind: "birthday" }),
        ev("v1", "Yurt: Book club", 4, "19:00", "21:00", { kind: "venue", schedule: true, location: "Yurt" })] };
      DM.review = [{ kind: "new", id: "EV-k", title: "Knit & Sip on the Porch", date: add(TODAY, 12), when: short(add(TODAY, 12)) + ", 6–8pm", location: "Farmhouse", calendars: "Public", by: "Sue Miller", description: "Bring a project and a mug." }, { kind: "held", why: "new", key: "cal:public:bd", eventId: "bd", title: "Barn Dance", by: "pat@example.com", location: "Barn", start: iso(6, "18:00"), date: add(TODAY, 6), when: short(add(TODAY, 6)) }, { kind: "held", why: "room", key: "cal:public:x", eventId: "x", title: "Rooms 1 & 4: Taylor family", start: iso(15, "00:00"), date: add(TODAY, 15), when: long(add(TODAY, 15)) }];
      DM.pending = [{ ref: "EV-k", title: "Knit & Sip on the Porch", start: iso(12, "18:00"), end: iso(12, "20:00"), allDay: false, location: "Farmhouse", residents: false, by: "Sue Miller", description: "Bring a project and a mug." }, { ref: "bd_1", held: true, eventId: "bd", title: "Barn Dance", start: iso(6, "18:00"), end: iso(6, "21:00"), allDay: false, location: "Barn", residents: false, by: "pat@example.com", description: "" }];
    }
    const later = r => new Promise((res, rej) => setTimeout(() => { if (r.ok) return res(JSON.parse(JSON.stringify(r))); const e = new Error(r.error); e.r = r; rej(e); }, 350)), a = b.action, quickList = { places: C.LOCATIONS, venues: ["Yurt", "Event Barn (Autoshop)", "Garden"], rooms: ["1", "2", "3"] };
    if (a === "events") return ok({ events: DM.pub, partners: C.PARTNERS });
    if (QS.get("fail") === a) return later({ ok: false, error: "Something went wrong on our end" });
    if (a === "calHouseLoad") return later(ok({ items: DM.house, quick: quickList })); if (a === "calQuickGet") return later(ok({ quick: quickList }));
    if (a === "calMineLoad") return later(ok({ me: Object.assign({ email: "you@example.com", name: "Robin Example" }, me), hosting: house() ? [{ id: "EV-gn", title: "Residents' Game Night", date: add(TODAY, 3), when: short(add(TODAY, 3)) + ", 7–10pm", status: "Published", calendars: "Residents", location: "Main House", rsvp: true, going: 3, editUrl: "submit.html?edit=EV-gn", guestsUrl: "" }] : [],
      going: [{ rid: "R1", id: "EV-demo-painting", date: (DM.pub.find(e => e.eventId === "EV-demo-painting") || {}).occurrence, title: "Painting in the Farmhouse", people: 2, status: "Going", note: "", questions: (DM.pub.find(e => e.eventId === "EV-demo-painting") || {}).questions, answers: [{ q: "Which parts are you coming to?", a: "Just the painting" }], name: "Robin Example", email: "you@example.com" }], pending: me.admin ? DM.pending : me.resident ? DM.pending.filter(e => e.held).map(e => ({ ...e, by: "" })) : [], review: me.admin ? DM.review : [] }));
    if (a === "calChoresLoad") return later(ok({ items: [0, 7, 14, 21].flatMap(n => [{ id: "c1" + n, title: "AM animal chores", date: add(TODAY, n + 2), start: "09:00", end: "10:00", time: "9–10am", mine: true, who: "You" }].concat(house() ? [{ id: "c2" + n, title: "Milking", date: add(TODAY, n + 1), start: "08:00", end: "08:30", time: "8–8:30am", who: "Jo", need: n === 7 }, { id: "c3" + n, title: "Kitchen duty", date: add(TODAY, n + 3), start: "", end: "", time: "after dinner", who: "Kim" }] : [])) }));
    if (a === "calGuestsGet") return later(ok({ full: admin(), going: 3, totals: admin() ? [{ q: "Which parts are you coming to?", items: [{ a: "Painting and supper", n: 2 }, { a: "Just the painting", n: 0 }, { a: "Just the supper", n: 0 }], none: 1 }, { q: "How many kids?", sum: 1 }] : [],
      guests: [{ name: "Kim Park", people: 1, email: "kim@example.com", note: "", answers: [] }, { name: "Jo Hale", people: 2, email: "jo@example.com", note: "Bringing chips", answers: [{ q: "Which parts are you coming to?", a: "Painting and supper" }, { q: "Any food allergies?", a: "Peanuts" }, { q: "How many kids?", a: "1" }] }] }));
    if (a === "calQuick") { const id = "q" + (++DM.n), s = b.allDay ? at(b.date) : at(b.date, b.startTime), n = b.allDay ? at(add(b.endDate || b.date, 1)) : at(b.date, b.endTime || b.startTime);
      DM.house.push({ id: "r" + id + "_1", eventId: id, ref: "EV-" + id, title: b.title, start: s.toISOString(), end: n.toISOString(), allDay: b.allDay, location: b.location, description: b.description, kind: "form", by: "Robin", residents: true, canEdit: true }); return later(ok({ message: "It's on the residents' calendar." })); }
    if (a === "staySave") { if (b.rooms.includes("2") && !b.id) return later({ ok: false, error: "Room 2 is taken then (Priya & Dev)" }); const id = "st" + (++DM.n); DM.house.push({ id: "r" + id + "_1", eventId: id, stayId: id, title: "Room " + b.rooms.join(" & ") + ": " + b.guest, start: at(b.checkin).toISOString(), end: at(add(b.checkout, 1)).toISOString(), allDay: true, kind: "stay", residents: true, canEdit: true }); return later(ok({ message: "Booked. It's on the residents' calendar." })); }
    if (a === "venueSave") { if (!b.confirm) return later({ ok: false, clash: true, blocks: [], headsUp: [{ venue: b.venues[0], title: "Seed swap", when: "that day, 10am–12pm" }], error: "Heads-up" }); const id = "vn" + (++DM.n); DM.house.push({ id: "v" + id, title: b.venues.join(" + ") + ": " + b.what, start: at(b.date, b.start).toISOString(), end: at(b.date, b.end).toISOString(), kind: "venue", schedule: true, residents: true, canEdit: true }); return later(ok({ message: "Reserved. It's on the venue schedule only." })); }
    if (a === "calMove") { const e = DM.house.concat(DM.pub).find(x => b.kind === "stay" ? x.stayId === b.id : b.kind === "form" ? x.ref === b.id : x.eventId === b.eventId || gid(x.id) === b.eventId); if (e) { const s = new Date(e.start), n = diff(H.dayKey(s), b.to) * DAY; e.start = new Date(+s + n).toISOString(); e.end = new Date(+new Date(e.end) + n).toISOString(); if (e.occurrence) e.occurrence = b.to; } return later(ok({ message: "Moved to " + long(b.to) + "." })); }
    if (a === "calAnswer") { DM.review = DM.review.filter(x => x.id !== b.id); DM.pending = []; return later(ok({ message: b.yes ? "It's on the calendar" + (b.notify ? " and we emailed Sue." : ".") : "Declined." })); }
    return later(ok({ status: "Going", message: "(Preview: nothing was saved.)" }));
  }
  if (DEMO) { window.HLQuickDemo = demo; $("#demoBanner").hidden = false; if (window.HLNav) setTimeout(() => { /* the menu needs a real sign-in */ }, 0); }
  $("#footLine").textContent = `${C.ADDRESS} · ${C.EMAIL}`;
  start();
})();
