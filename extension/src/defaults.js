// Shared default settings (loaded by the content script and the settings page).
// eslint-disable-next-line no-unused-vars
const TYT_DEFAULTS = {
  name: "",
  subtitle: "",
  badgeText: "Still talking, one sec",
  badgeSeconds: 20,      // auto-hide the badge after this many seconds (0 = stay until turned off)
  nameCardSeconds: 10,   // how long the name card stays up
  phraseSeconds: 6,      // how long a quick phrase stays on video
  phrases: [
    "Give me a second",
    "I'm going to type this one in the chat",
    "Still with you, just a moment",
    "Can I finish my thought?"
  ],
  accent: "#1f7a68",
  panelCollapsed: false
};
