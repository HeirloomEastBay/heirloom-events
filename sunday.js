/* Heirloom — Supper Church (public): the link Brit sends to anyone.
   Upcoming Sundays (first names only) with sign-up by name + email, Pastor Brit's notes and recordings,
   the song of the month, church events and our books. No sign-in: signing up with an email that's already
   on People goes into that person's account; a new email becomes church family so they can log in later. */
(function () {
  const C = window.HEIRLOOM, H = window.HL, app = document.getElementById("app");
  const $ = s => document.querySelector(s);
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  // Dates come as "2026-12-13"; anything else (a full date and time) is read as-is
  const day = (d, o) => { const v = String(d || ""), t = /^\d{4}-\d{2}-\d{2}$/.test(v) ? new Date(v + "T12:00:00Z") : new Date(v);
    return isNaN(t) ? "" : t.toLocaleDateString("en-US", Object.assign({ timeZone: /^\d{4}-\d{2}-\d{2}$/.test(v) ? "UTC" : "America/Los_Angeles" }, o || { weekday: "long", month: "long", day: "numeric" })); };
  const tm = hm => { if (!hm) return ""; const [h, m] = hm.split(":").map(Number); return ((h % 12) || 12) + (m ? ":" + String(m).padStart(2, "0") : "") + (h < 12 ? "am" : "pm"); };
  $("#footLine").textContent = `${C.ADDRESS} · ${C.EMAIL}`;
  let D = null, thanks = "";

  // Remembered from last time (or from being signed in on this phone)
  const readLS = k => { try { return JSON.parse(localStorage.getItem(k) || "null"); } catch (e) { return null; } };
  const saved = () => { const me = readLS("heirloom-me") || {}, s = readLS("heirloom-session") || {}, p = readLS("heirloom-supper-me") || {};
    return { name: p.name || me.name || "", email: p.email || s.email || me.email || "" }; };

  async function call(body) {
    const r = await (await fetch(C.API_URL, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(body) })).json();
    if (!r.ok) throw new Error(r.error || "Something went wrong");
    return r;
  }

  function sundayCard(s, i) {
    const head = `<h3>${esc(day(s.date))}${s.style === "Potluck" ? ` <small>Potluck${s.title ? " · " + esc(s.title) : ""}</small>` : s.style === "No Supper Church" ? ` <small>No Supper Church</small>` : ""}</h3>
      ${s.dayNote ? `<p class="daynote">${esc(s.dayNote)}</p>` : ""}`;
    if (s.style === "No Supper Church") return `<article class="sun" id="sun-${esc(s.date)}">${head}${s.title ? `<p class="daynote">${esc(s.title)}</p>` : ""}</article>`;
    const list = s.bringing.length ? `<ul class="bring">${s.bringing.map(b => `<li><span class="k">${esc(b.kind)}</span><span>${esc(b.what || b.kind)} <span style="color:var(--ink-soft)">· ${esc(b.name)}</span></span></li>`).join("")}</ul>` : "";
    if (s.style === "Potluck") return `<article class="sun${i === 0 ? " first" : ""}" id="sun-${esc(s.date)}">${head}
      ${list || `<p class="main-line">Nobody's signed up yet. Be the first!</p>`}
      <div class="acts"><button type="button" class="btn btn-primary btn-sm" data-bring="${esc(s.date)}" data-kind="Main">Say what you're bringing</button></div></article>`;
    return `<article class="sun${i === 0 ? " first" : ""}" id="sun-${esc(s.date)}">${head}
      <p class="main-line">🍲 ${s.main ? `Main dish: <b>${esc(s.main.what || "Main dish")}</b> · ${esc(s.main.name)}` : `<span class="need">The main dish is still needed.</span>`}</p>
      ${list ? `<div><p style="margin:0 0 4px;font-weight:600">Sides &amp; desserts</p>${list}</div>` : `<p class="skipnote">No sides or desserts yet.</p>`}
      <div class="acts">${s.main ? "" : `<button type="button" class="btn btn-primary btn-sm" data-bring="${esc(s.date)}" data-kind="Main">I'll make the main</button>`}
        <button type="button" class="btn btn-outline btn-sm" data-bring="${esc(s.date)}" data-kind="Side">Bring a side or dessert</button></div></article>`;
  }

  function noteHtml(n) { return n.format === "html" ? H.sanitize(n.note) : esc(n.note).replace(/\n{2,}/g, "</p><p>").replace(/\n/g, "<br>").replace(/^/, "<p>") + "</p>"; }

  function draw() {
    const S = D.sundays || [], notes = (D.notes || []).slice(0, 3), recs = (D.audio || []).slice(0, 8);
    app.innerHTML = `
      ${thanks ? `<p class="thanks" role="status">${esc(thanks)}</p>` : ""}
      <section class="sec" id="suppers"><h2>Upcoming Sundays</h2><p class="sub">Supper Church is Sunday evenings at Heirloom. Tap a button to sign up; we'll email you a confirmation.</p>
        ${S.length ? `<div class="sundays">${S.map(sundayCard).join("")}</div>` : `<p class="empty-s">No Sundays posted yet.</p>`}
        ${(D.skipped || []).length ? `<p class="skipnote" style="margin-top:10px">No Supper Church on fifth Sundays (${D.skipped.map(d => esc(day(d, { month: "short", day: "numeric" }))).join(", ")}).</p>` : ""}</section>
      ${notes.length || recs.length ? `<section class="sec" id="from-brit"><h2>From Pastor Brit</h2><p class="sub">Notes and recordings for the week.</p>
        ${recs.length ? `<div class="recs" style="margin-bottom:14px">${recs.map(a => `<div class="rec" id="rec-${esc(a.id)}"><button type="button" class="play" data-play="${esc(a.id)}" aria-label="Play ${esc(a.title)}">▶</button>
          <div><b>${esc(a.title || a.kind)}</b><small>${esc(a.kind)}${a.week ? " · week of " + esc(day(a.week, { month: "short", day: "numeric" })) : ""}${a.scripture && a.scripture.length ? " · " + esc(a.scripture.join(", ")) : ""}${a.pages ? " · pp. " + esc(a.pages) : ""}</small></div></div>`).join("")}</div>` : ""}
        ${notes.length ? `<div class="notes">${notes.map((n, i) => `<article class="note${i ? " clip" : ""}"><h3>${esc(n.title || "A note")}</h3><p class="meta">${esc(n.by || "Pastor Brit")} · ${esc(day(String(n.posted).slice(0, 10), { month: "long", day: "numeric" }))}</p>
          <div class="body">${noteHtml(n)}</div>${i ? `<button type="button" class="btn btn-ghost btn-sm" data-more>Read more</button>` : ""}</article>`).join("")}</div>` : ""}</section>` : ""}
      ${D.song ? `<section class="sec"><h2>Song of the month</h2><div class="song"><h3>${esc(D.song.title)}</h3>
        ${D.song.writers ? `<small>${esc(D.song.writers)}</small>` : ""}${D.song.note ? `<p style="margin:4px 0 0">${esc(D.song.note)}</p>` : ""}
        ${D.song.youtube ? `<p style="margin:6px 0 0"><a class="btn btn-outline btn-sm" href="https://www.youtube.com/watch?v=${esc(D.song.youtube)}" target="_blank" rel="noopener">▶ Listen on YouTube</a></p>` : ""}
        ${D.song.lyrics ? `<div class="lyr">${esc(D.song.lyrics)}</div>` : ""}${D.song.copyright ? `<small style="color:var(--ink-soft)">${esc(D.song.copyright)}</small>` : ""}</div></section>` : ""}
      ${(D.events || []).length ? `<section class="sec"><h2>Church events</h2><div class="evs">${D.events.slice(0, 6).map(e => `<div class="ev"><b>${esc(e.title)}</b>
        <small>${esc(day(e.next || e.date))}${e.allDay ? "" : e.start ? " · " + esc(tm(e.start)) + (e.end ? "–" + esc(tm(e.end)) : "") : ""}${e.location ? " · " + esc(e.location) : ""}</small></div>`).join("")}</div></section>` : ""}
      ${(D.books || []).length ? `<section class="sec"><h2>Books we're reading</h2><div class="books">${D.books.map(b => `<article class="book">${b.cover ? `<img src="${esc(b.cover)}" alt="Cover of ${esc(b.title)}" loading="lazy">` : `<div class="nocover" aria-hidden="true">📚</div>`}
        <div><h3>${esc(b.title)}</h3>${b.author ? `<p>${esc(b.author)}</p>` : ""}${b.buy ? `<p><a href="${esc(b.buy)}" target="_blank" rel="noopener">Get it${b.buyLabel ? " at " + esc(b.buyLabel) : ""} ↗</a></p>` : ""}</div></article>`).join("")}</div>
        <p style="margin:10px 0 0"><a href="books.html">All our books, past and present →</a></p></section>` : ""}
      <section class="sec"><p class="sub" style="margin:0">Part of the church family? <a href="church.html">Log in</a> to change your sign-ups and see everything.</p></section>`;
    app.querySelectorAll("[data-bring]").forEach(b => b.onclick = () => bringDlg(b.dataset.bring, b.dataset.kind));
    app.querySelectorAll("[data-more]").forEach(b => b.onclick = () => { b.closest(".note").classList.remove("clip"); b.remove(); });
    app.querySelectorAll("[data-play]").forEach(b => b.onclick = () => play(b));
    if (location.hash && !thanks) { const t = document.getElementById(location.hash.slice(1)); if (t) t.scrollIntoView(); }
  }

  async function play(btn) {
    const id = btn.dataset.play, box = document.getElementById("rec-" + id);
    if (box.querySelector("audio")) return box.querySelector("audio").play();
    btn.textContent = "…"; btn.disabled = true;
    try {
      const r = await call({ action: "churchPublicAudio", id });
      const bytes = Uint8Array.from(atob(r.data), c => c.charCodeAt(0)), url = URL.createObjectURL(new Blob([bytes], { type: r.type }));
      const a = document.createElement("audio"); a.controls = true; a.src = url; box.appendChild(a); a.play().catch(() => {});
      btn.textContent = "▶"; btn.disabled = false;
    } catch (e) { btn.textContent = "▶"; btn.disabled = false; alertBox(box, e.message); }
  }
  function alertBox(el, msg) { const p = document.createElement("p"); p.style.cssText = "grid-column:1/-1;margin:0;color:#8e2f27"; p.textContent = msg; el.appendChild(p); }

  function bringDlg(date, kind) {
    const s = D.sundays.find(x => x.date === date), pot = s && s.style === "Potluck", me = saved();
    let dlg = $("#sd"); if (!dlg) { dlg = document.createElement("dialog"); dlg.id = "sd"; dlg.className = "sd"; document.body.appendChild(dlg); }
    const kinds = (D.kinds || ["Main", "Side", "Dessert", "Other"]).filter(k => pot || k !== "Main" || !s.main);
    dlg.innerHTML = `<h2>${kind === "Main" && !pot ? "Make the main dish" : "Bring something"}</h2><p class="s">${esc(day(date))}${pot ? " · Potluck" : ""}</p>
      <p class="err" id="sdErr" hidden></p>
      <div class="two"><label>Your name<input id="sdName" autocomplete="name" value="${esc(me.name)}" maxlength="60"></label>
        <label>Email<input id="sdEmail" type="email" autocomplete="email" value="${esc(me.email)}" maxlength="120"></label></div>
      <div class="two"><label>What kind<select id="sdKind">${kinds.map(k => `<option${k === (kind === "Side" && !kinds.includes("Side") ? kinds[0] : kind) ? " selected" : ""}>${esc(k)}</option>`).join("")}</select></label>
        <label>What you're making <input id="sdWhat" maxlength="120" placeholder="Lasagna, green salad…"></label></div>
      <input class="hp" id="sdWeb" tabindex="-1" autocomplete="off" aria-hidden="true">
      <p class="fine">Only your first name shows here. We'll email you a confirmation; if you already have an Heirloom account with this email, it's added there.</p>
      <div class="btns"><button type="button" class="btn btn-outline btn-sm" id="sdNo">Cancel</button><button type="button" class="btn btn-primary btn-sm" id="sdGo">Sign me up</button></div>`;
    $("#sdNo").onclick = () => dlg.close();
    $("#sdGo").onclick = async e => {
      const name = $("#sdName").value.trim(), email = $("#sdEmail").value.trim(), err = $("#sdErr");
      if (!name || !/^\S+@\S+\.\S+$/.test(email)) { err.textContent = "Please add your name and email."; err.hidden = false; return; }
      const b = e.currentTarget; b.disabled = true; b.textContent = "Signing you up…";
      try {
        const r = C.API_URL ? await call({ action: "churchPublicBring", sunday: date, kind: $("#sdKind").value, what: $("#sdWhat").value.trim(), name, email, website: $("#sdWeb").value })
          : demoBring(date, $("#sdKind").value, $("#sdWhat").value.trim(), name);
        try { localStorage.setItem("heirloom-supper-me", JSON.stringify({ name, email })); } catch (x) { /* fine */ }
        D = r; thanks = `Thank you, ${name.split(" ")[0]}! You're down for ${$("#sdKind").value.toLowerCase()} on ${day(date, { weekday: "long", month: "short", day: "numeric" })}. Check your email for a confirmation.`;
        dlg.close(); draw(); window.scrollTo({ top: app.offsetTop - 20, behavior: "smooth" });
      } catch (x) { err.textContent = x.message + "."; err.hidden = false; b.disabled = false; b.textContent = "Sign me up"; }
    };
    dlg.showModal();
  }

  // Preview mode (no API_URL): sample Sundays
  function demo() {
    const sun = n => { const d = new Date(); d.setDate(d.getDate() + ((7 - d.getDay()) % 7 || 7) + 7 * n); return d.toISOString().slice(0, 10); };
    return { ok: true, kinds: ["Main", "Side", "Dessert", "Other"], skipped: [],
      sundays: [{ date: sun(0), style: "Usual", main: null, bringing: [{ kind: "Side", what: "Roasted squash", name: "Lisa" }, { kind: "Dessert", what: "Apple crisp", name: "Nik" }] },
        { date: sun(1), style: "Usual", main: { kind: "Main", what: "Chili", name: "Lindsey" }, bringing: [] },
        { date: sun(2), style: "Potluck", title: "Christmas potluck", dayNote: "Bring a dish to share!", bringing: [] }],
      notes: [{ title: "Advent begins", by: "Pastor Brit", posted: sun(-1), note: "This week we light the first candle: hope.\n\nRead Isaiah 9 with us.", format: "" }],
      audio: [{ id: "a1", title: "Waiting in hope", kind: "Weekly message", week: sun(-1), scripture: ["Isaiah 9:2-7"], pages: "" }],
      song: { title: "O Come, O Come Emmanuel", writers: "Traditional", youtube: "", note: "", lyrics: "" },
      events: [{ title: "Advent prayer walk", next: sun(0), start: "16:00", end: "17:00", location: "Prayer Labyrinth" }],
      books: [{ title: "Sample Psalms & Proverbs book", author: "An author", buy: "https://example.com", buyLabel: "Books on Bee" }] };
  }
  function demoBring(date, kind, what, name) {
    const s = D.sundays.find(x => x.date === date), first = name.split(" ")[0];
    if (kind === "Main" && s.style !== "Potluck") s.main = { kind, what: what || "Main dish", name: first }; else s.bringing.push({ kind, what, name: first });
    return D;
  }

  (async function load() {
    if (!C.API_URL) { D = demo(); return draw(); }
    try {
      // A copy from the last visit shows right away (only if it has Sundays), then the latest replaces it
      const cached = readLS("heirloom-sunday-v2"); if (cached && Date.now() - cached.at < 6 * 36e5 && cached.d && (cached.d.sundays || []).length) { D = cached.d; draw(); }
      const r = await (await fetch(C.API_URL, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify({ action: "churchPublic" }) })).json();
      if (!r.ok) throw new Error(r.error || "Couldn't load");
      D = r; draw(); try { localStorage.removeItem("heirloom-sunday-v1"); localStorage.setItem("heirloom-sunday-v2", JSON.stringify({ at: Date.now(), d: r })); } catch (e) { /* fine */ }
    } catch (e) { if (!D) app.innerHTML = `<p class="loading">We couldn't load this right now. <a href="">Try again</a></p>`; }
  })();
})();
