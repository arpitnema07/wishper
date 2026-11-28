# Wishper

Press a shortcut anywhere, speak, and your words are typed at the cursor. Transcribed with
[Groq](https://console.groq.com) Whisper, optionally cleaned up by a second Groq chat model.

macOS and Windows.

## Run

```bash
npm install
npm run dev
```

Then open **Settings**, paste a Groq API key (get one at <https://console.groq.com/keys>) and try
the shortcut: `⌃⇧Space` on macOS, `Ctrl+Alt+Space` on Windows.

- Press the shortcut once → a pill appears and recording starts.
- Press it again → recording stops, the audio goes to Groq, and the text is pasted into whatever
  field has focus.
- Close the window and the app keeps running in the menu bar / tray. Quit from there.

## Settings

- **Shortcut** – click the shortcut chip and press a new combination.
- **Transcription** – Whisper model, language, auto-stop limit.
- **AI cleanup** – optional. When on, the raw transcript is sent to a chat model with your own
  editable prompt before insertion. If cleanup fails, the raw transcript is inserted instead.
- **Insertion** – whether to restore the previous clipboard, paste delay.
- **Activity** – every request fired at Groq: model, latency, audio length, request and response.

The API key is encrypted with the OS keychain (`safeStorage`) in the app's user-data folder, and
never leaves the main process.

## macOS permissions

- **Microphone** – prompted on the first recording.
- **Accessibility** – required to send the paste keystroke. Settings → macOS permissions has a
  button that opens the right System Settings pane. Without it the text is still copied to the
  clipboard, so `⌘V` works.

In `npm run dev` the permission belongs to the Electron binary in `node_modules`; grant it there,
or install a packaged build and grant it to Wishper.

## Windows

Automatic insertion uses PowerShell `SendKeys`. Some elevated windows refuse synthetic
keystrokes; the text is still on the clipboard in that case.

## Troubleshooting

If `npm run dev` reports that Electron is missing after a fresh `npm install` (npm 11 blocks
package postinstall scripts by default), install the binary once:

```bash
npm install-scripts approve electron   # or:
node node_modules/electron/install.js
```

If the text is copied but never pasted on macOS, Wishper lacks Accessibility permission —
Settings → macOS permissions → Open System Settings.

## Packaging

```bash
npm run dist:mac   # dmg
npm run dist:win   # nsis installer (run on Windows)
```

Icons are generated from code: `npm run icons`.

## Layout

```
src/main       Electron main process: shortcut, Groq calls, clipboard/paste, tray, history
src/preload    contextBridge API exposed as window.wishper
src/renderer   React UI (index.html) + hidden recorder.html + overlay.html
src/shared     Types, IPC channel names, defaults
```
