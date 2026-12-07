/* global TYT_DEFAULTS, chrome */
// Runs in the extension's own world on meet.google.com.
// Owns the on/off state, the hotkeys and the small control panel, and tells
// the page script (inject.js) what to draw on the video.
(() => {
  let settings = { ...TYT_DEFAULTS };
  const state = { badge: false, nameCard: false, caption: null };
  const timers = {};
  let videoWrapped = false;

  // ---------- state ----------
  function push() {
    window.postMessage({ __tyt: "content", type: "state", state: { ...state, settings } }, "*");
    render();
  }
  function setTimer(key, seconds, fn) {
    clearTimeout(timers[key]);
    if (seconds > 0) timers[key] = setTimeout(fn, seconds * 1000);
  }
  function toggleBadge(force) {
    state.badge = typeof force === "boolean" ? force : !state.badge;
    if (state.badge) setTimer("badge", Number(settings.badgeSeconds) || 0, () => { state.badge = false; push(); });
    else clearTimeout(timers.badge);
    push();
  }
  function toggleNameCard() {
    if (!settings.name.trim()) { openSettings(); toast("Add your name in settings first"); return; }
    state.nameCard = !state.nameCard;
    if (state.nameCard) setTimer("name", Number(settings.nameCardSeconds) || 0, () => { state.nameCard = false; push(); });
    else clearTimeout(timers.name);
    push();
  }
  function showPhrase(text) {
    if (state.caption === text) { state.caption = null; clearTimeout(timers.caption); push(); return; }
    state.caption = text;
    setTimer("caption", Number(settings.phraseSeconds) || 6, () => { state.caption = null; push(); });
    push();
  }

  // ---------- settings ----------
  function loadSettings() {
    chrome.storage.sync.get(TYT_DEFAULTS).then((s) => {
      settings = { ...TYT_DEFAULTS, ...s };
      if (!Array.isArray(settings.phrases)) settings.phrases = TYT_DEFAULTS.phrases;
      if (panel) panel.classList.toggle("collapsed", !!settings.panelCollapsed);
      push();
    }).catch(() => push());
  }
  chrome.storage.onChanged.addListener((changes, area) => { if (area === "sync") loadSettings(); });
  function openSettings() {
    try { chrome.runtime.sendMessage({ type: "tyt-open-settings" }); } catch {}
  }

  // ---------- page script handshake ----------
  window.addEventListener("message", (e) => {
    if (e.source !== window || !e.data || e.data.__tyt !== "page") return;
    if (e.data.type === "status") { videoWrapped = !!e.data.wrapped; push(); }
  });
  window.postMessage({ __tyt: "content", type: "hello" }, "*");

  // ---------- hotkeys: Alt+S badge, Alt+N name card, Alt+1..9 phrases ----------
  window.addEventListener("keydown", (e) => {
    if (!e.altKey || e.ctrlKey || e.metaKey || e.repeat) return;
    if (e.code === "KeyS") { e.preventDefault(); e.stopPropagation(); toggleBadge(); }
    else if (e.code === "KeyN") { e.preventDefault(); e.stopPropagation(); toggleNameCard(); }
    else if (/^Digit[1-9]$/.test(e.code)) {
      const p = settings.phrases[Number(e.code.slice(5)) - 1];
      if (p) { e.preventDefault(); e.stopPropagation(); showPhrase(p); }
    }
  }, true);

  // ---------- sending a phrase to Meet's chat ----------
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  function findChatBox() {
    return document.querySelector('textarea[aria-label*="message" i], [contenteditable="true"][aria-label*="message" i]');
  }
  async function sendToChat(text) {
    let box = findChatBox();
    if (!box) {
      const chatBtn = document.querySelector('button[aria-label*="chat with everyone" i], button[aria-label*="chat" i]');
      if (chatBtn) {
        chatBtn.click();
        for (let i = 0; i < 15 && !box; i++) { await sleep(100); box = findChatBox(); }
      }
    }
    if (!box) return copyFallback(text);
    box.focus();
    if (box.tagName === "TEXTAREA") {
      const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value").set;
      setter.call(box, text);
    } else {
      box.textContent = text;
    }
    box.dispatchEvent(new Event("input", { bubbles: true }));
    await sleep(80);
    const send = document.querySelector('button[aria-label*="send a message" i]:not([disabled]), button[aria-label="Send message" i]:not([disabled])');
    if (send) { send.click(); toast("Sent to chat"); return; }
    box.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", code: "Enter", keyCode: 13, which: 13, bubbles: true }));
    toast("Sent to chat");
  }
  function copyFallback(text) {
    navigator.clipboard.writeText(text)
      .then(() => toast("Copied. Open the chat and paste it"))
      .catch(() => toast("Couldn't reach the chat. Open it and type the message"));
  }

  // ---------- panel ----------
  let host = null, root = null, panel = null, toastEl = null;
  const CSS = `
    :host { all: initial; }
    .panel { position: fixed; left: 16px; bottom: 96px; z-index: 2147483000; width: 260px; max-height: 60vh; overflow: auto;
      background: #10191b; color: #e6eff1; border: 1px solid #2b3b3f; border-radius: 14px; box-shadow: 0 8px 28px rgba(0,0,0,.35);
      font: 14px/1.4 "Google Sans", system-ui, -apple-system, "Segoe UI", sans-serif; }
    .head { display: flex; align-items: center; gap: 8px; padding: 10px 12px; cursor: default; }
    .head strong { flex: 1; font-size: 14px; letter-spacing: .01em; }
    .icon-btn { all: unset; cursor: pointer; width: 26px; height: 26px; display: grid; place-items: center; border-radius: 8px; color: #9fb4b9; }
    .icon-btn:hover, .icon-btn:focus-visible { background: #1d2a2d; color: #fff; outline: none; }
    .body { padding: 0 12px 12px; display: flex; flex-direction: column; gap: 8px; }
    .status { font-size: 12px; color: #9fb4b9; }
    .status.warn { color: #f5b38a; }
    .toggle { all: unset; cursor: pointer; display: flex; align-items: center; gap: 10px; padding: 10px 12px; border-radius: 10px;
      background: #1a2629; border: 1px solid #2b3b3f; font-weight: 600; }
    .toggle:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }
    .toggle .label { flex: 1; }
    .toggle kbd { font: 11px ui-monospace, Menlo, monospace; color: #9fb4b9; background: #10191b; padding: 2px 6px; border-radius: 5px; }
    .toggle.on { background: var(--accent); border-color: var(--accent); color: #fff; }
    .toggle.on kbd { background: rgba(0,0,0,.25); color: #fff; }
    .sub { font-size: 11px; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; color: #7f959a; margin-top: 4px; }
    .phrase { display: flex; align-items: center; gap: 6px; padding: 6px 0; border-top: 1px solid #22312f; }
    .phrase span { flex: 1; min-width: 0; overflow-wrap: anywhere; }
    .phrase.on span { color: #fff; font-weight: 600; }
    .mini { all: unset; cursor: pointer; font-size: 12px; font-weight: 600; padding: 4px 8px; border-radius: 7px; background: #1a2629; border: 1px solid #2b3b3f; }
    .mini:hover, .mini:focus-visible { border-color: var(--accent); outline: none; }
    .link { all: unset; cursor: pointer; font-size: 12px; color: #9fb4b9; text-decoration: underline; align-self: flex-start; }
    .collapsed .body { display: none; }
    .collapsed { width: auto; }
    .toast { position: fixed; left: 16px; bottom: 60px; z-index: 2147483001; background: #e6eff1; color: #10191b; padding: 8px 12px;
      border-radius: 10px; font: 600 13px system-ui, sans-serif; box-shadow: 0 6px 20px rgba(0,0,0,.3); }
  `;

  function mount() {
    if (host || !document.body) return;
    host = document.createElement("div");
    host.id = "take-your-time-panel";
    root = host.attachShadow({ mode: "closed" });
    const style = document.createElement("style");
    style.textContent = CSS;
    panel = document.createElement("div");
    panel.className = "panel";
    panel.setAttribute("role", "region");
    panel.setAttribute("aria-label", "Take Your Time");
    toastEl = document.createElement("div");
    toastEl.className = "toast";
    toastEl.hidden = true;
    toastEl.setAttribute("role", "status");
    root.append(style, panel, toastEl);
    document.documentElement.append(host);
    panel.classList.toggle("collapsed", !!settings.panelCollapsed);
    render();
  }

  function el(tag, props = {}, ...kids) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
      if (k === "on") for (const [ev, fn] of Object.entries(v)) n.addEventListener(ev, fn);
      else if (k === "class") n.className = v;
      else n.setAttribute(k, v);
    }
    for (const kid of kids) n.append(kid);
    return n;
  }

  function render() {
    if (!panel) return;
    panel.style.setProperty("--accent", settings.accent || "#1f7a68");
    panel.textContent = "";
    const collapsed = panel.classList.contains("collapsed");

    const head = el("div", { class: "head" },
      el("strong", {}, "Take Your Time"),
      el("button", { class: "icon-btn", type: "button", title: "Settings", "aria-label": "Open settings", on: { click: openSettings } }, "⚙"),
      el("button", {
        class: "icon-btn", type: "button",
        "aria-label": collapsed ? "Expand panel" : "Collapse panel",
        title: collapsed ? "Expand" : "Collapse",
        on: { click: () => {
          const c = !panel.classList.contains("collapsed");
          panel.classList.toggle("collapsed", c);
          try { chrome.storage.sync.set({ panelCollapsed: c }); } catch {}
          render();
        } }
      }, collapsed ? "+" : "−")
    );
    panel.append(head);
    if (collapsed) {
      if (state.badge) head.querySelector("strong").textContent = "Still talking: on";
      return;
    }

    const body = el("div", { class: "body" });
    body.append(el("div", { class: "status" + (videoWrapped ? "" : " warn") },
      videoWrapped ? "Showing on your video" : "Turn your camera on (or rejoin) to show these on your video"));

    const toggle = (on, label, key, fn) => el("button", {
      class: "toggle" + (on ? " on" : ""), type: "button", "aria-pressed": String(on), on: { click: fn }
    }, el("span", { class: "label" }, label), el("kbd", {}, key));

    body.append(toggle(state.badge, settings.badgeText || "Still talking", "Alt+S", () => toggleBadge()));
    body.append(toggle(state.nameCard, settings.name ? "Name card: " + settings.name : "Name card", "Alt+N", toggleNameCard));

    if (settings.phrases.length) {
      body.append(el("div", { class: "sub" }, "Quick phrases"));
      settings.phrases.slice(0, 9).forEach((p, i) => {
        body.append(el("div", { class: "phrase" + (state.caption === p ? " on" : "") },
          el("span", { title: "Alt+" + (i + 1) }, p),
          el("button", { class: "mini", type: "button", title: "Show on your video (Alt+" + (i + 1) + ")", on: { click: () => showPhrase(p) } }, state.caption === p ? "Hide" : "Show"),
          el("button", { class: "mini", type: "button", title: "Send to the meeting chat", on: { click: () => sendToChat(p) } }, "Chat")
        ));
      });
    }
    body.append(el("button", { class: "link", type: "button", on: { click: openSettings } }, "Edit name, wording and phrases"));
    panel.append(body);
  }

  let toastTimer = null;
  function toast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { toastEl.hidden = true; }, 2600);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount);
  else mount();
  loadSettings();
})();
