/* global TYT_DEFAULTS, chrome */
const ids = ["name", "subtitle", "badgeText", "badgeSeconds", "nameCardSeconds", "phraseSeconds", "phrases", "accent"];
const $ = (id) => document.getElementById(id);
const savedEl = $("saved");

chrome.storage.sync.get(TYT_DEFAULTS).then((s) => {
  for (const id of ids) {
    const v = s[id] ?? TYT_DEFAULTS[id];
    $(id).value = id === "phrases" ? (Array.isArray(v) ? v.join("\n") : "") : v;
  }
});

let t = null;
function save() {
  clearTimeout(t);
  t = setTimeout(() => {
    const num = (id, min, max) => Math.min(max, Math.max(min, Number($(id).value) || 0));
    const data = {
      name: $("name").value.trim(),
      subtitle: $("subtitle").value.trim(),
      badgeText: $("badgeText").value.trim() || TYT_DEFAULTS.badgeText,
      badgeSeconds: num("badgeSeconds", 0, 300),
      nameCardSeconds: num("nameCardSeconds", 0, 300),
      phraseSeconds: num("phraseSeconds", 2, 60),
      phrases: $("phrases").value.split("\n").map((l) => l.trim()).filter(Boolean).slice(0, 9),
      accent: $("accent").value || TYT_DEFAULTS.accent
    };
    chrome.storage.sync.set(data).then(() => {
      savedEl.textContent = "Saved";
      setTimeout(() => { savedEl.textContent = ""; }, 1500);
    });
  }, 300);
}
for (const id of ids) $(id).addEventListener("input", save);
