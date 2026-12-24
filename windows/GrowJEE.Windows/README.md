# GrowJEE Focus (Windows)

A Windows desktop companion to GrowJEE · Project M: blocks distracting
websites and apps, runs focus sessions, and tracks screen time per app —
same dark "HUD" visual style as the web app.

## What it does

- **Block Sites** — redirects chosen domains to nothing, system-wide, in
  every browser, by managing a block in the Windows hosts file
  (`C:\Windows\System32\drivers\etc\hosts`).
- **Block Apps** — watches the running process list and force-closes a
  matching app the moment it opens (same approach tools like Cold Turkey /
  Regain use — Windows has no simple "deny launch" hook without a kernel
  driver).
- **Focus Timer** — a countdown session that applies your permanent block
  lists plus any focus-only extras (sites/apps you only want blocked while
  actually focusing), and logs every session (completed or ended early).
- **Screen Time** — tracks which app holds the focused window, in 5-second
  ticks, via a single long-lived PowerShell helper process, and charts the
  last 7 days.

This is a **usage-tracking and friction tool**, not un-bypassable DRM: a
technically determined user could still edit the hosts file back or kill the
app itself. The point is to remove the easy, mindless relapse, the same
honest framing as every blocker in this category.

## Why it needs Administrator

Editing the hosts file and force-closing other apps both require elevated
rights on Windows. The installer marks the app `requireAdministrator`, so
Windows (UAC) elevates it automatically on every launch — there's nothing
you need to configure.

## Building it

This was written entirely in a Linux sandbox with no Windows machine and no
code-signing certificate available, so it has **not** been compiled here.
Two ways to get a working `.exe`:

### Option A — GitHub Actions (recommended, no setup on your end)
1. Push this folder to a GitHub repo.
2. The included `.github/workflows/build.yml` runs on `windows-latest`,
   installs dependencies, and runs `electron-builder --win`.
3. Download the installer from the workflow run's **Artifacts** section
   (`GrowJEE-Focus-Windows-installer`).

### Option B — build locally on a Windows machine
```
npm install
npm run dist
```
The installer lands in `dist/*.exe`.

> The build is unsigned, so Windows SmartScreen will show an "Unknown
> publisher" warning on first run — click **More info → Run anyway**. A
> code-signing certificate would remove that, but isn't something I can set
> up without you providing one.

## Project layout

```
main.js              Electron main process — windows, tray, all IPC handlers
preload.js            contextBridge: exposes a safe `window.gj` API to the renderer
src/store.js          tiny JSON file store (%APPDATA%/GrowJEE Focus/store.json)
src/hostsBlock.js      hosts-file site blocking + DNS flush
src/processWatch.js    polls running processes, kills blocked ones
src/screenTime.js      long-lived PowerShell foreground-window tracker
src/focusSession.js    focus-session timer + logging
renderer/              the UI (plain HTML/CSS/JS, no framework)
  style.css            design tokens ported from the web app's m3d.css
  index.html / app.js
build/icon.ico         placeholder app icon — swap for your own art
```

## Known limitations / next steps

- The app icon (`build/icon.ico`) is a plain placeholder generated here —
  drop in real artwork before shipping.
- Screen time attribution is by process name only, not per-website inside a
  browser (e.g. all Chrome tabs count as "chrome", not per-site) — doable
  later with a browser extension, same idea as the Reels blocker on Android.
- No Supabase sign-in yet, so sessions/screen time are local to the machine
  only. Wiring it to the same account system as the web app (and gating
  premium features through the `subscriptions` table we already built there)
  is a natural next step, not done here since it wasn't asked for this round.
- Unsigned build (see SmartScreen note above).

## v1.1 — web-app integration & new UI

- **Same look as the web app**: Unbounded / DM Sans / JetBrains Mono (bundled in `renderer/fonts`), starfield + grid floor + cursor spotlight, the draggable 3D rank crystal, HUD cards, magnetic buttons, 3D page entrances. The starfield and floor speed up during a focus run.
- **Same account**: Account page signs in with your web-app email + password (Supabase, same project). Session is stored encrypted via Windows DPAPI (`safeStorage`). Create new accounts on the web app.
- **Synced progress**: rank, level, XP, streak, stars, daily missions and "next move" are computed from your web data exactly like the web app, refreshed every 60 s and when the window regains focus. Cached for offline use.
- **Focus runs → web study log**: pick Subject / Chapter / Type before a run; when it ends (≥30 s) a normal study-log entry is added to your web data. If you're offline it's queued and sent on the next sync.
- Note: the web app saves its whole data blob, last write wins. The desktop app always re-reads right before writing, but if you have the web app open mid-edit, reload it to see desktop-logged minutes.
- Still never compiled/run on real Windows from here — build with the GitHub Actions workflow and report any error text.
