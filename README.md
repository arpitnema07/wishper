# Wishper

Press a shortcut anywhere, speak, and your words are typed at the cursor. Transcribed with
[Groq](https://console.groq.com) Whisper, optionally cleaned up by a second Groq chat model.

macOS and Windows.

## Download

Grab the latest installer from [Releases](https://github.com/arpitnema07/wishper/releases):

- **macOS** — `Wishper-<version>-mac-universal.dmg` (Intel and Apple silicon). Drag Wishper to
  Applications. The build is not notarised yet: the first launch is blocked, so open
  **System Settings → Privacy & Security** and choose **Open Anyway**.
- **Windows** — `Wishper-<version>-win-x64-setup.exe`. If SmartScreen warns about an unknown
  publisher, choose **More info → Run anyway**.

No Node, Python or terminal is needed to use Wishper — the installers bundle the whole runtime.
After installing, add a Groq API key in Settings and use the shortcut.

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

## Install it as a normal app (macOS)

So you can launch it from Spotlight, Launchpad or the Dock instead of a terminal:

```bash
npm run pack:mac
codesign --force --deep --sign - release/mac-arm64/Wishper.app   # ad-hoc sign, so macOS runs it
ditto release/mac-arm64/Wishper.app /Applications/Wishper.app
open /Applications/Wishper.app
```

(On an Intel Mac the build folder is `release/mac` instead of `release/mac-arm64`.)

Wishper now shows up as **Wishper** with its own icon. Drag it to the Dock if you want it there.
The build is ad-hoc signed, not notarised: it runs on the machine that built it, but other Macs
would need a Developer ID certificate (`dist:mac`). macOS ties the microphone and Accessibility
permissions to the signature, so after re-installing a rebuilt copy you may be asked again.

## Keeping it running

The app is meant to live in the background:

- Closing the window hides it; the menu bar / tray icon stays and the shortcut keeps working.
- **Settings → System → Start at login** makes it log in with macOS / Windows, minimised into
  the menu bar. It is already switched on in the copy installed here.
- Quit only via the tray menu or **Settings → About → Quit Wishper**.
- If the shortcut stops responding, open the window from the tray: it shows whether the shortcut
  is registered and whether Accessibility permission is granted.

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

Icons are generated from code: `npm run icons` (writes a 1024px `resources/icon.png` that
`electron-builder` turns into `icon.icns` / `icon.ico`).

`npm run pack:mac` builds an unpacked `Wishper.app` in `release/` without making a dmg.

Releases for both platforms are built by GitHub Actions from a tag — see
[RELEASING.md](RELEASING.md).

## License

MIT — see [LICENSE](LICENSE).

## Layout

```
src/main       Electron main process: shortcut, Groq calls, clipboard/paste, tray, history
src/preload    contextBridge API exposed as window.wishper
src/renderer   React UI (index.html) + hidden recorder.html + overlay.html
src/shared     Types, IPC channel names, defaults
```
