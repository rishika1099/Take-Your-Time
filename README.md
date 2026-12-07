# Take Your Time

Tools for people who stutter, built around one idea: the world should wait, not the speaker.

## Take Your Time for Meet (Chrome extension)

Adds three things to Google Meet, drawn on your own camera video so everyone in the call sees them:

- **Still talking badge.** Press **Alt+S** (Option+S on Mac) and a "Still talking, one sec" badge appears at the top of your video. It turns off when you press it again, or by itself after 20 seconds. You choose the wording; it doesn't have to mention stuttering.
- **Name card.** Press **Alt+N** to show your name (and an optional second line) in the lower corner of your video for 10 seconds. Handy for intros.
- **Quick phrases.** Your own short messages, like "Give me a second" or "I'm going to type this one in the chat". **Alt+1** to **Alt+9** shows one on your video for a few seconds, and the panel's **Chat** button sends it to the meeting chat.

A small panel in the bottom-left of Meet has buttons for all of these, plus a link to settings.

### Install (takes about a minute)

1. Open `chrome://extensions` in Chrome.
2. Turn on **Developer mode** (top right).
3. Click **Load unpacked** and pick the `extension` folder in this project.
4. Click the puzzle-piece icon in the toolbar, pin **Take Your Time for Meet**, and click it to set your name, badge wording and phrases.
5. Open or reload a Google Meet tab. If Meet was already open, reload it (or rejoin) so the camera picks up the overlay.

### What it does and doesn't do

- It only changes **your own outgoing video**, and only while something is turned on. Otherwise your camera passes through untouched.
- It never touches your audio, and it doesn't read or send anyone else's speech, captions or messages.
- Nothing leaves your computer. There's no server and no AI call in this version. Settings sync through your Chrome profile.
- Meet mirrors your **self-view**, so text on your own preview looks reversed. Other people see it the right way round.
- **Sending to chat** works by finding Meet's chat box on the page. If Google changes Meet's layout, it may stop working. The phrase is then copied to your clipboard instead, so you can paste it.

### Files

```
extension/
  manifest.json        Chrome extension manifest (MV3)
  popup.html, popup.js Settings page
  src/inject.js        Runs in Meet's page: wraps the camera and draws the overlay
  src/content.js       Panel, hotkeys, timers, sending to chat
  src/defaults.js      Default settings
  src/background.js    Opens settings from the panel
dev/
  test.html            Overlay test with a fake camera (no webcam needed)
  panel.html           Panel test with stubbed Chrome APIs
take-your-time.html    The earlier dictation and cleanup page
```

To try the test pages, serve the project folder (for example `python3 -m http.server 8765`) and open `http://localhost:8765/dev/test.html`.

### Ideas for later

- Detect a mid-sentence pause automatically and offer the badge.
- Zoom and Teams on the web.
- A private, cleaned-up transcript of what you said.
- Interview mode: presets for badge wording, name card and phrases.
