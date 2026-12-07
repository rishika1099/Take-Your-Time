// Opens the settings page when the in-Meet panel asks for it.
chrome.runtime.onMessage.addListener((msg) => {
  if (msg && msg.type === "tyt-open-settings") chrome.runtime.openOptionsPage();
});
