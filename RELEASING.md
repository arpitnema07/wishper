# Releasing Wishper

How a change in this repo becomes a download for macOS and Windows users.

## The pipeline

`.github/workflows/release.yml` runs on every tag that starts with `v`:

| Job | Runner | Output |
| --- | --- | --- |
| `mac` | `macos-14` | `Wishper-<version>-mac-universal.dmg` (Intel + Apple silicon) and `.zip` |
| `windows` | `windows-latest` | `Wishper-<version>-win-x64-setup.exe` (NSIS installer) |
| `publish` | `ubuntu-latest` | GitHub Release with those files attached and generated release notes |

Both build jobs run `npm ci`, the type checks, `npm run build` and then
`electron-builder`, so a broken build fails the release instead of shipping.

## Cutting a release

```bash
npm version 0.2.0 --no-git-tag-version   # or edit "version" in package.json
git commit -am "Release 0.2.0"
git push
git tag v0.2.0
git push origin v0.2.0
```

Watch it under **Actions → Release**. When the `publish` job finishes, the release
appears at <https://github.com/arpitnema07/wishper/releases> with both installers.

You can also trigger the workflow by hand from the Actions tab
(`workflow_dispatch`); the tag it publishes under is the branch name, so prefer tags.

## Signing

Nothing is required to ship: without secrets the macOS build is ad-hoc signed
(`-c.mac.identity=-`, with `resources/entitlements.mac.plist`) and the Windows
installer is unsigned. Users see one warning each the first time:

- macOS: **System Settings → Privacy & Security → Open Anyway** (not notarised).
- Windows: SmartScreen **More info → Run anyway**.

To remove those warnings, add repository secrets under
**Settings → Secrets and variables → Actions**:

| Secret | Purpose |
| --- | --- |
| `MAC_CERT_P12` | Developer ID Application certificate, base64 of the `.p12` |
| `MAC_CERT_PASSWORD` | Password for that `.p12` |
| `APPLE_ID` | Apple ID used for notarisation |
| `APPLE_APP_SPECIFIC_PASSWORD` | App-specific password for that Apple ID |
| `APPLE_TEAM_ID` | Ten-character Apple team ID |
| `WIN_CERT_P12` | Windows code-signing certificate, base64 (optional) |
| `WIN_CERT_PASSWORD` | Password for that `.p12` (optional) |

Requirements: an Apple Developer Program membership (99 USD/year) for Developer ID
and notarisation, and — for Windows — either an OV/EV certificate from a CA or
Azure Trusted Signing. No code change is needed; the workflow already passes these
through to electron-builder.

## Building locally

```bash
npm run dist:mac   # universal dmg + zip in release/ (macOS host)
npm run dist:win   # NSIS installer (Windows host; on macOS needs wine)
```

macOS notes: `npm run dist:mac` passes no certificate, so electron-builder skips
signing unless you add `-c.mac.identity=-` (that is what CI does for unsigned
builds, and what `npm run pack:mac` does). The microphone and Accessibility
permissions are tied to the signature, so reinstalling a rebuilt copy may ask for
them again.

## Checklist before tagging

- [ ] `npm run typecheck` and `npm run build` pass
- [ ] The shortcut works in a built app (`/Applications/Wishper.app` or `release/`)
- [ ] README install steps still match the published asset names
- [ ] `version` in `package.json` is the version you are tagging
