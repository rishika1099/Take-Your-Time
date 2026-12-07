// Runs in the page's own world on meet.google.com, before Meet's code.
// It wraps the camera so the badge, name card and quick phrases are drawn onto
// the user's own outgoing video. Nothing else on the page is read or changed,
// and no audio is touched.
(() => {
  if (window.__tytInstalled) return;
  window.__tytInstalled = true;
  if (typeof MediaDevices === "undefined" || !MediaDevices.prototype.getUserMedia) return;

  const state = {
    badge: false,
    nameCard: false,
    caption: null,
    settings: { name: "", subtitle: "", badgeText: "Still talking, one sec", accent: "#1f7a68" }
  };
  let wrappedCount = 0;

  window.addEventListener("message", (e) => {
    if (e.source !== window || !e.data || e.data.__tyt !== "content") return;
    if (e.data.type === "state") Object.assign(state, e.data.state);
    if (e.data.type === "hello") announce();
  });
  function announce() {
    window.postMessage({ __tyt: "page", type: "status", wrapped: wrappedCount > 0 }, "*");
  }

  // ---------- camera wrapping ----------
  const origGUM = MediaDevices.prototype.getUserMedia;
  MediaDevices.prototype.getUserMedia = async function (constraints) {
    const stream = await origGUM.call(this, constraints);
    try {
      return wrapStream(stream);
    } catch (err) {
      console.warn("[Take Your Time] could not add overlay, using the plain camera", err);
      return stream;
    }
  };

  function wrapStream(stream) {
    const vt = stream.getVideoTracks()[0];
    if (!vt) return stream;
    const out = processTrack(vt);
    if (!out) return stream;
    wrappedCount++;
    announce();
    return new MediaStream([...stream.getAudioTracks(), out]);
  }

  function overlayActive() {
    return state.badge || state.nameCard || !!state.caption;
  }

  function processTrack(vt) {
    if (typeof MediaStreamTrackProcessor === "undefined" || typeof MediaStreamTrackGenerator === "undefined") {
      return null; // older Chrome: fall back to the plain camera
    }
    const processor = new MediaStreamTrackProcessor({ track: vt });
    const generator = new MediaStreamTrackGenerator({ kind: "video" });
    let canvas = null, ctx = null;

    const transformer = new TransformStream({
      transform(frame, controller) {
        if (!overlayActive()) { controller.enqueue(frame); return; }
        const w = frame.displayWidth, h = frame.displayHeight;
        if (!canvas || canvas.width !== w || canvas.height !== h) {
          canvas = new OffscreenCanvas(w, h);
          ctx = canvas.getContext("2d");
        }
        ctx.drawImage(frame, 0, 0, w, h);
        try { drawOverlay(ctx, w, h); } catch (err) { /* never break the camera over a drawing error */ }
        const init = { timestamp: frame.timestamp };
        if (frame.duration != null) init.duration = frame.duration;
        const next = new VideoFrame(canvas, init);
        frame.close();
        controller.enqueue(next);
      }
    });
    processor.readable.pipeThrough(transformer).pipeTo(generator.writable).catch(() => {});

    // Make the new track behave like the camera track for Meet.
    const genStop = generator.stop.bind(generator);
    generator.stop = () => { genStop(); vt.stop(); };
    vt.addEventListener("ended", () => { try { genStop(); } catch {} });
    generator.getSettings = () => vt.getSettings();
    generator.getConstraints = () => vt.getConstraints();
    generator.applyConstraints = (c) => vt.applyConstraints(c);
    if (vt.getCapabilities) generator.getCapabilities = () => vt.getCapabilities();
    try { Object.defineProperty(generator, "label", { get: () => vt.label }); } catch {}
    return generator;
  }

  // ---------- drawing ----------
  const FONT = '"Google Sans", "Segoe UI", system-ui, -apple-system, sans-serif';

  function fitFont(ctx, text, weight, size, maxWidth) {
    let s = size;
    ctx.font = `${weight} ${s}px ${FONT}`;
    while (ctx.measureText(text).width > maxWidth && s > 10) {
      s -= 1;
      ctx.font = `${weight} ${s}px ${FONT}`;
    }
    return s;
  }

  function wrapLines(ctx, text, maxWidth, maxLines) {
    const words = text.split(/\s+/);
    const lines = [];
    let line = "";
    for (const w of words) {
      const test = line ? line + " " + w : w;
      if (ctx.measureText(test).width > maxWidth && line) { lines.push(line); line = w; }
      else line = test;
    }
    if (line) lines.push(line);
    if (lines.length > maxLines) {
      lines.length = maxLines;
      lines[maxLines - 1] = lines[maxLines - 1].replace(/\s*\S*$/, "") + "...";
    }
    return lines;
  }

  function drawOverlay(ctx, w, h) {
    const u = h / 720; // scale unit: 1 at 720p
    const accent = state.settings.accent || "#1f7a68";
    ctx.textBaseline = "middle";

    // "Still talking" badge, top center, with a gently pulsing dot
    if (state.badge) {
      const text = state.settings.badgeText || "Still talking, one sec";
      const size = fitFont(ctx, text, 700, 34 * u, w * 0.7);
      const tw = ctx.measureText(text).width;
      const dot = 12 * u, padX = 26 * u, gap = 14 * u, bh = size + 30 * u;
      const bw = padX + dot + gap + tw + padX;
      const x = (w - bw) / 2, y = 28 * u;
      ctx.fillStyle = accent;
      ctx.beginPath(); ctx.roundRect(x, y, bw, bh, bh / 2); ctx.fill();
      const pulse = 0.55 + 0.45 * Math.sin(performance.now() / 350);
      ctx.fillStyle = `rgba(255,255,255,${pulse.toFixed(2)})`;
      ctx.beginPath(); ctx.arc(x + padX + dot / 2, y + bh / 2, dot / 2, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.fillText(text, x + padX + dot + gap, y + bh / 2 + 1 * u);
    }

    // Quick phrase caption, bottom center
    let captionTop = h;
    if (state.caption) {
      ctx.font = `600 ${30 * u}px ${FONT}`;
      const maxW = w * 0.82;
      const lines = wrapLines(ctx, state.caption, maxW, 2);
      const lh = 40 * u, padX = 24 * u, padY = 16 * u;
      const bw = Math.min(maxW, Math.max(...lines.map((l) => ctx.measureText(l).width))) + padX * 2;
      const bh = lines.length * lh + padY * 2;
      const x = (w - bw) / 2, y = h - bh - 28 * u;
      captionTop = y;
      ctx.fillStyle = "rgba(10, 20, 22, 0.78)";
      ctx.beginPath(); ctx.roundRect(x, y, bw, bh, 14 * u); ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.textAlign = "center";
      lines.forEach((l, i) => ctx.fillText(l, w / 2, y + padY + lh * i + lh / 2));
      ctx.textAlign = "left";
    }

    // Name card, lower third on the left (above the caption if both are up)
    if (state.nameCard && state.settings.name) {
      const name = state.settings.name, sub = state.settings.subtitle || "";
      const nameSize = fitFont(ctx, name, 700, 40 * u, w * 0.55);
      const nw = ctx.measureText(name).width;
      let sw = 0, subSize = 24 * u;
      if (sub) { subSize = fitFont(ctx, sub, 500, 24 * u, w * 0.55); sw = ctx.measureText(sub).width; }
      const bar = 8 * u, padX = 22 * u, padY = 16 * u;
      const bh = padY * 2 + nameSize + (sub ? subSize + 8 * u : 0);
      const bw = bar + padX * 2 + Math.max(nw, sw);
      const x = 28 * u;
      const y = Math.min(h - bh - 32 * u, captionTop - bh - 16 * u);
      ctx.fillStyle = "rgba(10, 20, 22, 0.78)";
      ctx.beginPath(); ctx.roundRect(x, y, bw, bh, 10 * u); ctx.fill();
      ctx.fillStyle = accent;
      ctx.fillRect(x, y, bar, bh);
      ctx.fillStyle = "#ffffff";
      ctx.font = `700 ${nameSize}px ${FONT}`;
      ctx.fillText(name, x + bar + padX, y + padY + nameSize / 2);
      if (sub) {
        ctx.fillStyle = "rgba(255,255,255,0.82)";
        ctx.font = `500 ${subSize}px ${FONT}`;
        ctx.fillText(sub, x + bar + padX, y + padY + nameSize + 8 * u + subSize / 2);
      }
    }
  }

  // exposed only for the local test page
  window.__tytDrawOverlay = drawOverlay;
  window.__tytState = state;
})();
