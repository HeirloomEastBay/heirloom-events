/* Heirloom Activities — Guest rooms: overnight stays in the guest rooms.
   Tonight (a card per room), a timeline of the rooms across the coming weeks,
   upcoming and past stays. Residents and admins can add stays; whoever booked
   a stay (or an admin) can change or cancel it. Used on stays.html and on the
   Admin page: HLStays.mount(element) */
(function () {
  const C = window.HEIRLOOM;
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const DEMO = !C.API_URL;
  const DAY = 86400000;
  const p2 = n => String(n).padStart(2, "0");
  const ymd = d => d.getUTCFullYear() + "-" + p2(d.getUTCMonth() + 1) + "-" + p2(d.getUTCDate());
  const parse = s => { const [y, m, d] = s.split("-").map(Number); return new Date(Date.UTC(y, m - 1, d)); };
  const add = (s, n) => ymd(new Date(+parse(s) + n * DAY));
  const diff = (a, b) => Math.round((parse(b) - parse(a)) / DAY);
  const fmt = (s, o) => parse(s).toLocaleDateString("en-US", Object.assign({ timeZone: "UTC" }, o));
  const short = s => fmt(s, { weekday: "short", month: "short", day: "numeric" });
  const t12 = hm => { if (!hm) return ""; const [h, m] = hm.split(":").map(Number); return ((h % 12) || 12) + (m ? ":" + p2(m) : "") + (h < 12 ? "am" : "pm"); };
  const nightsTxt = s => { const n = diff(s.checkin, s.checkout); return n <= 0 ? "Day visit" : n + " night" + (n === 1 ? "" : "s"); };
  const live = s => /^(Booked|Blocked)$/.test(s.status);
  const leaf = s => s.badge || s.sabbath ? "🌿 " : ""; // Sabbath 365 stay, or a guest with the Sabbath 365 badge
  const roomsTxt = rooms => (rooms.length === 1 ? "Room " : "Rooms ") + rooms.join(rooms.length === 2 ? " & " : ", ");
  const nightsOf = s => { const n = diff(s.checkin, s.checkout); if (n <= 0) return [s.checkin]; const o = []; for (let i = 0; i < n; i++) o.push(add(s.checkin, i)); return o; };

  let root, D, start, view = "up", q = "", dlg, linked = false;
  const SPAN = () => (window.innerWidth < 640 ? 14 : 28);

  function token() { try { return (JSON.parse(localStorage.getItem("heirloom-session") || "null") || {}).token; } catch (e) { return ""; } }
  async function call(body) {
    if (DEMO) return demo(body);
    const res = await fetch(C.API_URL, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(Object.assign({ token: token() }, body)) });
    const r = await res.json();
    if (!r.ok) { const e = new Error(r.error || "Something went wrong"); e.signedOut = r.signedOut; e.notAllowed = r.notAllowed; throw e; }
    return r;
  }

  // The last list we got, so the page shows right away next time (per signed-in person)
  const CACHE = "heirloom-stays-v1";
  function cached() { try { const c = JSON.parse(localStorage.getItem(CACHE) || "null"); return c && c.token === token() ? c.D : null; } catch (e) { return null; } }
  function keep(d) { try { localStorage.setItem(CACHE, JSON.stringify({ token: token(), D: d })); } catch (e) { /* fine */ } }
  const busy = () => dlg && dlg.open;

  async function mount(el, opts) {
    root = el; opts = opts || {};
    const c = DEMO ? null : cached();
    if (c) { D = c; start = start || add(D.today, -2); draw(); }
    else root.innerHTML = `<p class="st-load">Loading the guest rooms…</p>`;
    try {
      // 1) What's saved in the Guest stays tab (quick)
      const fresh = await call({ action: "staysGet" });
      if (root !== el) return;
      D = fresh; keep(D);
      if (window.HLNav) HLNav.setRoles({ email: D.email, admin: !!D.admin, resident: true });
      start = start || add(D.today, -2);
      if (!busy()) draw();
      // From the Calendar page: stays.html?stay=ST-… opens that stay
      const want = new URLSearchParams(location.search).get("stay"), hit = want && !linked && D.stays.find(s => s.id === want);
      if (hit && !busy()) { linked = true; details(hit); }
      // 2) Then check the residents' calendar for upcoming stays added or changed there
      call({ action: "staysSync", refresh: !!opts.refresh }).then(r => {
        if (!r.changed || !r.stays || root !== el) return;
        D = r; keep(D);
        if (!busy() && root.isConnected) draw();
      }).catch(() => { /* the saved list is fine */ });
    } catch (err) {
      if (c) return; // keep showing the saved list
      root.innerHTML = err.signedOut ? `<div class="empty"><h2>Please log in</h2><p>We'll email you a code, then bring you back here.</p><p style="margin-top:12px"><a class="btn btn-primary" href="mine.html?next=stays">Log in</a></p></div>`
        : `<div class="empty"><h2>${err.notAllowed ? "Just for residents" : "We couldn't load the guest rooms"}</h2><p>${esc(err.message)}.</p>${err.notAllowed ? "" : `<p style="margin-top:12px"><button class="btn btn-primary" id="stRetry">Try again</button></p>`}</div>`;
      const r = root.querySelector("#stRetry"); if (r) r.onclick = () => mount(root, opts);
    }
  }

  // Guest rooms a resident lives in: blocked with no end date (room → who lives there)
  const occ = r => (D.occupied || {})[r];
  const isOcc = r => occ(r) !== undefined;
  function staysIn(room, day) { return D.stays.filter(s => live(s) && s.rooms.includes(room) && nightsOf(s).includes(day)); }

  function draw(msg) {
    const today = D.today, span = SPAN(), end = add(start, span);
    const days = []; for (let i = 0; i < span; i++) days.push(add(start, i));
    // Tonight
    const tonight = D.rooms.map(room => {
      if (isOcc(room)) return `<${D.admin ? `button type="button" data-occ="${esc(room)}"` : "div"} class="st-room full blocked occ"><span class="st-rn">Room ${esc(room)}</span><b>Occupied</b>
          <span>${occ(room) ? esc(occ(room)) + " lives here" : "A resident lives here"}${D.admin ? " · tap to change" : ""}</span></${D.admin ? "button" : "div"}>`;
      const s = staysIn(room, today)[0], leaving = D.stays.filter(x => live(x) && x.rooms.includes(room) && x.checkout === today && diff(x.checkin, x.checkout) > 0)[0];
      const next = !s && D.stays.filter(x => live(x) && x.rooms.includes(room) && x.checkin > today).sort((a, b) => a.checkin.localeCompare(b.checkin))[0];
      if (s) return `<button type="button" class="st-room full${s.status === "Blocked" ? " blocked" : ""}" data-stay="${esc(s.id)}">
          <span class="st-rn">Room ${esc(room)}</span><b>${esc(s.status === "Blocked" ? "Blocked" : leaf(s) + s.guest)}</b>
          <span>${s.purpose ? esc(s.purpose) + " · " : ""}${s.checkout === today ? "leaves today" : "until " + esc(short(s.checkout))}</span></button>`;
      return `<button type="button" class="st-room open" data-new="${esc(room)}"><span class="st-rn">Room ${esc(room)}</span><b>Open tonight</b>
          <span>${leaving ? esc(leaving.guest) + " leaves today" : next ? "Next: " + esc(next.guest || "Blocked") + ", " + esc(short(next.checkin)) : "Nothing booked ahead"}</span></button>`;
    }).join("");
    // Timeline
    const W = 100 / span;
    const head = days.map(d => { const dt = parse(d), wk = dt.getUTCDay(); return `<div class="st-d${d === today ? " today" : ""}${wk === 0 || wk === 6 ? " wknd" : ""}">
      <span>${fmt(d, { weekday: "narrow" })}</span><b>${dt.getUTCDate()}</b>${dt.getUTCDate() === 1 || d === start ? `<i>${fmt(d, { month: "short" })}</i>` : ""}</div>`; }).join("");
    const rows = D.rooms.map(room => {
      if (isOcc(room)) return `<div class="st-row"><div class="st-rl">Room ${esc(room)}</div><div class="st-track"><div class="st-occbar">Occupied${occ(room) ? " · " + esc(occ(room)) + " lives here" : ""}</div></div></div>`;
      const bars = D.stays.filter(s => live(s) && s.rooms.includes(room) && s.checkout >= start && s.checkin < end).map(s => {
        const n = Math.max(0, diff(s.checkin, s.checkout));
        let a = diff(start, s.checkin) + (n ? .5 : .1), b = n ? a + n : a + .8;
        const cutL = a < 0, cutR = b > span;
        a = Math.max(0, a); b = Math.min(span, b);
        if (b <= a) return "";
        return `<button type="button" class="st-bar${s.status === "Blocked" ? " blocked" : ""}${s.canEdit ? " own" : ""}${cutL ? " cutl" : ""}${cutR ? " cutr" : ""}" data-stay="${esc(s.id)}"
          style="left:${a * W}%;width:${(b - a) * W}%" title="${esc((s.status === "Blocked" ? "Blocked" : s.guest) + (s.purpose ? " (" + s.purpose + ")" : "") + " · " + short(s.checkin) + " → " + short(s.checkout))}">
          ${esc(s.status === "Blocked" ? "Blocked" + (s.purpose ? " · " + s.purpose : "") : leaf(s) + s.guest + (s.purpose ? " (" + s.purpose + ")" : ""))}</button>`;
      }).join("");
      const cells = days.map(d => `<button type="button" class="st-c${d === today ? " today" : ""}" data-new="${esc(room)}" data-day="${d}" aria-label="Add a stay in Room ${esc(room)} on ${esc(short(d))}"></button>`).join("");
      return `<div class="st-row"><div class="st-rl">Room ${esc(room)}</div><div class="st-track"><div class="st-cells" style="grid-template-columns:repeat(${span},1fr)">${cells}</div>${bars}</div></div>`;
    }).join("");
    // Lists
    const up = D.stays.filter(s => live(s) && s.checkout >= today);
    const past = D.stays.filter(s => s.checkout < today && live(s)).reverse();
    const off = D.stays.filter(s => !live(s) && s.status !== "Requested").reverse();
    const reqs = D.stays.filter(s => s.status === "Requested");
    const sab = D.sabbath;
    const list = (view === "up" ? up : view === "past" ? past : off).filter(s => !q || [s.guest, s.purpose, s.host, s.notes, roomsTxt(s.rooms)].join(" ").toLowerCase().includes(q.toLowerCase()));
    root.innerHTML = `
      ${msg ? `<p class="st-msg" role="status">${esc(msg)}</p>` : ""}
      ${sab ? `<div class="st-sab" role="status"><span class="st-sabn">🌿 <b>${sab.nights}</b> of ${sab.goal}</span><span>Sabbath 365 nights given in ${sab.year}</span><span class="st-meter" aria-hidden="true"><i style="width:${Math.min(100, sab.nights / sab.goal * 100)}%"></i></span></div>` : ""}
      ${reqs.length ? `<section class="st-reqs" aria-label="Sabbath 365 requests"><h3>Sabbath 365 requests · waiting for you</h3>${reqs.map(s => `<div class="st-req">
          <div><b>🌿 ${esc(s.guest)}</b><span>${esc(short(s.checkin))} → ${esc(short(s.checkout))} · ${esc(nightsTxt(s))}${s.guests ? " · " + s.guests + " " + (s.guests == 1 ? "person" : "people") : ""}</span>${s.notes ? `<span class="st-rnote">${esc(s.notes)}</span>` : ""}</div>
          <div class="st-reqb"><button type="button" class="dd-link" data-decline="${esc(s.id)}">Decline</button><button type="button" class="btn btn-forest btn-sm" data-confirm="${esc(s.id)}">Confirm…</button></div></div>`).join("")}</section>` : ""}
      <section class="st-tonight" aria-label="Tonight"><div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap"><h3>Tonight · ${esc(fmt(today, { weekday: "long", month: "long", day: "numeric" }))}</h3>${D.admin ? `<button type="button" class="btn btn-outline btn-sm" id="stManage">Manage rooms</button>` : ""}</div><div class="st-rooms">${tonight}</div></section>
      <section class="st-tl">
        <div class="st-bar-top">
          <div class="st-nav"><button type="button" class="st-arrow" data-move="-1" aria-label="Earlier">‹</button><button type="button" class="btn btn-outline btn-sm" data-move="0">Today</button><button type="button" class="st-arrow" data-move="1" aria-label="Later">›</button>
            <span class="st-range">${esc(fmt(start, { month: "short", day: "numeric" }))} – ${esc(fmt(add(end, -1), { month: "short", day: "numeric", year: "numeric" }))}</span></div>
          <button type="button" class="btn btn-primary btn-sm" data-new="">+ Add a stay</button>
        </div>
        <div class="st-grid"><div class="st-row st-headrow"><div class="st-rl"></div><div class="st-days" style="grid-template-columns:repeat(${span},1fr)">${head}</div></div>${rows}</div>
        <p class="st-hint">Tap an empty day to add a stay there, or a name to see the stay. Check-in ${esc(D.checkinTime)} · check-out ${esc(D.checkoutTime)}.${D.admin ? ` <button type="button" class="dd-link" id="stOcc">A resident lives in a guest room?</button>` : ""}</p>
      </section>
      <section class="st-lists">
        <div class="st-ltop"><div class="mtabs" role="tablist">${[["up", "Upcoming", up.length], ["past", "Past stays", past.length], ["off", "Cancelled", off.length]].map(([k, l, n]) => `<button type="button" role="tab" data-view="${k}" aria-selected="${view === k}">${l}<span class="n">${n}</span></button>`).join("")}</div>
          <input type="search" id="stQ" placeholder="Search guests, notes, rooms" value="${esc(q)}" aria-label="Search stays"></div>
        ${list.length ? `<div class="st-list">${list.slice(0, 150).map(s => `<button type="button" class="st-item${live(s) ? "" : " off"}" data-stay="${esc(s.id)}">
            <span class="st-chips">${s.rooms.map(r => `<span>${esc(r)}</span>`).join("")}</span>
            <span class="st-who"><span class="st-line"><b>${esc(s.status === "Blocked" ? "Blocked" : leaf(s) + s.guest)}</b>${s.purpose ? ` <span>(${esc(s.purpose)})</span>` : ""}</span>
              <span class="st-sub">${esc(short(s.checkin))} → ${esc(short(s.checkout))} · ${esc(nightsTxt(s))}${s.guests ? " · " + s.guests + " " + (s.guests == 1 ? "person" : "people") : ""}${s.host ? " · host: " + esc(s.host) : ""}${!live(s) ? " · " + esc(s.status) : ""}</span></span>
          </button>`).join("")}</div>${list.length > 150 ? `<p class="st-hint">Showing 150. Search to find older stays.</p>` : ""}`
          : `<p class="st-empty">${q ? "No stays match that." : view === "up" ? "No upcoming stays." : view === "past" ? "No past stays yet." : "Nothing cancelled."}</p>`}
      </section>`;
    root.querySelectorAll("[data-occ]").forEach(b => b.onclick = () => occupy(b.dataset.occ));
    const mr = root.querySelector("#stManage"); if (mr) mr.onclick = () => manageRooms();
    const oc = root.querySelector("#stOcc"); if (oc) oc.onclick = () => occupy("");
    root.querySelectorAll("[data-move]").forEach(b => b.onclick = () => { const m = +b.dataset.move; start = m ? add(start, m * Math.round(SPAN() / 2)) : add(D.today, -2); draw(); });
    root.querySelectorAll("[data-new]").forEach(b => b.onclick = () => form(null, b.dataset.new, b.dataset.day));
    root.querySelectorAll("[data-stay]").forEach(b => b.onclick = () => details(D.stays.find(s => s.id === b.dataset.stay)));
    root.querySelectorAll("[data-view]").forEach(b => b.onclick = () => { view = b.dataset.view; draw(); });
    root.querySelectorAll("[data-confirm]").forEach(b => b.onclick = () => form(D.stays.find(s => s.id === b.dataset.confirm)));
    root.querySelectorAll("[data-decline]").forEach(b => b.onclick = () => decline(D.stays.find(s => s.id === b.dataset.decline)));
    const qi = root.querySelector("#stQ"); qi.oninput = () => { q = qi.value; const pos = qi.selectionStart; draw(); const n = root.querySelector("#stQ"); n.focus(); n.setSelectionRange(pos, pos); };
  }

  /* ---------- Dialogs ---------- */
  function openDlg(html) {
    if (!dlg) { dlg = document.createElement("dialog"); dlg.className = "dates-dlg st-dlg"; dlg.innerHTML = `<div class="dd-in"></div>`; document.body.appendChild(dlg); dlg.addEventListener("click", e => { if (e.target === dlg) dlg.close(); }); }
    dlg.firstElementChild.innerHTML = html; if (!dlg.open) dlg.showModal();
    dlg.querySelectorAll("[data-close]").forEach(b => b.onclick = () => dlg.close());
    return dlg.firstElementChild;
  }
  function details(s) {
    const box = openDlg(`<div class="dd-head"><div><h2>${esc(s.status === "Blocked" ? "Blocked" : s.guest)}</h2><p>${esc(roomsTxt(s.rooms))}${s.purpose ? " · " + esc(s.purpose) : ""}</p></div><button type="button" class="dd-x" data-close aria-label="Close">×</button></div>
      <dl class="st-dl">
        <dt>Check-in</dt><dd>${esc(fmt(s.checkin, { weekday: "long", month: "long", day: "numeric" }))}${s.arriving ? ", arriving ~" + esc(t12(s.arriving)) : ""}</dd>
        <dt>Check-out</dt><dd>${esc(fmt(s.checkout, { weekday: "long", month: "long", day: "numeric" }))}${s.leaving ? ", leaving ~" + esc(t12(s.leaving)) : ""}</dd>
        ${s.sabbath || s.badge ? `<dt>Sabbath 365</dt><dd>${s.sabbath ? "🌿 A Sabbath 365 stay (counts toward the year)" : ""}${s.badge ? (s.sabbath ? "<br>" : "") + "🌿 " + esc(s.guest.split(" ")[0]) + " has the Sabbath 365 badge" : ""}</dd>` : ""}
        <dt>Length</dt><dd>${esc(nightsTxt(s))}${s.guests ? " · " + s.guests + " " + (s.guests == 1 ? "person" : "people") : ""}</dd>
        ${s.host ? `<dt>Host</dt><dd>${esc(s.host)}</dd>` : ""}
        ${s.email || s.phone ? `<dt>Contact</dt><dd>${s.email ? `<a href="mailto:${esc(s.email)}">${esc(s.email)}</a>` : ""}${s.email && s.phone ? " · " : ""}${s.phone ? `<a href="tel:${esc(s.phone.replace(/[^\d+]/g, ""))}">${esc(s.phone)}</a>` : ""}</dd>` : ""}
        ${s.notes ? `<dt>Notes</dt><dd class="st-notes">${esc(s.notes)}</dd>` : ""}
        ${!live(s) ? `<dt>Status</dt><dd>${esc(s.status)}</dd>` : ""}
        ${s.bookedBy ? `<dt>Booked by</dt><dd>${esc(s.bookedBy)}${s.source === "Google Calendar" ? " (in Google Calendar)" : ""}</dd>` : ""}
      </dl>
      <div class="dd-btns">${s.canEdit && live(s) ? `<button class="dd-link" id="stCancel">Cancel this stay</button><button class="btn btn-outline btn-sm" id="stMove">Change room</button><button class="btn btn-forest btn-sm" id="stEdit">Edit</button>` : `<span class="st-hint" style="margin-right:auto">${live(s) ? "Only the person who booked it, or an admin, can change it." : ""}</span>`}<button class="btn btn-outline btn-sm" data-close>Close</button></div>`);
    const e = box.querySelector("#stEdit"); if (e) e.onclick = () => form(s);
    const mv = box.querySelector("#stMove"); if (mv) mv.onclick = () => moveRoom(s);
    const c = box.querySelector("#stCancel"); if (c) c.onclick = () => {
      const b2 = openDlg(`<h2>Cancel ${esc(s.status === "Blocked" ? "this block" : s.guest + "'s stay")}?</h2><p>${esc(roomsTxt(s.rooms))}, ${esc(short(s.checkin))} → ${esc(short(s.checkout))}. It comes off the residents' calendar. It stays in the Sheet under Cancelled.</p>
        <div class="dd-btns"><button class="btn btn-outline btn-sm" id="stNo">Keep it</button><button class="btn btn-primary btn-sm" id="stYes">Cancel the stay</button></div>`);
      b2.querySelector("#stNo").onclick = () => details(s);
      b2.querySelector("#stYes").onclick = async ev => { const b = ev.currentTarget; b.disabled = true; b.innerHTML = `<span class="spinner"></span>`;
        try { D = await call({ action: "stayCancel", id: s.id }); keep(D); dlg.close(); draw(D.message); } catch (err) { b.disabled = false; b.textContent = "Try again"; errMsg(b2, err); } };
    };
  }
  function errMsg(box, err) { let el = box.querySelector(".dd-err"); if (!el) { el = document.createElement("p"); el.className = "dd-err"; box.querySelector(".dd-btns").before(el); } el.textContent = err.message + "."; }

  function decline(s) {
    const box = openDlg(`<h2>Decline ${esc(s.guest.split(" ")[0])}'s dates?</h2><p>${esc(short(s.checkin))} → ${esc(short(s.checkout))}.</p>
      <label class="dd-chk"><input type="checkbox" id="stTell"> Email ${esc(s.guest.split(" ")[0])} that those dates won't work, with a link to pick others</label>
      <label class="dd-f">A note for them <span class="opt">(optional)</span><textarea id="stWhy" maxlength="1000" placeholder="We have a work week then. Could you come the week after?"></textarea></label>
      <div class="dd-btns"><button class="btn btn-outline btn-sm" data-close>Keep it</button><button class="btn btn-primary btn-sm" id="stYes">Decline</button></div>`);
    box.querySelector("#stYes").onclick = async ev => { const b = ev.currentTarget; b.disabled = true; b.innerHTML = `<span class="spinner"></span>`;
      try { D = await call({ action: "stayCancel", id: s.id, reason: box.querySelector("#stWhy").value, notify: box.querySelector("#stTell").checked }); keep(D); dlg.close(); draw(D.message); } catch (err) { b.disabled = false; b.textContent = "Try again"; errMsg(box, err); } };
  }
  function form(s, room, day) {
    const isNew = !s, confirming = !!(s && s.status === "Requested");
    s = s || { rooms: room ? [room] : [], guest: "", purpose: "", checkin: day || D.today, checkout: add(day || D.today, 1), arriving: "", leaving: "", guests: "", email: "", phone: "", host: D.me || "", notes: "", status: "Booked" };
    const box = openDlg(`<h2>${confirming ? "Confirm " + esc(s.guest.split(" ")[0]) + "'s Sabbath 365 stay" : isNew ? "Add a stay" : "Edit stay"}</h2>
      ${confirming ? `<p class="st-hint" style="margin:-4px 0 4px">Pick a room (you can adjust the dates). Confirming puts it on the residents' calendar.</p>` : ""}
      <form id="stForm" class="st-form" novalidate>
        ${D.admin && (D.people || []).length && !confirming ? `<label class="dd-f">Someone in People? <span class="opt">(optional: fills in their name, email and phone, and links the stay to their profile)</span>
          <input name="who" list="stPeople" placeholder="Start typing a name" autocomplete="off"><datalist id="stPeople">${D.people.map(p => `<option value="${esc(p.name)}">${esc(p.email)}${p.sabbath === "Approved" ? " · 🌿 Sabbath 365" : ""}</option>`).join("")}</datalist></label>` : ""}
        ${D.admin ? `<div class="st-kind" role="radiogroup"><label><input type="radio" name="kind" value="guest"${s.status !== "Blocked" ? " checked" : ""}> A guest</label><label><input type="radio" name="kind" value="block"${s.status === "Blocked" ? " checked" : ""}> Block the room (no guests)</label></div>` : ""}
        <div class="dd-two"><label class="dd-f">Check-in<input type="date" name="checkin" value="${esc(s.checkin)}" required></label>
          <label class="dd-f">Check-out<input type="date" name="checkout" value="${esc(s.checkout)}" required></label></div>
        <div class="dd-f"><span>Room${D.rooms.length > 1 ? "s" : ""}</span><div class="st-pick" id="stPick"></div></div>
        <div class="g-only">
          <label class="dd-f">Guest name<input name="guest" maxlength="80" value="${esc(s.guest)}" placeholder="Sarah Jones, or The Cansler family"></label>
          <label class="dd-f">Who they are / why <span class="opt">(optional, shows in parentheses)</span><input name="purpose" maxlength="80" value="${esc(s.purpose)}" placeholder="Sabbath 365, Lindsey's sister"></label>
        </div>
        <p class="b-only st-hint" style="margin:0">For a room a resident lives in, use <b>Occupied</b> on the room's card instead. It has no end date.</p>
        <label class="dd-f b-only">Reason <span class="opt">(optional)</span><input name="reason" maxlength="80" value="${esc(s.status === "Blocked" ? s.purpose : "")}" placeholder="Painting, deep clean"></label>
        <div class="g-only">
          <div class="dd-two"><label class="dd-f">Arriving around <span class="opt">(optional)</span><input type="time" name="arriving" value="${esc(s.arriving)}"></label>
            <label class="dd-f">Leaving around <span class="opt">(optional)</span><input type="time" name="leaving" value="${esc(s.leaving)}"></label></div>
          <div class="dd-two"><label class="dd-f">How many people<input type="number" name="guests" min="1" max="40" value="${esc(s.guests)}"></label>
            <label class="dd-f">Host<input name="host" maxlength="80" value="${esc(s.host)}" placeholder="Who's hosting them"></label></div>
          <div class="dd-two"><label class="dd-f">Guest email <span class="opt">(optional)</span><input type="email" name="email" maxlength="120" value="${esc(s.email)}"></label>
            <label class="dd-f">Guest phone <span class="opt">(optional)</span><input type="tel" name="phone" maxlength="40" value="${esc(s.phone)}"></label></div>
          <label class="dd-chk st-notify" hidden><input type="checkbox" name="notifyGuest"> Email them a confirmation with the dates and arrival info</label>
        </div>
        <label class="dd-chk g-only"><input type="checkbox" name="sabbath"${s.sabbath ? " checked" : ""}> 🌿 This is a Sabbath 365 stay <span class="opt">(counts toward the ${esc(String((D.sabbath || {}).goal || 365))} nights)</span></label>
        <label class="dd-f">Notes <span class="opt">(optional)</span><textarea name="notes" maxlength="1000" placeholder="Allergic to cats. Bringing a dog.">${esc(s.notes)}</textarea></label>
        <p class="st-hint">Guest email and phone are only shown to admins and whoever booked the stay.</p>
      </form>
      <div class="dd-btns"><button class="btn btn-outline btn-sm" id="stBack">${isNew ? "Cancel" : "Back"}</button><button class="btn btn-forest btn-sm" id="stGo">${confirming ? "Confirm the stay" : isNew ? "Book it" : "Save"}</button></div>`);
    const f = box.querySelector("#stForm"), val = n => f.elements[n] ? f.elements[n].value : "";
    const kind = () => { const k = f.querySelector('[name="kind"]:checked'); return k ? k.value : "guest"; };
    const chosen = new Set(s.rooms);
    const paint = () => {
      const ci = val("checkin"), co = val("checkout") || ci;
      const nights = ci ? nightsOf({ checkin: ci, checkout: co < ci ? ci : co }) : [];
      box.querySelector("#stPick").innerHTML = D.rooms.map(r => {
        const lived = isOcc(r) && !(s.id && s.rooms.includes(r));
        const taken = lived || D.stays.find(x => x.id !== s.id && live(x) && x.rooms.includes(r) && nightsOf(x).some(n => nights.includes(n)));
        if (taken && chosen.has(r)) chosen.delete(r);
        return `<label class="${taken ? "taken" : ""}"><input type="checkbox" value="${esc(r)}"${chosen.has(r) ? " checked" : ""}${taken ? " disabled" : ""}><b>Room ${esc(r)}</b><span>${lived ? "Occupied" + (occ(r) ? ": " + esc(occ(r)) : "") : taken ? "Taken: " + esc(taken.status === "Blocked" ? "blocked" : taken.guest) : "Open"}</span></label>`;
      }).join("");
      box.querySelectorAll("#stPick input").forEach(c => c.onchange = () => { c.checked ? chosen.add(c.value) : chosen.delete(c.value); });
      const blk = kind() === "block";
      box.querySelectorAll(".g-only").forEach(x => x.hidden = blk); box.querySelectorAll(".b-only").forEach(x => x.hidden = !blk);
      box.querySelector(".st-notify").hidden = blk || !/\S+@\S+\.\S+/.test(val("email"));
    };
    f.addEventListener("change", e => { if (e.target.name === "checkin" && val("checkout") < val("checkin")) f.elements.checkout.value = add(val("checkin"), 1); paint(); });
    f.elements.email.addEventListener("input", paint);
    if (f.elements.who) f.elements.who.addEventListener("change", () => {
      const p = D.people.find(x => x.name.toLowerCase() === f.elements.who.value.trim().toLowerCase()); if (!p) return;
      f.elements.guest.value = p.name; f.elements.email.value = p.email; if (p.phone && !f.elements.phone.value) f.elements.phone.value = p.phone;
      if (p.sabbath === "Approved") f.elements.sabbath.checked = true;
      paint();
    });
    paint();
    box.querySelector("#stBack").onclick = () => isNew || confirming ? dlg.close() : details(s);
    box.querySelector("#stGo").onclick = async ev => {
      const b = ev.currentTarget, blk = kind() === "block";
      const body = { action: "staySave", id: isNew ? "" : s.id, rooms: [...chosen], blocked: blk, guest: val("guest"), purpose: blk ? val("reason") : val("purpose"),
        checkin: val("checkin"), checkout: val("checkout"), arriving: val("arriving"), leaving: val("leaving"), guests: val("guests"), host: val("host"),
        email: val("email"), phone: val("phone"), notes: val("notes"), sabbath: !!(f.elements.sabbath && f.elements.sabbath.checked && !blk), notifyGuest: !!(f.elements.notifyGuest && f.elements.notifyGuest.checked && !box.querySelector(".st-notify").hidden) };
      if (!body.rooms.length) return errMsg(box, new Error("Pick at least one room"));
      if (!blk && !body.guest.trim()) { f.elements.guest.focus(); return errMsg(box, new Error("Add the guest's name")); }
      b.disabled = true; b.innerHTML = `<span class="spinner"></span> Saving…`;
      try { D = await call(body); keep(D); dlg.close(); if (body.checkin < start || body.checkin >= add(start, SPAN())) start = add(body.checkin, -2); draw(D.message); }
      catch (err) { b.disabled = false; b.textContent = confirming ? "Confirm the stay" : isNew ? "Book it" : "Save"; errMsg(box, err); }
    };
  }

  /* ---------- Move a stay to another room (everything else about it stays the same) ---------- */
  function moveRoom(s) {
    const nights = nightsOf(s), taken = r => isOcc(r) && !s.rooms.includes(r) ? "occupied" : ((D.stays.find(x => x.id !== s.id && live(x) && x.rooms.includes(r) && nightsOf(x).some(n => nights.includes(n))) || {}).guest);
    const box = openDlg(`<h2>Change room</h2><p>${esc(s.status === "Blocked" ? "Blocked" : s.guest)}, ${esc(short(s.checkin))} → ${esc(short(s.checkout))}. Now in ${esc(roomsTxt(s.rooms))}.</p>
      <div class="st-form">${D.rooms.map(r => { const t = taken(r); return `<label class="dd-chk"><input type="checkbox" name="mv" value="${esc(r)}"${s.rooms.includes(r) ? " checked" : ""}${t !== undefined ? " disabled" : ""}> Room ${esc(r)}${t !== undefined ? ` <span class="opt">(${esc(t || "taken")})</span>` : ""}</label>`; }).join("")}</div>
      ${D.admin ? `<p class="st-hint">Room not here? Add it under Manage rooms first.</p>` : ""}
      <div class="dd-btns"><button class="btn btn-outline btn-sm" id="mvNo">Never mind</button><button class="btn btn-forest btn-sm" id="mvGo">Save</button></div>`);
    box.querySelector("#mvNo").onclick = () => details(s);
    box.querySelector("#mvGo").onclick = async ev => {
      const b = ev.currentTarget, rooms = [...box.querySelectorAll('[name="mv"]:checked')].map(i => i.value);
      if (!rooms.length) return errMsg(box, new Error("Pick at least one room"));
      b.disabled = true; b.innerHTML = `<span class="spinner"></span> Saving…`;
      try {
        D = await call({ action: "staySave", id: s.id, rooms, blocked: s.status === "Blocked", guest: s.guest, purpose: s.purpose, checkin: s.checkin, checkout: s.checkout, arriving: s.arriving, leaving: s.leaving,
          guests: s.guests, host: s.host, email: s.email, phone: s.phone, notes: s.notes, sabbath: !!s.sabbath, notifyGuest: false });
        keep(D); dlg.close(); draw(D.message);
      } catch (err) { b.disabled = false; b.textContent = "Save"; errMsg(box, err); }
    };
  }

  /* ---------- Manage rooms (admins): add a room, take one off, or mark that a resident lives there ---------- */
  function manageRooms(msg) {
    const box = openDlg(`<h2>Manage rooms</h2><p class="st-hint" style="margin:-4px 0 4px">Rooms on this list can be booked. Past stays are always kept.</p>${msg ? `<p class="st-msg" role="status">${esc(msg)}</p>` : ""}
      ${D.rooms.map(r => `<div style="display:flex;align-items:center;gap:6px 14px;flex-wrap:wrap;padding:9px 0;border-bottom:1px solid var(--line)"><span style="flex:1 1 150px"><b>Room ${esc(r)}</b> · ${isOcc(r) ? (occ(r) ? esc(occ(r)) + " lives here" : "a resident lives here") : "open to guests"}</span>
        <button type="button" class="dd-link" data-lives="${esc(r)}">${isOcc(r) ? "Change" : "A resident lives here"}</button><button type="button" class="dd-link" data-rmroom="${esc(r)}" aria-label="Take Room ${esc(r)} off the list">Take off</button></div>`).join("")}
      <form id="mrF" class="st-form" novalidate style="margin-top:14px"><label class="dd-f">Add a room number<input name="room" inputmode="numeric" maxlength="3" placeholder="6" autocomplete="off"></label></form>
      <div class="dd-btns"><button class="btn btn-outline btn-sm" data-close>Done</button><button class="btn btn-forest btn-sm" id="mrAdd">Add room</button></div>`);
    const go = async (b, body) => {
      const label = b.innerHTML; b.disabled = true; b.innerHTML = `<span class="spinner"></span>`;
      try { D = await call(Object.assign({ action: "stayRooms" }, body)); keep(D); draw(); manageRooms(D.message); }
      catch (err) { b.disabled = false; b.innerHTML = label; errMsg(box, err); }
    };
    const add1 = () => { const v = box.querySelector('[name="room"]').value.trim(); if (!v) return errMsg(box, new Error("Type a room number first")); go(box.querySelector("#mrAdd"), { op: "add", room: v }); };
    box.querySelector("#mrAdd").onclick = add1;
    box.querySelector("#mrF").onsubmit = e => { e.preventDefault(); add1(); };
    box.querySelectorAll("[data-lives]").forEach(b => b.onclick = () => occupy(b.dataset.lives));
    box.querySelectorAll("[data-rmroom]").forEach(b => b.onclick = () => go(b, { op: "remove", room: b.dataset.rmroom }));
  }

  /* ---------- Occupied (admins): a resident lives in a guest room ---------- */
  function occupy(room) {
    const box = openDlg(`<h2>${room ? "Room " + esc(room) : "A resident lives in a guest room"}</h2>
      <p class="st-hint" style="margin:-4px 0 4px">An occupied room comes off the guest booking list with no end date, until someone unticks it here.</p>
      <form id="ocForm" class="st-form" novalidate>
        ${room ? "" : `<label class="dd-f">Which room<select name="room">${D.rooms.map(r => `<option value="${esc(r)}"${isOcc(r) ? " selected" : ""}>Room ${esc(r)}${isOcc(r) ? " (occupied)" : ""}</option>`).join("")}</select></label>`}
        <label class="dd-chk"><input type="checkbox" name="on"> <b>Occupied</b>: a resident lives here</label>
        <label class="dd-f">Who lives there <span class="opt">(optional, everyone on this page sees it)</span><input name="who" maxlength="60" placeholder="Lisa Sharpe"></label>
      </form>
      <div class="dd-btns"><button class="btn btn-outline btn-sm" data-close>Cancel</button><button class="btn btn-forest btn-sm" id="ocGo">Save</button></div>`);
    const f = box.querySelector("#ocForm"), cur = () => room || f.elements.room.value;
    const fill = () => { f.elements.on.checked = isOcc(cur()); f.elements.who.value = occ(cur()) || ""; };
    if (f.elements.room) f.elements.room.onchange = fill;
    fill();
    box.querySelector("#ocGo").onclick = async ev => {
      const b = ev.currentTarget, on = f.elements.on.checked, r = cur();
      if (on && !isOcc(r) && D.stays.some(x => live(x) && x.rooms.includes(r) && x.checkout > D.today) && !confirm("Room " + r + " has stays booked ahead. Mark it occupied anyway? (Those stays stay put. Move them to another room if needed.)")) return;
      b.disabled = true; b.innerHTML = `<span class="spinner"></span> Saving…`;
      try { D = await call({ action: "stayOccupy", room: r, occupied: on, who: f.elements.who.value.trim() }); keep(D); dlg.close(); draw(D.message); }
      catch (err) { b.disabled = false; b.textContent = "Save"; errMsg(box, err); }
    };
  }

  /* ---------- Preview mode ---------- */
  let demoD = null;
  async function demo(b) {
    await new Promise(r => setTimeout(r, 300));
    const t = ymd(new Date(Date.UTC(new Date().getFullYear(), new Date().getMonth(), new Date().getDate())));
    if (!demoD) {
      const mk = (id, rooms, guest, purpose, a, n, extra) => Object.assign({ id, rooms, guest, purpose, checkin: add(t, a), checkout: add(t, a + n), arriving: "", leaving: "", guests: "", email: "", phone: "", host: "", notes: "", status: "Booked", source: "Google Calendar", canEdit: true, bookedBy: "staff@heirloomeastbay.com" }, extra || {});
      demoD = { ok: true, sabbath: { year: Number(t.slice(0, 4)), nights: 47, goal: 365, waiting: 1 }, people: [{ name: "Jo Rivera", email: "jo@example.com", phone: "510-555-0101", sabbath: "Approved" }, { name: "Kim Lee", email: "kim@example.com", phone: "", sabbath: "" }],
        email: "you@example.com", admin: true, me: "Lindsey Huffman", rooms: ["1", "2", "3", "4"], occupied: { "4": "Lisa Sharpe" }, today: t, checkinTime: "3pm", checkoutTime: "11am", inclCheckout: true, stays: [
        mk("a", ["1", "2", "3"], "Cansler Family", "", -100, 10), mk("b", ["1", "2", "3", "4"], "Concord Board Retreat", "", -80, 2), mk("c", ["1"], "Sarah", "Sabbath 365", -5, 4, { sabbath: true, badge: true }), mk("r", [], "Jo Rivera", "Sabbath 365", 12, 7, { status: "Requested", sabbath: true, badge: true, guests: 2, email: "jo@example.com", notes: "Me and my spouse" }),
        mk("d", ["1"], "Chris", "Norcal", 1, 4, { arriving: "16:00", guests: 1, host: "Brit" }), mk("e", ["3"], "Rachel Kuhn", "", -1, 3), mk("f", ["2", "3"], "Kim Lee", "Lindsey's sister", 6, 3, { guests: 3, email: "kim@example.com", source: "Website" }),
        mk("g", ["4"], "", "Painting", 10, 2, { status: "Blocked" }), mk("h", ["1"], "Briana Clarke", "", 18, 20) ] };
    }
    const out = m => Object.assign({}, JSON.parse(JSON.stringify(demoD)), { message: m || "" });
    if (b.action === "staySave") {
      const busy = demoD.stays.find(x => x.id !== b.id && live(x) && x.rooms.some(r => b.rooms.includes(r)) && nightsOf(x).some(n => nightsOf({ checkin: b.checkin, checkout: b.checkout }).includes(n)));
      if (busy) throw new Error("Room taken then (" + busy.guest + ")");
      const o = { rooms: b.rooms.sort(), guest: b.blocked ? "" : b.guest, purpose: b.purpose, checkin: b.checkin, checkout: b.checkout, arriving: b.arriving, leaving: b.leaving, guests: b.guests, host: b.host, email: b.email, phone: b.phone, notes: b.notes, status: b.blocked ? "Blocked" : "Booked" };
      o.sabbath = !!b.sabbath; if (b.id && demoD.stays.find(x => x.id === b.id).status === "Requested") { o.status = "Booked"; if (o.sabbath) demoD.sabbath.nights += nightsOf(o).length; }
      if (b.id) Object.assign(demoD.stays.find(x => x.id === b.id), o); else demoD.stays.push(Object.assign({ id: "n" + Date.now(), canEdit: true, source: "Website", bookedBy: "you@example.com" }, o));
      demoD.stays.sort((x, y) => x.checkin.localeCompare(y.checkin));
      return out(b.id ? "Saved. The residents' calendar is updated." : "Booked. It's on the residents' calendar.");
    }
    if (b.action === "stayRooms") {
      if (b.op === "add") { if (demoD.rooms.includes(b.room)) throw new Error("Room " + b.room + " is already on the list"); demoD.rooms = demoD.rooms.concat(b.room).sort((x, y) => x - y); return out("Room " + b.room + " is on the list."); }
      const n = demoD.stays.find(x => live(x) && x.checkout >= t && x.rooms.includes(b.room)); if (n) throw new Error("Room " + b.room + " is booked (" + (n.guest || "blocked") + "). Move or cancel that first");
      demoD.rooms = demoD.rooms.filter(x => x !== b.room); return out("Room " + b.room + " is off the list. Its past stays are still here.");
    }
    if (b.action === "staysSync") return { ok: true, changed: 0 };
    if (b.action === "stayOccupy") { if (b.occupied) demoD.occupied[b.room] = b.who; else delete demoD.occupied[b.room]; return out(b.occupied ? "Room " + b.room + " is occupied. It's off the booking list until you untick it." : "Room " + b.room + " is open for guests again."); }
    if (b.action === "stayCancel" && demoD.stays.find(x => x.id === b.id).status === "Requested") { demoD.stays.find(x => x.id === b.id).status = "Declined"; return out("Declined. We emailed them."); }
    if (b.action === "stayCancel") { demoD.stays.find(x => x.id === b.id).status = "Cancelled"; return out("Cancelled. It's off the residents' calendar."); }
    return out();
  }

  window.HLStays = { mount };
  window.addEventListener("resize", () => { if (D && root && root.isConnected && !(dlg && dlg.open)) { clearTimeout(window.__stR); window.__stR = setTimeout(draw, 200); } });
})();
