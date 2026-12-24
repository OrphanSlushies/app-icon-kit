(() => {
  "use strict";
  const KIT = "1.7.0";

  // ---- symbols: 24-unit line drawings (stroke), a few filled
  const GLYPHS = {
    download: { label: "Download", d: "M12 4v11M7.5 10.5 12 15l4.5-4.5M5 19.5h14" },
    cloud: { label: "Cloud download", d: "M7 17.5a4.5 4.5 0 1 1 .9-8.9 5.5 5.5 0 0 1 10.6 2.2A3.4 3.4 0 0 1 17.5 17.5M12 11.5v8M9.5 17 12 19.5l2.5-2.5" },
    play: { label: "Play", d: "M8.5 5.8v12.4L18.5 12z", fill: true },
    clock: { label: "Watch later", d: "M12 7.5V12l3 1.8M20.5 12a8.5 8.5 0 1 1-17 0 8.5 8.5 0 0 1 17 0z" },
    film: { label: "Video", d: "M4 5h16v14H4zM8 5v14M16 5v14M4 9.5h4M4 14.5h4M16 9.5h4M16 14.5h4" },
    image: { label: "Image", d: "M4.5 5h15v14h-15zM4.5 16l4.5-4.5 4 4 2.5-2.5 4 4M15.6 9.4h.01" },
    gamepad: { label: "Games", d: "M7.5 8.5h9a4 4 0 0 1 3.9 4.8l-.7 3.4a2 2 0 0 1-3.4 1L14.5 15.9h-5l-1.8 1.8a2 2 0 0 1-3.4-1l-.7-3.4a4 4 0 0 1 3.9-4.8zM8.5 11v3M7 12.5h3M15.5 12h.01M17 13.6h.01" },
    folder: { label: "Folder", d: "M3.5 7.5a2 2 0 0 1 2-2h4l2 2.2h7a2 2 0 0 1 2 2v7.8a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z" },
    list: { label: "List", d: "M9 7h11M9 12h11M9 17h11M4.6 7h.01M4.6 12h.01M4.6 17h.01" },
    sort: { label: "Sort", d: "M7.5 19V5M4 8.5 7.5 5 11 8.5M16.5 5v14M13 15.5l3.5 3.5 3.5-3.5" },
    bolt: { label: "Fast", d: "M13.5 3 6 13.5h5.5L10.5 21 18 10.5h-5.5z", fill: true },
    sparkle: { label: "Sparkle", d: "M12 3.5l2 5.5 5.5 2-5.5 2-2 5.5-2-5.5-5.5-2 5.5-2z", fill: true },
    palette: { label: "Palette", d: "M12 3.5a8.5 8.5 0 0 0 0 17c1.2 0 1.9-.8 1.9-1.8 0-.5-.2-.9-.5-1.3-.3-.3-.5-.8-.5-1.3 0-1 .8-1.8 1.9-1.8h2.2a3.5 3.5 0 0 0 3.5-3.5C20.5 7 16.7 3.5 12 3.5zM7.8 12.2h.01M9.4 8.1h.01M14.4 7.9h.01" },
  };

  const ACCENTS = [
    { name: "Glass blue", hex: "#2f8cff" }, { name: "Teal", hex: "#14b8a6" }, { name: "Cyan", hex: "#06b6d4" },
    { name: "Violet", hex: "#8b5cf6" }, { name: "Pink", hex: "#ec4899" }, { name: "Coral", hex: "#ff5a5f" },
    { name: "Amber", hex: "#f59e0b" }, { name: "Green", hex: "#22c55e" }, { name: "Graphite", hex: "#64748b" },
  ];

  function blank() { return { id: null, name: "New app", glyph: "download", accent: "#2f8cff", scale: 56, version: "1.0.0", custom: null, link: null, style: "mono", letters: "" }; }
  function clone(a) { return { id: a.id || null, name: a.name || "App", glyph: a.glyph || "download", accent: a.accent || "#2f8cff", scale: Number(a.scale) || 56, version: a.version || "1.0.0", custom: a.custom || null, link: a.link || null, style: a.style === "glass" || a.style === "letters" ? a.style : "mono", letters: typeof a.letters === "string" ? a.letters : "" }; }
  function bodyOf(a) { return { name: a.name, glyph: a.glyph, accent: a.accent, scale: a.scale, version: a.version, custom: a.custom || null, style: a.style || "mono", letters: a.letters || "" }; }
  function slug(s) { return (s || "app").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "app"; }
  function say(msg, kind) { const s = $("status"); s.textContent = msg; s.className = "status" + (kind ? " " + kind : ""); }

  // ---------------------------------------------------------------- colour helpers
  function rgb(hex) { const h = hex.replace("#", ""); const n = parseInt(h.length === 3 ? h.replace(/./g, "$&$&") : h, 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  function mix(hex, other, t) { const a = rgb(hex), b = rgb(other); return "rgb(" + a.map((v, i) => Math.round(v + (b[i] - v) * t)).join(",") + ")"; }

  // ---------------------------------------------------------------- shapes
  function squircle(ctx, x, y, w, n) {
    const cx = x + w / 2, cy = y + w / 2, r = w / 2, N = 160;
    ctx.beginPath();
    for (let i = 0; i <= N; i++) {
      const t = (i / N) * Math.PI * 2, c = Math.cos(t), s = Math.sin(t);
      const px = cx + r * Math.sign(c) * Math.pow(Math.abs(c), 2 / n);
      const py = cy + r * Math.sign(s) * Math.pow(Math.abs(s), 2 / n);
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
  }
  function rounded(ctx, x, y, w, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + w, r); ctx.arcTo(x + w, y + w, x, y + w, r);
    ctx.arcTo(x, y + w, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }

  // Geometry for each target. "mac": Apple grid. "tile": Windows / web. "ext": Chrome extension. "full": no rounding.
  function geometry(S, target) {
    if (target === "mac") { const w = S * 824 / 1024; return { x: (S - w) / 2, y: (S - w) / 2 - S * 0.008, w, shape: "squircle", shadow: S >= 32 }; }
    if (target === "ext") { const m = S >= 48 ? S * 0.125 : S * 0.06; return { x: m, y: m, w: S - 2 * m, shape: "round", shadow: false }; }
    if (target === "full") return { x: 0, y: 0, w: S, shape: "square", shadow: false };
    const m = S <= 24 ? 0 : S * 0.04;
    return { x: m, y: m, w: S - 2 * m, shape: "round", shadow: false };
  }
  function shapePath(ctx, g) {
    if (g.shape === "squircle") squircle(ctx, g.x, g.y, g.w, 5);
    else if (g.shape === "round") rounded(ctx, g.x, g.y, g.w, g.w * 0.225);
    else { ctx.beginPath(); ctx.rect(g.x, g.y, g.w, g.w); }
  }

  // ---------------------------------------------------------------- custom logos
  const imgCache = new Map();
  function customImage(src, onReady) {
    if (!src) return null;
    const hit = imgCache.get(src);
    if (hit && hit.complete && hit.naturalWidth) return hit;
    if (!hit) {
      const im = new Image();
      im.onload = () => onReady && onReady();
      im.src = src;
      imgCache.set(src, im);
    }
    return null;
  }


  // ---------------------------------------------------------------- monogram style (1.3.0)
  // A dark tile tinted with the app colour, a coloured border, and two letters in the app colour.
  const MONO_FONT = '"Kit Inter", "Segoe UI", system-ui, sans-serif';
  function lettersOf(spec) {
    const own = String(spec.letters || "").replace(/\s+/g, "");
    if (own) return own.slice(0, 3);
    const words = String(spec.name || "App").replace(/[^A-Za-z0-9 ]+/g, " ").trim().split(/\s+/).filter(Boolean);
    if (!words.length) return "Ap";
    if (words.length === 1) return words[0][0].toUpperCase() + (words[0][1] || "").toLowerCase();
    return words[0][0].toUpperCase() + words[1][0].toLowerCase();
  }
  function drawMono(ctx, S, g, spec, target) {
    const acc = spec.accent || "#2f8cff", tiny = S <= 24, small = S <= 40;
    if (g.shadow) {
      ctx.save(); shapePath(ctx, g);
      ctx.shadowColor = "rgba(0,0,0,0.35)"; ctx.shadowBlur = S * 0.03; ctx.shadowOffsetY = S * 0.012;
      ctx.fillStyle = mix(acc, "#000000", 0.86); ctx.fill(); ctx.restore();
    }
    ctx.save(); shapePath(ctx, g); ctx.clip();
    const base = ctx.createLinearGradient(0, g.y, 0, g.y + g.w);
    base.addColorStop(0, mix(acc, "#05070c", 0.78)); base.addColorStop(1, mix(acc, "#05070c", 0.88));
    ctx.fillStyle = base; ctx.fillRect(g.x, g.y, g.w, g.w);
    ctx.restore();
    // border, drawn inside the tile
    if (g.shape !== "square" || target === "full") {
      const lw = Math.max(tiny ? 1.25 : 1.5, g.w * (tiny ? 0.07 : 0.042));
      const inset = { x: g.x + lw / 2, y: g.y + lw / 2, w: g.w - lw, shape: g.shape === "square" ? "round" : g.shape };
      if (target === "full") { inset.x = g.x + g.w * 0.1; inset.y = g.y + g.w * 0.1; inset.w = g.w * 0.8; }
      ctx.save(); shapePath(ctx, inset); ctx.lineWidth = lw; ctx.strokeStyle = mix(acc, "#ffffff", 0.08); ctx.stroke(); ctx.restore();
    }
    const scale = (spec.scale || 56) / 56;
    if (spec.custom) {
      const im = customImage(spec.custom, () => renderAll());
      if (im) {
        const box = g.w * 0.5 * scale, off = document.createElement("canvas");
        off.width = Math.max(1, Math.round(box)); off.height = off.width;
        const o = off.getContext("2d"), r = Math.min(off.width / im.naturalWidth, off.height / im.naturalHeight);
        const iw = im.naturalWidth * r, ih = im.naturalHeight * r;
        o.drawImage(im, (off.width - iw) / 2, (off.height - ih) / 2, iw, ih);
        o.globalCompositeOperation = "source-in"; o.fillStyle = mix(acc, "#ffffff", 0.22); o.fillRect(0, 0, off.width, off.height);
        ctx.drawImage(off, g.x + (g.w - box) / 2, g.y + (g.w - box) / 2, box, box);
      }
      return;
    }
    if (spec.style !== "letters") {
      // the app's symbol, drawn as a line icon in the app colour
      const gl = GLYPHS[spec.glyph] || GLYPHS.download, box = g.w * 0.56 * scale, k = box / 24;
      ctx.save();
      ctx.translate(g.x + (g.w - box) / 2, g.y + (g.w - box) / 2); ctx.scale(k, k);
      const p = new Path2D(gl.d), col = mix(acc, "#ffffff", 0.22);
      ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.strokeStyle = col; ctx.fillStyle = col;
      ctx.lineWidth = 2.1 * (tiny ? 1.45 : small ? 1.22 : 1);
      if (gl.fill) { ctx.fill(p); ctx.lineWidth = 1.4; }
      ctx.stroke(p);
      ctx.restore();
      return;
    }
    const txt = lettersOf(spec);
    let size = g.w * (txt.length > 2 ? 0.34 : 0.44) * scale * (tiny ? 1.12 : small ? 1.05 : 1);
    ctx.save();
    ctx.fillStyle = mix(acc, "#ffffff", 0.22);
    ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
    const fit = () => { ctx.font = "700 " + size + "px " + MONO_FONT; if ("letterSpacing" in ctx) ctx.letterSpacing = (-size * 0.03) + "px"; };
    fit();
    const maxW = g.w * 0.8;
    let m = ctx.measureText(txt);
    if (m.width > maxW) { size *= maxW / m.width; fit(); m = ctx.measureText(txt); }
    const asc = m.actualBoundingBoxAscent || size * 0.72, desc = m.actualBoundingBoxDescent || 0;
    const cy = g.y + g.w / 2 + (asc - desc) / 2 + g.w * 0.015;
    ctx.fillText(txt, g.x + g.w / 2, cy);
    ctx.restore();
  }

  // ---------------------------------------------------------------- the one drawing routine every icon uses
  function drawIcon(canvas, spec, target) {
    if ((spec.style || "mono") !== "glass") {
      const S = canvas.width, ctx = canvas.getContext("2d");
      ctx.clearRect(0, 0, S, S);
      drawMono(ctx, S, geometry(S, target), spec, target);
      return;
    }
    drawGlass(canvas, spec, target);
  }
  function drawGlass(canvas, spec, target) {
    const S = canvas.width, ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, S, S);
    const g = geometry(S, target), acc = spec.accent || "#2f8cff";
    const tiny = S <= 24, small = S <= 40;

    if (g.shadow) {
      ctx.save(); shapePath(ctx, g);
      ctx.shadowColor = "rgba(0,0,0,0.32)"; ctx.shadowBlur = S * 0.03; ctx.shadowOffsetY = S * 0.012;
      ctx.fillStyle = acc; ctx.fill(); ctx.restore();
    }
    ctx.save(); shapePath(ctx, g); ctx.clip();
    const base = ctx.createLinearGradient(0, g.y, 0, g.y + g.w);
    base.addColorStop(0, mix(acc, "#ffffff", 0.36)); base.addColorStop(0.55, acc); base.addColorStop(1, mix(acc, "#000000", 0.3));
    ctx.fillStyle = base; ctx.fillRect(g.x, g.y, g.w, g.w);
    const glow = ctx.createRadialGradient(g.x + g.w * 0.85, g.y + g.w * 1.02, 0, g.x + g.w * 0.85, g.y + g.w * 1.02, g.w * 0.75);
    glow.addColorStop(0, mix(acc, "#ffffff", 0.25).replace("rgb", "rgba").replace(")", ",0.45)")); glow.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = glow; ctx.fillRect(g.x, g.y, g.w, g.w);
    if (!tiny) {
      ctx.beginPath(); ctx.ellipse(g.x + g.w / 2, g.y - g.w * 0.12, g.w * 0.78, g.w * 0.56, 0, 0, Math.PI * 2);
      const hl = ctx.createLinearGradient(0, g.y, 0, g.y + g.w * 0.44);
      hl.addColorStop(0, "rgba(255,255,255,0.42)"); hl.addColorStop(1, "rgba(255,255,255,0.04)");
      ctx.fillStyle = hl; ctx.fill();
    }
    ctx.restore();
    if (!tiny && g.shape !== "square") {
      ctx.save(); shapePath(ctx, g); ctx.clip();
      const lw = Math.max(1, S * 0.008);
      const rim = ctx.createLinearGradient(0, g.y, 0, g.y + g.w);
      rim.addColorStop(0, "rgba(255,255,255,0.7)"); rim.addColorStop(0.5, "rgba(255,255,255,0.18)"); rim.addColorStop(1, "rgba(255,255,255,0.32)");
      ctx.lineWidth = lw * 2; ctx.strokeStyle = rim; shapePath(ctx, g); ctx.stroke(); ctx.restore();
    }

    // symbol
    const box = g.w * (spec.scale || 56) / 100;
    const ox = g.x + (g.w - box) / 2, oy = g.y + (g.w - box) / 2;
    ctx.save();
    if (!tiny) { ctx.shadowColor = "rgba(0,0,0,0.25)"; ctx.shadowBlur = Math.max(1, g.w * 0.035); ctx.shadowOffsetY = Math.max(0.5, g.w * 0.014); }
    if (spec.custom) {
      const im = customImage(spec.custom, () => renderAll());
      if (im) {
        const off = document.createElement("canvas"); off.width = Math.max(1, Math.round(box)); off.height = off.width;
        const o = off.getContext("2d"), r = Math.min(off.width / im.naturalWidth, off.height / im.naturalHeight);
        const iw = im.naturalWidth * r, ih = im.naturalHeight * r;
        o.drawImage(im, (off.width - iw) / 2, (off.height - ih) / 2, iw, ih);
        o.globalCompositeOperation = "source-in"; o.fillStyle = "#ffffff"; o.fillRect(0, 0, off.width, off.height);
        ctx.drawImage(off, ox, oy, box, box);
      }
    } else {
      const gl = GLYPHS[spec.glyph] || GLYPHS.download, k = box / 24;
      ctx.translate(ox, oy); ctx.scale(k, k);
      const p = new Path2D(gl.d);
      ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.strokeStyle = "#ffffff"; ctx.fillStyle = "#ffffff";
      ctx.lineWidth = 2.1 * (tiny ? 1.35 : small ? 1.18 : 1);
      if (gl.fill) { ctx.fill(p); ctx.lineWidth = 1.4; }
      ctx.stroke(p);
    }
    ctx.restore();
  }
  window.drawIcon = drawIcon; // used by the build to render the app's own icon

  function offscreen(S, spec, target) { const c = document.createElement("canvas"); c.width = S; c.height = S; drawIcon(c, spec, target); return c; }

  // ---------------------------------------------------------------- file formats
  function pngBytes(canvas) {
    return new Promise((res, rej) => canvas.toBlob((b) => (b ? b.arrayBuffer().then((ab) => res(new Uint8Array(ab))) : rej(new Error("png"))), "image/png"));
  }
  function dibBytes(canvas) {
    const S = canvas.width, px = canvas.getContext("2d").getImageData(0, 0, S, S).data;
    const maskRow = Math.ceil(S / 32) * 4, size = 40 + S * S * 4 + maskRow * S;
    const out = new Uint8Array(size), dv = new DataView(out.buffer);
    dv.setUint32(0, 40, true); dv.setInt32(4, S, true); dv.setInt32(8, S * 2, true); dv.setUint16(12, 1, true); dv.setUint16(14, 32, true);
    dv.setUint32(20, S * S * 4 + maskRow * S, true);
    let o = 40;
    for (let y = S - 1; y >= 0; y--) {
      for (let x = 0; x < S; x++) { const i = (y * S + x) * 4; out[o++] = px[i + 2]; out[o++] = px[i + 1]; out[o++] = px[i]; out[o++] = px[i + 3]; }
    }
    return out; // AND mask stays zero: alpha decides
  }
  async function buildIco(spec) {
    const sizes = [16, 24, 32, 48, 64, 128, 256], parts = [];
    for (const S of sizes) { const c = offscreen(S, spec, "tile"); parts.push({ S, bytes: S <= 48 ? dibBytes(c) : await pngBytes(c) }); }
    const head = 6 + 16 * parts.length, total = head + parts.reduce((n, p) => n + p.bytes.length, 0);
    const out = new Uint8Array(total), dv = new DataView(out.buffer);
    dv.setUint16(2, 1, true); dv.setUint16(4, parts.length, true);
    let off = head;
    parts.forEach((p, i) => {
      const e = 6 + i * 16;
      out[e] = p.S >= 256 ? 0 : p.S; out[e + 1] = p.S >= 256 ? 0 : p.S;
      dv.setUint16(e + 4, 1, true); dv.setUint16(e + 6, 32, true); dv.setUint32(e + 8, p.bytes.length, true); dv.setUint32(e + 12, off, true);
      out.set(p.bytes, off); off += p.bytes.length;
    });
    return out;
  }
  async function buildIcns(spec) {
    const entries = [["icp4", 16], ["icp5", 32], ["icp6", 64], ["ic07", 128], ["ic08", 256], ["ic09", 512], ["ic10", 1024], ["ic11", 32], ["ic12", 64], ["ic13", 256], ["ic14", 512]];
    const cache = {}, parts = [];
    for (const [type, S] of entries) { if (!cache[S]) cache[S] = await pngBytes(offscreen(S, spec, "mac")); parts.push([type, cache[S]]); }
    const total = 8 + parts.reduce((n, p) => n + 8 + p[1].length, 0);
    const out = new Uint8Array(total), dv = new DataView(out.buffer), enc = new TextEncoder();
    out.set(enc.encode("icns"), 0); dv.setUint32(4, total);
    let off = 8;
    parts.forEach(([type, bytes]) => { out.set(enc.encode(type), off); dv.setUint32(off + 4, bytes.length + 8); out.set(bytes, off + 8); off += 8 + bytes.length; });
    return out;
  }
  window.buildIco = buildIco; // used by the build

  function readme(a) {
    return [
      a.name + " icons v" + a.version + "  (App Icon Kit v" + KIT + ")",
      "",
      "mac/AppIcon.icns              Mac apps. Replace Resources/AppIcon.icns, then run the app's build again.",
      "mac/AppIcon-1024.png          The Mac icon as a single large picture.",
      "windows/AppIcon.ico           Windows programs. Use it as the program's icon when building (e.g. RomTools.ico).",
      "windows/AppIcon-256.png       The Windows tile as a picture.",
      "chrome-extension/iconNN.png   Chrome extensions. In manifest.json:",
      '                                "icons": { "16": "icons/icon16.png", "32": "icons/icon32.png", "48": "icons/icon48.png", "128": "icons/icon128.png" },',
      '                                "action": { "default_icon": { "16": "icons/icon16.png", "32": "icons/icon32.png" } }',
      "web/                          favicon-16.png, favicon-32.png, apple-touch-icon.png (180), icon-192.png, icon-512.png",
      "master/                       1024 tile and 1024 full square for anything else",
      "icon-spec.json                The settings that made these icons (symbol, colour, size).",
      "",
    ].join("\r\n");
  }

  async function addPack(zip, a) {
    const dir = zip.folder(slug(a.name) + "-icons-v" + a.version);
    dir.file("mac/AppIcon.icns", await buildIcns(a));
    dir.file("mac/AppIcon-1024.png", await pngBytes(offscreen(1024, a, "mac")));
    dir.file("windows/AppIcon.ico", await buildIco(a));
    dir.file("windows/AppIcon-256.png", await pngBytes(offscreen(256, a, "tile")));
    for (const S of [16, 32, 48, 128]) dir.file("chrome-extension/icon" + S + ".png", await pngBytes(offscreen(S, a, "ext")));
    dir.file("web/favicon-16.png", await pngBytes(offscreen(16, a, "tile")));
    dir.file("web/favicon-32.png", await pngBytes(offscreen(32, a, "tile")));
    dir.file("web/apple-touch-icon.png", await pngBytes(offscreen(180, a, "full")));
    dir.file("web/icon-192.png", await pngBytes(offscreen(192, a, "tile")));
    dir.file("web/icon-512.png", await pngBytes(offscreen(512, a, "tile")));
    dir.file("master/icon-1024-tile.png", await pngBytes(offscreen(1024, a, "tile")));
    dir.file("master/icon-1024-square.png", await pngBytes(offscreen(1024, a, "full")));
    dir.file("icon-spec.json", JSON.stringify({ kit: KIT, ...bodyOf(a), custom: a.custom ? "(your own logo)" : null }, null, 2));
    dir.file("README.txt", readme(a));
  }

  // ---------------------------------------------------------------- app state
  const $ = (id) => document.getElementById(id);
  const $$ = (sel) => Array.from(document.querySelectorAll(sel));
  const store = window.kit || null;   // bridge to the Windows side (missing in a plain browser)
  const SELF = "app-icon-kit";
  let apps = [];
  let draft = blank();
  let savedJson = "";
  let ready = false;
  let busy = false;
  const liveVer = {};   // id -> { local, repo, latest } read from the real app / GitHub

  const stateOf = (a) => JSON.stringify({ b: bodyOf(a), l: a.link || null });
  const sigOf = (a) => JSON.stringify(["r4", a.name, a.accent, a.glyph, a.scale, a.style || "mono", a.letters || "", a.custom ? a.custom.length : 0, a.link && a.link.repo || "", a.link && a.link.kind === "chrome" ? (a.link.skipLocal ? "-" : a.link.folder || "") : ""]);
  const pendingApps = () => apps.filter((a) => a.link && a.appliedSig !== sigOf(a));
  const isDirty = () => stateOf(draft) !== savedJson;

  let toastTimer = 0;
  function toast(msg) { const t = $("toast"); t.textContent = msg; t.classList.add("on"); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove("on"), 3200); }

  // ---------------------------------------------------------------- window + look
  if (store) {
    const maxIcon = (m) => { $("wcMax").innerHTML = m
      ? '<svg viewBox="0 0 10 10"><path d="M2.5 2.5V.5h7v7h-2"/><rect x=".5" y="2.5" width="7" height="7"/></svg>'
      : '<svg viewBox="0 0 10 10"><rect x=".5" y=".5" width="9" height="9"/></svg>'; $("wcMax").title = m ? "Restore" : "Maximize"; };
    $("wcMin").addEventListener("click", () => store.win("min"));
    $("wcMax").addEventListener("click", async () => maxIcon(await store.win("max")));
    $("wcClose").addEventListener("click", () => store.win("close"));
    store.onMax(maxIcon);
    document.querySelector(".titlebar").addEventListener("dblclick", (e) => { if (!e.target.closest(".wc")) store.win("max").then(maxIcon); });
  }
  const scrim = $("scrim");
  const openPanel = (el) => { el.classList.add("open"); scrim.classList.add("on"); };
  const closePanels = () => { $$(".drawer.open").forEach((e) => e.classList.remove("open")); scrim.classList.remove("on"); };
  scrim.addEventListener("click", closePanels);
  $$("[data-close]").forEach((b) => b.addEventListener("click", closePanels));
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") closePanels(); });
  $("settingsBtn").addEventListener("click", () => openPanel($("settings")));
  function paintLook() {
    const t = window.AIK_theme.get();
    $$("#uiSel button").forEach((b) => b.classList.toggle("on", b.dataset.ui === t.ui));
    $$("#modeSel button").forEach((b) => b.classList.toggle("on", b.dataset.m === t.mode));
    $("modeRow").classList.toggle("hidden", t.ui !== "clean");
  }
  $$("#uiSel button").forEach((b) => b.addEventListener("click", () => { window.AIK_theme.set({ ui: b.dataset.ui }); paintLook(); }));
  $$("#modeSel button").forEach((b) => b.addEventListener("click", () => { window.AIK_theme.set({ mode: b.dataset.m }); paintLook(); }));
  paintLook();

  // The kit's own name and icon come from its own entry, like every other app.
  async function paintSelf(push) {
    const me = (draft.id === SELF ? draft : apps.find((a) => a.id === SELF)) || { name: "App Icon Kit", glyph: "palette", accent: "#06b6d4", scale: 58 };
    $("tbName").textContent = me.name;
    document.title = me.name;
    drawIcon($("tbIcon"), me, "tile");
    if (push && store) { await fontReady; try { await store.brand(me.name, await pngBytes(offscreen(256, me, "tile"))); } catch (e) { /* window icon is cosmetic */ } }
  }

  // ---------------------------------------------------------------- editor
  function buildGlyphs() {
    const box = $("glyphs");
    Object.entries(GLYPHS).forEach(([key, g]) => {
      const b = document.createElement("button");
      b.type = "button"; b.className = "gbtn"; b.dataset.key = key; b.title = g.label; b.setAttribute("aria-label", g.label);
      const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      svg.setAttribute("viewBox", "0 0 24 24");
      const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
      path.setAttribute("d", g.d); path.setAttribute("fill", g.fill ? "currentColor" : "none"); path.setAttribute("stroke", "currentColor");
      path.setAttribute("stroke-width", "2"); path.setAttribute("stroke-linecap", "round"); path.setAttribute("stroke-linejoin", "round");
      svg.appendChild(path); b.appendChild(svg);
      b.addEventListener("click", () => { draft.glyph = key; draft.custom = null; changed(); });
      box.appendChild(b);
    });
  }

  function buildSwatches() {
    const box = $("swatches");
    ACCENTS.forEach((a) => {
      const b = document.createElement("button");
      b.type = "button"; b.className = "sw"; b.style.background = a.hex; b.dataset.hex = a.hex; b.title = a.name; b.setAttribute("aria-label", a.name);
      b.addEventListener("click", () => { draft.accent = a.hex; changed(); });
      box.appendChild(b);
    });
    const lab = document.createElement("label"); lab.className = "custom-color"; lab.htmlFor = "customColor";
    const inp = document.createElement("input"); inp.type = "color"; inp.id = "customColor";
    inp.addEventListener("input", () => { draft.accent = inp.value; changed(); });
    lab.appendChild(inp); lab.appendChild(document.createTextNode("Any colour"));
    box.appendChild(lab);
  }

  function changed() { syncEditor(); renderAll(); }

  function syncEditor() {
    if (document.activeElement !== $("appName")) $("appName").value = draft.name;
    if (document.activeElement !== $("appVersion")) $("appVersion").value = draft.version;
    if (document.activeElement !== $("appLetters")) $("appLetters").value = draft.letters || "";
    $("appLetters").placeholder = lettersOf({ name: draft.name }) + " (auto)";
    const st = draft.style || "mono", letters = st === "letters";
    $$("#styleSel button").forEach((b) => b.classList.toggle("on", b.dataset.style === st));
    $("lettersField").classList.toggle("hidden", !letters);
    $("glyphs").classList.toggle("hidden", letters);
    $("sym-l").textContent = letters ? "Logo" : "Symbol";
    document.querySelector('label[for="scale"]').textContent = letters ? "Letter size" : "Symbol size";
    const vl = !!(draft.id && liveVer[draft.id]);
    $("appVersion").readOnly = vl;
    $("appVersion").title = vl ? "Read from the app itself" : "";
    $$(".gbtn").forEach((b) => b.setAttribute("aria-pressed", String(!draft.custom && b.dataset.key === draft.glyph)));
    $$(".sw").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.hex.toLowerCase() === draft.accent.toLowerCase())));
    $("customColor").value = /^#[0-9a-f]{6}$/i.test(draft.accent) ? draft.accent : "#2f8cff";
    $("scale").value = draft.scale; $("scaleOut").textContent = draft.scale + "%";
    $("customInfo").textContent = draft.custom ? "Using your own logo." : "";
    const dirty = isDirty();
    const label = draft.id ? (dirty ? (draft.link ? "Save and apply" : "Save changes") : "Saved") : (draft.link ? "Save and apply" : "Save app");
    $("saveBtn").lastChild.textContent = label;
    $("saveBtn").disabled = busy || !store || !ready || (!!draft.id && !dirty);
    $("delBtn").classList.toggle("hidden", Boolean(!draft.id || !store || draft.id === SELF));
  }

  function renderAll() {
    const name = draft.name || "App";
    $("headName").textContent = name;
    $("heroName").textContent = name; $("deskName").textContent = name; $("tabName").textContent = name;
    $("headSub").textContent = "v" + (draft.version || "?") + (draft.link ? (draft.link.kind === "chrome" ? " · Linked extension" : " · Linked app") : " · Not linked") + (draft.id && isDirty() ? " · Not saved" : "");
    drawIcon($("headIcon"), draft, "tile");
    drawIcon($("heroCanvas"), draft, "mac");
    drawIcon($("pvDock"), draft, "mac");
    drawIcon($("pvTask"), draft, "tile");
    drawIcon($("pvDesk"), draft, "tile");
    drawIcon($("pvChromeL"), draft, "ext");
    drawIcon($("pvChromeD"), draft, "ext");
    drawIcon($("pvTab"), draft, "tile");
    renderList();
    renderSuite();
    paintPending();
    if (draft.id === SELF) paintSelf(false);
  }

  function suiteApps() {
    const list = apps.map((a) => (a.id === draft.id ? draft : a));
    if (!draft.id) list.push(draft);
    return list;
  }

  function renderList() {
    const box = $("appList");
    box.replaceChildren();
    if (!apps.length && ready) {
      const d = document.createElement("div"); d.className = "empty"; d.textContent = "No apps yet. Press New app.";
      box.appendChild(d);
    }
    const list = apps.slice();
    if (!draft.id) list.push(draft);
    list.forEach((a) => {
      const shown = a.id === draft.id ? draft : a;
      const b = document.createElement("button"); b.type = "button"; b.className = "nav app" + (a === draft || a.id === draft.id ? " on" : "");
      b.title = shown.name;
      const c = document.createElement("canvas"); c.width = 52; c.height = 52; drawIcon(c, shown, "tile");
      const nm = document.createElement("span"); nm.className = "nm";
      const t = document.createElement("span"); t.textContent = a.id ? shown.name : shown.name + " (new)";
      const v = document.createElement("small");
      if (shown.link) { const dot = document.createElement("i"); dot.title = "Linked"; v.appendChild(dot); }
      v.appendChild(document.createTextNode("v" + shown.version + (shown.link ? " · linked" : "")));
      nm.append(t, v);
      b.append(c, nm);
      if (a.id === draft.id && a.id && isDirty()) { const d = document.createElement("span"); d.className = "dirty"; d.title = "Not saved"; b.appendChild(d); }
      if (a.id) b.addEventListener("click", () => select(a.id));
      box.appendChild(b);
    });
  }

  function renderSuite() {
    const row = $("suiteRow"), s16 = $("suiteSmall16"), s32 = $("suiteSmall32");
    row.replaceChildren(); s16.replaceChildren(); s32.replaceChildren();
    suiteApps().forEach((a) => {
      const it = document.createElement("div"); it.className = "suite-item";
      const c = document.createElement("canvas"); c.width = 160; c.height = 160; drawIcon(c, a, "mac");
      const n = document.createElement("span"); n.textContent = a.name;
      it.append(c, n); row.appendChild(it);
      const a16 = document.createElement("canvas"); a16.width = 16; a16.height = 16; drawIcon(a16, a, "tile"); a16.title = a.name; s16.appendChild(a16);
      const a32 = document.createElement("canvas"); a32.width = 32; a32.height = 32; drawIcon(a32, a, "tile"); a32.title = a.name; s32.appendChild(a32);
    });
  }

  function select(id) {
    const a = apps.find((x) => x.id === id);
    if (!a) return;
    if (draft.id !== id && isDirty() && (draft.id || draft.name !== "New app")) toast("Unsaved changes to " + draft.name + " were dropped.");
    draft = clone(a);
    savedJson = stateOf(draft);
    disarmDelete();
    say("");
    syncEditor(); renderAll(); paintLink();
  }

  // ---------------------------------------------------------------- linked app
  let inspectSeq = 0;
  async function paintLink() {
    const l = draft.link;
    const badge = $("linkBadge");
    badge.className = "badge" + (l ? " acc" : "");
    badge.textContent = !l ? "Not linked" : l.kind === "chrome" ? "Chrome extension" : "Reads it from the kit";
    $("linkPick").classList.toggle("hidden", Boolean(!!(l && l.kind === "brand")));
    $("linkPick").textContent = l && l.kind === "chrome" && l.folder ? "Change folder" : "Link a Chrome extension folder";
    $("linkRemove").classList.toggle("hidden", Boolean(!(l && l.kind === "chrome")));
    $("linkOpen").classList.toggle("hidden", Boolean(!l));
    $("linkRepo").classList.toggle("hidden", !!l);
    $("linkWhere").textContent = !l ? "Nothing yet. Save only changes the icon kit." : l.kind === "chrome" ? (l.skipLocal ? "GitHub only" : l.folder) : "…";
    paintLocal(); resetPublish();
    $("linkAppName").textContent = "—";
    $("repoRow").classList.toggle("hidden", !(l && l.kind === "chrome"));
    if (document.activeElement !== $("repoName")) $("repoName").value = (l && l.repo) || "";
    if (document.activeElement !== $("repoDir")) $("repoDir").value = (l && l.dir) || "";
    paintVer();
    $("linkHelp").textContent = !l
      ? "Link a Chrome extension folder and Save will also rename the extension and replace its icons. PC Housekeeping, ROM Tools and App Icon Kit are linked automatically."
      : "Save changes the name and icon in the app too.";
    if (!l || !store) return;
    const seq = ++inspectSeq;
    try {
      const r = await store.link.inspect(draft.id || slug(draft.name), l);
      if (seq !== inspectSeq) return;
      if (r.missing) { $("linkWhere").textContent = l.folder + "  (folder not found)"; $("linkHelp").textContent = "That folder is gone. Pick it again or unlink."; return; }
      $("linkWhere").textContent = r.where || "";
      $("linkAppName").textContent = r.appName || (l.kind === "brand" ? "Its own built-in name (not set from the kit yet)" : "—");
      $("linkHelp").textContent = "Save changes the name and icon in the app too. " + (r.when || "");
    } catch (e) {
      if (seq === inspectSeq) $("linkHelp").textContent = "Could not read the linked app: " + e.message;
    }
  }

  function paintVer() {
    const v = draft.id && liveVer[draft.id];
    if (!draft.link) { $("linkVer").textContent = "—"; return; }
    if (!v) { $("linkVer").textContent = "Checking…"; return; }
    const parts = [];
    if (v.local) parts.push((draft.link.kind === "chrome" ? "This folder " : "Installed ") + v.local);
    if (v.repo) parts.push("GitHub " + v.repo);
    if (v.repoError) parts.push("GitHub: " + v.repoError);
    $("linkVer").textContent = parts.join(" · ") || "Could not find the app's version";
    paintLocal();
  }

  // The copy of an extension on this PC: change it too, or leave it alone (GitHub only).
  function paintLocal() {
    const l = draft.link, on = !!(l && l.kind === "chrome" && l.folder);
    $("localRow").classList.toggle("hidden", !on);
    $("pubRow").classList.toggle("hidden", !(l && l.kind === "chrome" && l.repo));
    if (!on) return;
    $("localOn").checked = !l.skipLocal;
    $("localOn").disabled = !l.repo && !l.skipLocal;
    const v = draft.id && liveVer[draft.id], old = !!(v && v.oldCopy && !l.skipLocal);
    $("oldCopy").classList.toggle("hidden", !old);
    $("oldCopy").textContent = old ? "This copy is old: it is " + v.local + ", GitHub has " + v.repo + ". If Firefox gets this extension from GitHub, untick this." : "";
  }
  $("localOn").addEventListener("change", () => {
    const l = { ...draft.link };
    if ($("localOn").checked) delete l.skipLocal; else l.skipLocal = true;
    draft.link = l; changed(); paintLink();
  });
  $("linkRepo").addEventListener("click", () => {
    draft.link = { kind: "chrome", repo: "", dir: "", skipLocal: true };
    changed(); paintLink(); $("repoName").focus();
  });

  // The kit found the extension's folder in the repo: remember it (without touching other unsaved edits).
  function learnDir(id, repo, dir) {
    if (typeof dir !== "string") return false;
    const a = apps.find((x) => x.id === id);
    if (!a || !a.link || a.link.repo !== repo || (a.link.dir || "") === dir) return false;
    const before = a.link.dir || "";
    a.link = { ...a.link, dir };
    if (draft.id === id && draft.link && draft.link.repo === repo && (draft.link.dir || "") === before) {
      const clean = !isDirty();
      draft.link = { ...draft.link, dir };
      if (clean) savedJson = stateOf(draft);
      else { const s = JSON.parse(savedJson); if (s.l) s.l = { ...s.l, dir }; savedJson = JSON.stringify(s); }
      if (document.activeElement !== $("repoDir")) $("repoDir").value = dir;
    }
    return true;
  }

  // Publish update: the first click says what will go out, the second one publishes it.
  let pubPlan = null, pubSeq = 0;
  function resetPublish() {
    pubSeq++; pubPlan = null;
    $("pubBtn").textContent = "Publish update"; $("pubBtn").classList.remove("primary");
    $("pubNo").classList.add("hidden");
    $("pubMsg").textContent = "Raises the version and sends the new name and icon to Firefox.";
  }
  $("pubNo").addEventListener("click", resetPublish);
  $("pubBtn").addEventListener("click", async () => {
    if (!store || busy || !draft.id || !draft.link || !draft.link.repo) return;
    if (isDirty()) { $("pubMsg").textContent = "Save your changes first."; return; }
    const id = draft.id, l = draft.link, body = bodyOf(draft), plan = pubPlan;
    const seq = ++pubSeq, here = () => seq === pubSeq && draft.id === id;
    busy = true; syncEditor(); $("pubBtn").disabled = true; $("pubNo").classList.add("hidden");
    $("pubMsg").textContent = plan ? "Publishing " + plan.version + "…" : "Checking what Firefox has now…";
    try {
      const assets = await assetsFor(draft);
      if (!plan) {
        const p = await store.link.releasePlan(l, body, assets);
        if (learnDir(id, l.repo, p.dir)) await store.save(stored(apps));
        if (here()) {
          if (p.upToDate) { resetPublish(); $("pubMsg").textContent = "Firefox already has this name and icon (version " + p.current + ")."; }
          else {
            pubPlan = p;
            $("pubBtn").textContent = "Publish " + p.version; $("pubBtn").classList.add("primary"); $("pubNo").classList.remove("hidden");
            $("pubMsg").textContent = "Firefox goes from " + p.current + " to " + p.version + "." + (p.other.length ? " Careful: this also sends out other changes that are in the repo but not released yet (" + p.other.slice(0, 4).join(", ") + (p.other.length > 4 ? " and " + (p.other.length - 4) + " more" : "") + ")." : " Only the name and icon change.");
          }
        }
      } else {
        const r = await store.link.release(l, body, assets, plan);
        if (here()) { resetPublish(); $("pubMsg").textContent = r.message; }
        toast("Published " + body.name + " " + r.version);
        const cur = apps.find((a) => a.id === id);
        if (cur && l.skipLocal) { cur.appliedSig = sigOf(cur); await store.save(stored(apps)).catch(() => {}); }
        refreshVersions();
      }
    } catch (e) { if (here()) { resetPublish(); $("pubMsg").textContent = "Not published: " + e.message; } else toast("Not published: " + e.message); }
    $("pubBtn").disabled = false; busy = false; syncEditor(); paintPending();
  });

  // Ask every linked app for its real version; the newest one (installed or on GitHub) is shown everywhere.
  async function refreshVersions() {
    if (!store || !store.link.versions) return;
    let changedAny = false;
    await Promise.all(apps.filter((a) => a.link).map(async (a) => {
      try {
        const v = await store.link.versions(a.id, a.link);
        liveVer[a.id] = v;
        if (learnDir(a.id, a.link.repo, v.dir)) changedAny = true;
        if (v.latest && v.latest !== a.version) { a.version = v.latest; changedAny = true; }
      } catch (e) { liveVer[a.id] = { repoError: e.message }; }
    }));
    if (changedAny) { try { await store.save(stored(apps)); } catch (e) { say("Could not save the new versions: " + e.message, "err"); } }
    const cur = draft.id && apps.find((a) => a.id === draft.id);
    if (cur && cur.version !== draft.version) {
      if (isDirty()) draft.version = cur.version;           // keep the user's other edits
      else { draft = clone(cur); savedJson = stateOf(draft); }
      if (!isDirty()) savedJson = stateOf(draft);
      else savedJson = stateOf({ ...JSON.parse(savedJson).b, id: draft.id, version: cur.version, link: JSON.parse(savedJson).l });
    }
    syncEditor(); renderAll(); paintVer();
  }

  const setRepo = () => {
    if (!draft.link || draft.link.kind !== "chrome") return;
    const repo = $("repoName").value.trim().replace(/^https?:\/\/github\.com\//i, "").replace(/\.git$/i, "").replace(/\/+$/, "");
    const dir = $("repoDir").value.trim().replace(/^\/+|\/+$/g, "");
    const l = { ...draft.link };
    if (repo) { l.repo = repo; l.dir = dir; } else { delete l.repo; delete l.dir; }
    draft.link = l;
    syncEditor(); renderList(); paintLocal(); resetPublish();
  };
  $("repoName").addEventListener("input", setRepo);
  $("repoDir").addEventListener("input", setRepo);
  $("repoOpen").addEventListener("click", (e) => { e.preventDefault(); if (store && draft.link && draft.link.repo) store.open("https://github.com/" + draft.link.repo); });

  $("linkPick").addEventListener("click", async () => {
    if (!store) return;
    try {
      const r = await store.link.pick();
      if (!r) return;
      const was = draft.link && draft.link.kind === "chrome" ? draft.link : {};
      draft.link = { ...r.link, ...(was.repo ? { repo: was.repo, dir: was.dir || "" } : {}) };
      if (r.appName && !/^__MSG_/.test(r.appName)) draft.name = r.appName;
      if (r.version) draft.version = r.version;
      say("Linked to " + r.link.folder + ". Press Save to apply the icon (and any new name).", "ok");
      changed(); paintLink();
    } catch (e) { say(e.message, "err"); }
  });
  $("linkRemove").addEventListener("click", () => { draft.link = null; say("Unlinked. Press Save to keep it that way."); changed(); paintLink(); });
  $("linkOpen").addEventListener("click", () => { if (store && draft.link) store.link.open(draft.link); });

  const fontReady = (document.fonts && document.fonts.load) ? document.fonts.load('700 64px "Kit Inter"').catch(() => {}) : Promise.resolve();
  async function assetsFor(spec) {
    await fontReady;
    const png = {};
    for (const S of [16, 19, 24, 32, 38, 48, 64, 96, 128]) png[S] = await pngBytes(offscreen(S, spec, "ext"));
    return { png, tile256: await pngBytes(offscreen(256, spec, "tile")), ico: await buildIco(spec) };
  }

  // ---------------------------------------------------------------- saving (apps.json on this PC)
  function stored(list) { return list.map((a) => ({ id: a.id, ...bodyOf(a), link: a.link || null, linkChecked: true, linkVer: 2, appliedSig: a.appliedSig || null, order: a.order || 0, updated: a.updated || 0 })); }
  function newId(name) {
    const base = slug(name); let id = base, n = 2;
    while (apps.some((a) => a.id === id)) id = base + "-" + n++;
    return id;
  }

  async function save() {
    if (!store || !ready || busy) return;
    if (!draft.name.trim()) { say("Give the app a name.", "err"); return; }
    if (!/^\d+\.\d+\.\d+$/.test(draft.version)) { say("Version should look like 1.0.0.", "err"); return; }
    if (draft.custom && !customImage(draft.custom)) { say("Your logo is still loading. Try again in a second.", "err"); return; }
    if (draft.link && draft.link.kind === "chrome" && draft.link.skipLocal && !/^[\w.-]+\/[\w.-]+$/.test(draft.link.repo || "")) { say("Type the GitHub repo first, like owner/repo.", "err"); return; }
    busy = true; syncEditor();
    const next = apps.slice();
    const entry = { ...bodyOf(draft), link: draft.link || null, updated: Date.now() };
    let id = draft.id;
    if (id) {
      const i = next.findIndex((a) => a.id === id);
      next[i] = { ...next[i], ...entry, id };
    } else {
      id = newId(draft.name);
      next.push({ ...entry, id, order: Math.max(0, ...next.map((a) => a.order || 0)) + 1 });
    }
    try {
      await store.save(stored(next));
      apps = next.map((a) => ({ ...clone(a), order: a.order || 0, updated: a.updated || 0, appliedSig: a.appliedSig || null }));
      draft.id = id;
      savedJson = stateOf(draft);
      if (draft.link) {
        say("Saved. Applying to the app…");
        const assets = await assetsFor(draft);
        const lines = []; let bad = false, url = null;
        let restart = false;
        try { const r = await store.link.apply(id, draft.link, bodyOf(draft), assets); if (r.message) lines.push(r.message); if (r.warn) bad = true; if (r.restart) restart = true; }
        catch (e) { bad = true; lines.push("The app could not be updated: " + e.message); }
        if (draft.link.repo) {
          say(lines.join(" ") + " Pushing to GitHub…");
          try { const r = await store.link.push(draft.link, bodyOf(draft), assets); lines.push(r.message); url = r.url; learnDir(id, draft.link.repo, r.dir); }
          catch (e) { bad = true; lines.push("GitHub was not updated: " + e.message); }
        }
        say(lines.join(" "), bad ? "err" : "ok");
        if (!bad) { const cur = apps.find((a) => a.id === id); if (cur) { cur.appliedSig = sigOf(cur); store.save(stored(apps)).catch(() => {}); } }
        if (url) { const a = document.createElement("a"); a.href = "#"; a.textContent = "View the commit"; a.addEventListener("click", (ev) => { ev.preventDefault(); store.open(url); }); $("status").appendChild(a); }
        toast(bad ? "Saved, with a problem (see Linked app)" : "Saved and applied to " + draft.name);
        if (restart) { toast("Closing to change App Icon Kit's .exe. It opens again by itself."); setTimeout(() => store.finishExe().catch(() => {}), 2500); }
      } else { say("Saved.", "ok"); toast("Saved " + draft.name); }
      if (id === SELF) await paintSelf(true);
    } catch (e) {
      say("Could not save: " + e.message, "err");
    }
    busy = false;
    syncEditor(); renderAll(); paintLink();
  }

  let deleteArmed = false;
  function disarmDelete() { deleteArmed = false; $("delBtn").classList.remove("bad"); $("delBtn").lastChild.textContent = "Delete"; }
  async function del() {
    if (!store || !draft.id || draft.id === SELF) return;
    if (!deleteArmed) { deleteArmed = true; $("delBtn").classList.add("bad"); $("delBtn").lastChild.textContent = "Click again to delete"; return; }
    const id = draft.id, name = draft.name;
    disarmDelete();
    const next = apps.filter((a) => a.id !== id);
    try {
      await store.save(stored(next));
      apps = next;
      draft = blank(); savedJson = "";
      toast("Deleted " + name + " from the kit. The app itself is not changed.");
      if (apps.length) { select(apps[0].id); return; }
    } catch (e) { say("Could not delete: " + e.message, "err"); }
    syncEditor(); renderAll(); paintLink();
  }

  // ---------------------------------------------------------------- downloads
  async function offer(filename, list) {
    if (busy) return;
    if (!store) { say("Saving files only works in the App Icon Kit program.", "err"); return; }
    if (list.some((a) => a.custom && !customImage(a.custom))) { say("Your logo is still loading. Try again in a second.", "err"); return; }
    busy = true; syncEditor();
    toast("Building icons…");
    try {
      const zip = new JSZip();
      for (const a of list) await addPack(zip, a);
      const bytes = await zip.generateAsync({ type: "uint8array" });
      const r = await store.saveZip(filename, bytes);
      if (r.status === "saved") toast("Saved " + r.path); else toast("Download cancelled.");
    } catch (e) {
      say("Could not save the file: " + e.message, "err");
    }
    busy = false; syncEditor();
  }

  // ---------------------------------------------------------------- apply to all apps (1.3.0)
  function paintPending() {
    const n = ready ? pendingApps().length : 0;
    $("nPending").textContent = n ? String(n) : "";
    $("pendingBar").classList.toggle("hidden", !n || bulkRunning);
    $("pendingMsg").textContent = n === 1 ? "1 linked app hasn't got its new name or icon yet." : n + " linked apps haven't got their new names or icons yet (for example the new Suite icons).";
  }
  let bulkRunning = false;
  async function applyAll(all) {
    all = all === true;
    if (!store || bulkRunning || busy) return;
    if (isDirty() && draft.id) { say("Save or undo your changes to " + draft.name + " first.", "err"); return; }
    if (all || pendingApps().length) $("bulkAgain").classList.add("hidden");
    else if (apps.some((a) => a.link)) {   // 1.7.0: apps that already have their name and icon are skipped
      $("bulkBar").classList.remove("hidden", "warn"); $("bulkBar").classList.add("good"); $("bulkList").replaceChildren();
      $("bulkTitle").textContent = "Every linked app already has its name and icon."; $("bulkAgain").classList.remove("hidden");
      return;
    }
    const skipped = all ? 0 : apps.filter((a) => a.link).length - pendingApps().length;
    const list = (all ? apps.filter((a) => a.link) : pendingApps()).sort((x, y) => (x.id === SELF) - (y.id === SELF));   // the kit last: it may restart
    if (!list.length) { toast("No linked apps."); return; }
    bulkRunning = true; busy = true; syncEditor(); paintPending();
    $("bulkBar").classList.remove("hidden"); $("bulkBar").classList.remove("good", "warn");
    $("bulkTitle").textContent = "Applying to " + list.length + (list.length === 1 ? " app…" : " apps…");
    const out = $("bulkList"); out.replaceChildren();
    let fails = 0, restartSelf = false;
    for (const a of list) {
      const line = document.createElement("span"); line.textContent = a.name + ": working…"; out.appendChild(line);
      const parts = []; let bad = false;
      try {
        const assets = await assetsFor(a);
        try { const r = await store.link.apply(a.id, a.link, bodyOf(a), assets); parts.push(r.message); if (r.warn) bad = true; if (r.restart) restartSelf = true; } catch (e) { bad = true; parts.push("app not updated: " + e.message); }
        if (a.link.repo) {
          try { const repo = a.link.repo, r = await store.link.push(a.link, bodyOf(a), assets); parts.push(r.message); learnDir(a.id, repo, r.dir); } catch (e) { bad = true; parts.push("GitHub not updated: " + e.message); }
        }
      } catch (e) { bad = true; parts.push(e.message); }
      if (!bad) a.appliedSig = sigOf(a); else fails++;
      line.className = bad ? "err" : "ok";
      line.textContent = a.name + ": " + parts.filter(Boolean).join(" ");
    }
    try { await store.save(stored(apps)); } catch (e) { fails++; }
    $("bulkTitle").textContent = fails ? "Done, with " + fails + " problem" + (fails === 1 ? "" : "s") + ":" : (list.length === 1 ? "1 app updated" : list.length + " apps updated") + (skipped ? ", " + skipped + " already up to date:" : ":");
    $("bulkBar").classList.add(fails ? "warn" : "good");
    bulkRunning = false; busy = false;
    if (restartSelf) { $("bulkTitle").textContent += " App Icon Kit closes now to change its own .exe and opens again."; setTimeout(() => store.finishExe().catch(() => {}), 4000); }
    if (apps.some((a) => a.id === SELF)) paintSelf(true);
    syncEditor(); renderAll(); paintLink();
  }
  $("applyAll").addEventListener("click", () => applyAll());
  $("bulkAgain").addEventListener("click", () => applyAll(true));
  $("pendingApply").addEventListener("click", () => applyAll());
  $("bulkClose").addEventListener("click", () => $("bulkBar").classList.add("hidden"));
  $$("#styleSel button").forEach((b) => b.addEventListener("click", () => { draft.style = b.dataset.style; changed(); }));
  $("appLetters").addEventListener("input", (e) => { draft.letters = e.target.value.replace(/\s+/g, "").slice(0, 3); changed(); });

  // ---------------------------------------------------------------- self-update (1.5.0, same as PC Housekeeping)
  if (store && store.update) {
    let upd = null;
    const bar = $("updateBar");
    store.update.onAvailable((u) => {
      upd = u;
      $("updVer").textContent = u.version;
      $("updNotes").textContent = (u.notes || "").trim();
      $("updNotesBtn").classList.toggle("hidden", !(u.notes || "").trim());
      $("updState").textContent = "Version " + u.version + " is ready to install";
      bar.classList.remove("hidden");
    });
    $("updNotesBtn").addEventListener("click", (e) => { e.preventDefault(); $("updNotes").classList.toggle("hidden"); });
    $("updLater").addEventListener("click", () => bar.classList.add("hidden"));
    $("updBtn").addEventListener("click", async () => {
      if (!upd) return;
      $("updBtn").disabled = true; $("updBtn").textContent = "Installing… the app will restart";
      try { await store.update.install(upd.file); } catch (e) { toast(e.message); $("updBtn").disabled = false; $("updBtn").textContent = "Install update"; }
    });
    store.update.folder().then((f) => { $("updDir").textContent = f.dir; }).catch(() => {});
    $("updPick").addEventListener("click", async () => { const f = await store.update.pick(); $("updDir").textContent = f.dir; });
    $("updOpen").addEventListener("click", () => store.update.openFolder());
    $("updCheck").addEventListener("click", async () => {
      $("updCheck").disabled = true;
      try {
        const r = await store.update.check();
        if (!r.found) $("updState").textContent = r.missingDir ? "Can't find that folder" : "Up to date (checked " + new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) + ")";
      } catch (e) { $("updState").textContent = e.message; }
      $("updCheck").disabled = false;
    });
  }

  // ---------------------------------------------------------------- GitHub token (Settings)
  async function paintGh() {
    if (!store || !store.github) return;
    try {
      const s = await store.github.status();
      $("ghState").textContent = !s.set ? "No token yet. Save won't push to GitHub." : s.login ? "Signed in to GitHub as " + s.login + "." : "Token saved, but GitHub said: " + s.error;
      $("ghClear").classList.toggle("hidden", !s.set);
    } catch (e) { $("ghState").textContent = e.message; }
  }
  $("ghSave").addEventListener("click", async () => {
    $("ghSave").disabled = true;
    try { const r = await store.github.set($("ghToken").value); $("ghToken").value = ""; toast("GitHub token saved (" + r.login + ")"); }
    catch (e) { $("ghState").textContent = e.message; $("ghSave").disabled = false; return; }
    $("ghSave").disabled = false; paintGh(); refreshVersions();
  });
  $("ghClear").addEventListener("click", async () => { await store.github.clear(); toast("GitHub token removed"); paintGh(); });
  $("ghNew").addEventListener("click", (e) => { e.preventDefault(); if (store) store.open("https://github.com/settings/personal-access-tokens/new"); });

  // ---------------------------------------------------------------- events
  $("appName").addEventListener("input", (e) => { draft.name = e.target.value; changed(); });
  $("appName").addEventListener("blur", (e) => { draft.name = e.target.value.trim() || "App"; changed(); });
  $("appVersion").addEventListener("input", (e) => { draft.version = e.target.value.trim(); changed(); });
  $("scale").addEventListener("input", (e) => { draft.scale = Number(e.target.value); changed(); });
  $("customFile").addEventListener("change", (e) => {
    const f = e.target.files && e.target.files[0];
    e.target.value = "";
    if (!f) return;
    if (f.size > 512 * 1024) { say("That file is over 512 KB. A simple SVG works best.", "err"); return; }
    const r = new FileReader();
    r.onload = () => { draft.custom = String(r.result); say("Your logo is shown in white, like the built-in symbols."); changed(); };
    r.readAsDataURL(f);
  });
  $("newApp").addEventListener("click", () => { draft = blank(); savedJson = ""; disarmDelete(); say(""); changed(); paintLink(); $("appName").focus(); $("appName").select(); });
  $("saveBtn").addEventListener("click", save);
  $("delBtn").addEventListener("click", del);
  $("zipOne").addEventListener("click", () => offer(slug(draft.name) + "-icons-v" + (draft.version || "1.0.0") + ".zip", [draft]));
  $("zipAll").addEventListener("click", () => offer("app-icons-suite-v" + KIT + ".zip", suiteApps()));
  $("openData").addEventListener("click", () => { if (store) store.openDataFolder(); });
  document.addEventListener("keydown", (e) => { if (e.ctrlKey && e.key.toLowerCase() === "s") { e.preventDefault(); if (!$("saveBtn").disabled) save(); } });

  // ---------------------------------------------------------------- start
  if (document.fonts && document.fonts.load) document.fonts.load('700 64px "Kit Inter"').then(() => { renderAll(); paintSelf(false); }).catch(() => {});
  buildGlyphs(); buildSwatches();
  $("verFoot").textContent = "App Icon Kit v" + KIT; $("aboutVer").textContent = KIT;
  draft = clone({ name: "ROM Tools", glyph: "download", accent: "#2f8cff", scale: 56, version: "1.0.0" });
  savedJson = stateOf(draft);
  syncEditor(); renderAll(); paintSelf(false);

  if (!store) { ready = true; syncEditor(); renderAll(); return; }
  store.load().then((list) => {
    apps = list.map((a) => ({ ...clone(a), order: a.order || 0, updated: a.updated || 0, appliedSig: a.appliedSig || null })).sort((x, y) => x.order - y.order);
    ready = true;
    store.where().then((p) => { $("dataPath").textContent = p; }).catch(() => {});
    paintSelf(true);
    refreshVersions();
    paintGh();
    if (apps.length) select((apps.find((a) => a.id !== SELF) || apps[0]).id); else { syncEditor(); renderAll(); paintLink(); }
  }).catch((e) => { ready = false; say("Could not load your apps: " + e.message, "err"); syncEditor(); renderAll(); });
})();
