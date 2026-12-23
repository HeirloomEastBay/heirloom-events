/* Heirloom — a QR code for any link, made in the browser: HLQr.open({ url, title }). Downloads as SVG (sharp at any
   size, for flyers and print) or PNG. Uses vendor/qrcode.js, the same one the flyers use. */
(function () {
  const root = document.baseURI.replace(/[?#].*$/, "").replace(/[^/]*$/, "");
  let loading = null;
  const lib = () => window.qrcode ? Promise.resolve() : loading || (loading = new Promise((ok, no) => {
    const s = document.createElement("script"); s.src = root + "vendor/qrcode.js"; s.onload = ok; s.onerror = () => { loading = null; no(new Error("Couldn't load the QR maker")); }; document.head.appendChild(s); }));
  // One solid shape with the quiet border scanners need
  function svg(text) {
    const q = window.qrcode(0, "M"); q.addData(text); q.make();
    const n = q.getModuleCount(), m = 4, s = n + m * 2; let p = "";
    for (let r = 0; r < n; r++) for (let c = 0; c < n;) { if (!q.isDark(r, c)) { c++; continue; } let k = c; while (k < n && q.isDark(r, k)) k++; p += `M${c + m} ${r + m}h${k - c}v1h-${k - c}z`; c = k; }
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${s} ${s}" width="1000" height="1000" shape-rendering="crispEdges"><rect width="${s}" height="${s}" fill="#fff"/><path d="${p}" fill="#000"/></svg>`;
  }
  function save(blob, name) { const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }
  const fileName = t => (String(t || "event").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "event") + "-qr";
  const esc = s => String(s || "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  async function open(o) {
    await lib();
    const code = svg(o.url), svgBlob = new Blob([code], { type: "image/svg+xml" });
    let d = document.getElementById("qrDlg");
    if (!d) { d = document.createElement("dialog"); d.id = "qrDlg"; d.className = "qr-dlg"; document.body.appendChild(d); d.addEventListener("click", e => { if (e.target === d) d.close(); }); }
    d.innerHTML = `<h3>${esc(o.title)}</h3>${code}<p>${esc(o.url)}</p><div class="row"><button type="button" class="btn btn-primary" id="qSvg">SVG</button><button type="button" class="btn btn-outline" id="qPng">PNG</button></div><p>SVG stays sharp at any size, so it's best for flyers.</p><button type="button" class="btn btn-ghost" id="qX">Close</button>`;
    d.querySelector("#qX").onclick = () => d.close();
    d.querySelector("#qSvg").onclick = () => save(svgBlob, fileName(o.title) + ".svg");
    d.querySelector("#qPng").onclick = () => { const i = new Image(), u = URL.createObjectURL(svgBlob); i.onload = () => { const c = document.createElement("canvas"); c.width = c.height = 1200; const g = c.getContext("2d"); g.imageSmoothingEnabled = false; g.drawImage(i, 0, 0, 1200, 1200); URL.revokeObjectURL(u); c.toBlob(b => save(b, fileName(o.title) + ".png"), "image/png"); }; i.src = u; };
    d.showModal();
  }
  window.HLQr = { open, svg, lib };
})();
