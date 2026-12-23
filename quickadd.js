/* Heirloom Activities — Quick add: the small box that opens right where you clicked (calendar.html and home.html).
   Residents and admins only. It adds to the residents' calendar, never the public one: "Make it public" and
   "More options" open the full form with everything carried over. It can also book a guest stay or hold a space.
   It opens straight away with what the page already knows; the lists of places and rooms fill in when they arrive.
     HLQuick.open({ date, endDate, start, end, kind, anchor: {x, y}, onSaved(message, date) }) */
(function () {
  const C = window.HEIRLOOM;
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const p2 = n => String(n).padStart(2, "0"), DAY = 86400000;
  const addDays = (s, n) => new Date(Date.parse(s + "T00:00:00Z") + n * DAY).toISOString().slice(0, 10);
  const pretty = s => new Date(s + "T12:00:00Z").toLocaleDateString("en-US", { timeZone: "UTC", weekday: "short", month: "short", day: "numeric" });
  const mins = t => { const m = String(t || "").match(/^(\d\d):(\d\d)/); return m ? +m[1] * 60 + +m[2] : null; };
  const hm = n => p2(Math.floor(Math.min(1439, n) / 60)) + ":" + p2(Math.min(1439, n) % 60);
  const today = () => window.HL.dayKey(new Date());
  const token = () => { try { return (JSON.parse(localStorage.getItem("heirloom-session") || "null") || {}).token || ""; } catch (e) { return ""; } };
  const KINDS = [["event", "Event"], ["stay", "Guest stay"], ["venue", "Hold a space"]];
  let choices = null, asked = false, dlg = null, V = null, opts = {}, checkTimer = null, checkNo = 0;

  async function call(body) {
    if (!C.API_URL) return window.HLQuickDemo ? window.HLQuickDemo(body) : { ok: true, message: "(Preview: nothing was saved.)" };
    const res = await fetch(C.API_URL, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(Object.assign({ token: token() }, body)) });
    const r = await res.json();
    if (!r.ok) { const e = new Error(r.signedOut ? "Your sign-in expired. Please log in again" : r.error || "Something went wrong"); e.r = r; throw e; }
    return r;
  }
  function setChoices(c) { if (c) { choices = c; asked = true; if (dlg && dlg.open) { keep(); fillLists(); } } }
  function loadChoices() { if (asked) return; asked = true; call({ action: "calQuickGet" }).then(r => setChoices(r.quick)).catch(() => { asked = false; }); }

  const field = n => dlg.querySelector(`[name="${n}"]`);
  // Remember what's typed, so switching between Event / Guest stay / Hold a space keeps it
  function keep() {
    dlg.querySelectorAll("input[name], select[name], textarea[name]").forEach(el => {
      if (el.name === "rooms" || el.name === "venues") return;
      V[el.name] = el.type === "checkbox" ? el.checked : el.value;
    });
    ["rooms", "venues"].forEach(k => { const b = dlg.querySelectorAll(`[name="${k}"]`); if (b.length) V[k] = [...b].filter(x => x.checked).map(x => x.value); });
  }
  const dirty = () => { keep(); return !!(String(V.title || "").trim() || String(V.guest || "").trim() || String(V.notes || "").trim()); };
  const close = () => { if (dlg && dlg.open) dlg.close(); };

  function open(o) {
    opts = o || {};
    const d = opts.date && opts.date >= today() ? opts.date : today(), end = opts.endDate && opts.endDate > d ? opts.endDate : "";
    V = { kind: opts.kind || "event", title: "", date: d, endDate: end || d, allDay: !!(end || opts.allDay), start: opts.start || "18:00", end: opts.end || "", place: "", other: "", notes: "",
      guest: "", checkin: d, checkout: end || addDays(d, 2), sabbath: false, rooms: [], venues: [], setup: "1", show: false };
    if (!V.end) V.end = hm(mins(V.start) + (opts.start ? 60 : 120));
    if (!dlg) {
      dlg = document.createElement("dialog"); dlg.className = "qa"; dlg.setAttribute("aria-label", "Quick add"); document.body.appendChild(dlg);
      // Clicking outside closes it, unless something's been typed
      dlg.addEventListener("click", ev => { if (ev.target === dlg && !dirty()) close(); });
      dlg.addEventListener("close", () => { if (opts.onClose) opts.onClose(); });
    }
    draw(); dlg.showModal(); place(); focusFirst(); loadChoices();
  }
  function focusFirst() { const f = field(V.kind === "stay" ? "guest" : "title"); if (f) f.focus(); }
  // Next to where they clicked on a computer; along the bottom on a phone (see quickadd.css)
  function place() {
    dlg.style.left = dlg.style.top = ""; dlg.classList.remove("at");
    if (!opts.anchor || window.innerWidth <= 760) return;
    dlg.classList.add("at");
    const w = dlg.offsetWidth, h = dlg.offsetHeight, x = opts.anchor.x, y = opts.anchor.y;
    const left = x + 14 + w < window.innerWidth - 10 ? x + 14 : x - w - 14;
    dlg.style.left = Math.max(10, Math.min(left, window.innerWidth - w - 10)) + "px";
    dlg.style.top = Math.max(10, Math.min(y - 60, window.innerHeight - h - 10)) + "px";
  }

  function draw() {
    const k = V.kind;
    const inp = (n, label, type, extra) => `<label class="qa-f">${label}<input type="${type}" name="${n}" value="${esc(V[n])}"${extra || ""}></label>`;
    const times = `<div class="qa-two">${inp("start", "Starts", "time", ' step="300"')}${inp("end", "Ends", "time", ' step="300"')}</div>`;
    const notes = `<details class="qa-notes"${V.notes ? " open" : ""}><summary>Add notes</summary><textarea name="notes" rows="2" maxlength="1000" aria-label="Notes">${esc(V.notes)}</textarea></details>`;
    const body = k === "event" ? `${inp("title", "Event name", "text", ' maxlength="90" autocomplete="off"')}
        <p class="qa-room" id="qaRoom" hidden>Sounds like a guest stay. <button type="button" class="qa-link" data-kind="stay">Book it as one</button></p>
        <div class="qa-two">${inp("date", V.allDay ? "First day" : "Date", "date", ` min="${today()}"`)}${V.allDay ? inp("endDate", "Last day", "date", ` min="${esc(V.date)}"`) : `<span></span>`}</div>
        <label class="qa-ck"><input type="checkbox" name="allDay"${V.allDay ? " checked" : ""}> All day</label>
        ${V.allDay ? "" : times}
        <label class="qa-f">Where<select name="place"></select></label>
        <label class="qa-f" id="qaOther"${V.place === "__other" ? "" : " hidden"}>Which place?<input type="text" name="other" maxlength="120" value="${esc(V.other)}"></label>
        <p class="qa-heads" id="qaHeads" hidden></p>${notes}
        <p class="qa-to"><i></i> Goes on the <b>residents' calendar</b>. <button type="button" class="qa-link" data-full="public">Make it public</button></p>`
      : k === "stay" ? `${inp("guest", "Guest", "text", ' maxlength="80" autocomplete="off"')}
        <fieldset class="qa-pick"><legend>Room</legend><div id="qaRooms"></div></fieldset>
        <div class="qa-two">${inp("checkin", "Check-in", "date", ` min="${today()}"`)}${inp("checkout", "Check-out", "date", ` min="${esc(V.checkin)}"`)}</div>
        <label class="qa-ck"><input type="checkbox" name="sabbath"${V.sabbath ? " checked" : ""}> 🌿 This is a Sabbath 365 stay</label>${notes}
        <p class="qa-to"><i class="st"></i> For arrival times or to email the guest, use <a href="stays.html">Guest rooms</a>.</p>`
      : `${inp("title", "What's it for?", "text", ' maxlength="100" autocomplete="off"')}
        <fieldset class="qa-pick"><legend>Space</legend><div id="qaVenues"></div></fieldset>
        ${inp("date", "Date", "date", ` min="${today()}"`)}${times}
        <label class="qa-f">Setup and cleanup<select name="setup"><option value="0">None</option><option value="0.5">30 minutes before and after</option><option value="1">1 hour before and after</option><option value="2">2 hours before and after</option></select></label>
        <label class="qa-ck"><input type="checkbox" name="show"${V.show ? " checked" : ""}> Also show it on the residents' calendar</label>${notes}
        <p class="qa-to"><i class="ve"></i> Repeats every week? Use <a href="admin.html?tab=venues">Venues</a>.</p>`;
    dlg.innerHTML = `<form class="qa-in" novalidate>
      <div class="qa-head"><div class="qa-tabs" role="group" aria-label="What are you adding?">${KINDS.map(([v, l]) => `<button type="button" data-kind="${v}" aria-pressed="${v === k}">${l}</button>`).join("")}</div>
        <button type="button" class="qa-x" aria-label="Close">×</button></div>
      ${body}
      <p class="qa-err" role="alert" hidden></p>
      <div class="qa-btns"><button type="submit" class="btn btn-primary btn-sm" id="qaSave">Save</button>
        ${k === "event" ? `<button type="button" class="btn btn-ghost btn-sm" data-full="residents">More options</button>` : ""}</div>
      ${k === "event" ? `<p class="qa-foot">Booking a guest room? <a href="stays.html">Go here</a></p>` : ""}</form>`;
    if (field("setup")) field("setup").value = V.setup;
    fillLists(); wire();
  }

  function fillLists() {
    const sel = field("place"), places = (choices && choices.places) || C.LOCATIONS || [];
    if (sel) {
      sel.innerHTML = `<option value="">Not sure yet</option>` + places.map(p => `<option value="${esc(p)}">${esc(p)}</option>`).join("") + `<option value="__other">Somewhere else…</option>`;
      sel.value = V.place === "__other" || places.includes(V.place) ? V.place : "";
    }
    const boxes = (id, name, list, label) => { const b = dlg.querySelector(id); if (!b) return;
      b.innerHTML = !choices ? `<span class="qa-wait">Getting the list…</span>` : list.length ? list.map(x => `<label><input type="checkbox" name="${name}" value="${esc(x)}"${(V[name] || []).includes(x) ? " checked" : ""}><span>${esc(label(x))}</span></label>`).join("") : `<span class="qa-wait">None to pick from right now.</span>`; };
    boxes("#qaRooms", "rooms", (choices && choices.rooms) || [], x => /^\d+$/.test(x) ? "Room " + x : x);
    boxes("#qaVenues", "venues", (choices && choices.venues) || [], x => x);
  }

  function wire() {
    const f = dlg.querySelector("form");
    dlg.querySelector(".qa-x").onclick = close;
    dlg.querySelectorAll("[data-kind]").forEach(b => b.onclick = () => {
      keep(); const from = V.kind; if (from === b.dataset.kind) return; V.kind = b.dataset.kind;
      if (V.kind === "stay") { V.checkin = V.date; V.checkout = V.allDay && V.endDate > V.date ? V.endDate : addDays(V.date, 2); if (!V.guest && from === "event") V.guest = V.title.replace(/\brooms?\s*#?\s*\d+(\s*(-|–|&|,|and)\s*\d+)*\s*:?\s*/i, "").trim(); }
      else if (from === "stay") V.date = V.checkin;
      draw(); place(); focusFirst();
    });
    dlg.querySelectorAll("[data-full]").forEach(b => b.onclick = () => full(b.dataset.full));
    if (field("allDay")) field("allDay").onchange = () => { keep(); if (V.endDate < V.date) V.endDate = V.date; draw(); place(); field("allDay").focus(); };
    // Changing the first one brings the second along
    const pair = (a, b, isTime) => { const x = field(a), y = field(b); if (!x || !y) return; let was = x.value;
      x.addEventListener("change", () => { if (!x.value) return;
        if (isTime) { if (was && y.value) y.value = hm(mins(x.value) + Math.max(15, mins(y.value) - mins(was))); }
        else { y.min = x.value; if (was && y.value) y.value = addDays(x.value, Math.max(0, Math.round((Date.parse(y.value) - Date.parse(was)) / DAY))); }
        was = x.value; }); };
    pair("start", "end", true); pair("date", "endDate"); pair("checkin", "checkout");
    if (field("place")) field("place").onchange = () => { const o = field("place").value === "__other"; dlg.querySelector("#qaOther").hidden = !o; if (o) field("other").focus(); headsUp(); };
    if (V.kind === "event") {
      const room = () => { dlg.querySelector("#qaRoom").hidden = !/\brooms?\s*#?\s*\d|\bguest stay/i.test(field("title").value); };
      field("title").addEventListener("input", room); room();
      ["date", "start", "end"].forEach(n => { if (field(n)) field(n).addEventListener("change", headsUp); });
      headsUp();
    }
    f.onsubmit = ev => { ev.preventDefault(); save({}); };
  }

  // The full form, with everything carried over (kept on this device, not in the address)
  function full(cal) {
    keep();
    const loc = V.place === "__other" ? V.other.trim() : V.place;
    try { sessionStorage.setItem("heirloom-prefill", JSON.stringify({ at: Date.now(), title: V.title, description: V.notes, date: V.date, endDate: V.allDay && V.endDate > V.date ? V.endDate : "", allDay: V.allDay,
      startTime: V.allDay ? "" : V.start, endTime: V.allDay ? "" : V.end, location: loc, calendars: [cal === "public" ? "public" : "private"] })); } catch (e) { /* storage off: the form opens empty */ }
    location.href = "submit.html?from=calendar";
  }

  // Is that place already held then? Never holds up saving
  function headsUp() {
    clearTimeout(checkTimer); const no = ++checkNo, box = dlg.querySelector("#qaHeads"); if (!box) return;
    box.hidden = true;
    checkTimer = setTimeout(async () => {
      keep(); if (!C.API_URL || !V.place || V.place === "__other" || !V.date) return;
      try {
        const r = await call({ action: "venueCheck", location: V.place, date: V.date, start: V.allDay ? "" : V.start, end: V.allDay ? "" : V.end });
        const b = dlg.querySelector("#qaHeads"); if (no !== checkNo || !b || !r.clashes || !r.clashes.length) return;
        b.textContent = `Heads-up: ${r.venue} ${r.shared ? "has something else on" : "is already held"} then (${r.clashes[0].when}).`; b.hidden = false;
      } catch (e) { /* only a heads-up */ }
    }, 500);
  }

  function err(m, again) {
    const e = dlg.querySelector(".qa-err"); e.textContent = m; e.hidden = false;
    if (again) { const b = document.createElement("button"); b.type = "button"; b.className = "qa-link"; b.textContent = again.label; b.onclick = () => save(again.extra); e.append(" ", b); }
    e.scrollIntoView({ block: "nearest" });
  }
  async function save(extra) {
    keep(); dlg.querySelector(".qa-err").hidden = true;
    const k = V.kind, name = String(k === "stay" ? V.guest : V.title).trim(); let body, day;
    if (!name) { err(k === "event" ? "Please add an event name." : k === "stay" ? "Please add the guest's name." : "Please say what it's for."); return focusFirst(); }
    if (k === "stay") {
      if (!V.rooms.length) return err("Pick at least one room.");
      if (!V.checkin || !V.checkout) return err("Please pick both dates.");
      if (V.checkout < V.checkin) return err("Check-out should be on or after check-in.");
      day = V.checkin; body = { action: "staySave", id: "", rooms: V.rooms, guest: name, checkin: V.checkin, checkout: V.checkout, sabbath: V.sabbath, notes: V.notes };
    } else {
      if (!V.date) return err("Please pick a date.");
      if (V.date < today()) return err("That date has already passed.");
      const timed = k === "venue" || !V.allDay;
      if (timed && !V.start) return err("Please add a start time, or tick All day.");
      if (timed && (k === "venue" || V.end) && !(V.end > V.start)) return err("The end time should be after the start time.");
      if (k === "event" && V.allDay && V.endDate && V.endDate < V.date) return err("The last day should be on or after the first.");
      if (k === "venue" && !V.venues.length) return err("Pick at least one space.");
      day = V.date;
      body = k === "venue" ? { action: "venueSave", id: "", venues: V.venues, what: name, date: V.date, start: V.start, end: V.end, setup: Number(V.setup), repeats: "none", host: "", notes: V.notes, showOn: V.show ? ["Residents"] : [] }
        : { action: "calQuick", title: name, description: V.notes, date: V.date, endDate: V.allDay && V.endDate > V.date ? V.endDate : "", allDay: V.allDay, startTime: V.allDay ? "" : V.start, endTime: V.allDay ? "" : V.end, location: V.place === "__other" ? V.other.trim() : V.place };
    }
    const b = dlg.querySelector("#qaSave"); b.disabled = true; b.innerHTML = `<span class="spinner"></span> Saving…`;
    try {
      const r = await call(Object.assign(body, extra));
      close();
      if (opts.onSaved) opts.onSaved(`“${name}”: ${r.message || "saved."}`, day, k);
    } catch (e) {
      b.disabled = false; b.textContent = "Save";
      const c = e.r && e.r.clash ? e.r : null, was = Object.assign({}, extra);
      // Something else is there: shared spaces can go ahead, and admins can book over
      if (c && c.blocks && c.blocks.length) return err(e.message + ".", c.canForce ? { label: "Hold it anyway", extra: Object.assign(was, { force: true, confirm: true }) } : null);
      if (c) { const h = (c.headsUp || [])[0]; return err("Heads-up: " + (h ? h.venue + " also has “" + h.title + "” then (" + h.when + ")." : "something else is happening there then."), { label: "Hold it anyway", extra: Object.assign(was, { confirm: true }) }); }
      err(String(e.message || "Something went wrong").replace(/\.?$/, "."));
    }
  }
  window.HLQuick = { open, setChoices, pretty };
})();
