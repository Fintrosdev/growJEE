// Tracks which app has the focused window, in 5-second ticks, and
// accumulates seconds-per-app-per-day. Uses a single long-lived PowerShell
// process (not a fresh one every poll) so it stays cheap to run all day.
const fs = require('fs');
const path = require('path');
const os = require('os');
const { spawn } = require('child_process');

const POLL_SECONDS = 5;

// Windows shell/system processes that can spuriously hold foreground focus —
// not real "app usage", so we don't count them.
const IGNORE = new Set([
  'explorer', 'shellexperiencehost', 'searchhost', 'searchui', 'lockapp',
  'textinputhost', 'applicationframehost', 'startmenuexperiencehost',
  'systemsettings', 'growjee focus', 'growjeefocus',
]);

const PS_SCRIPT = `
Add-Type @"
using System;
using System.Runtime.InteropServices;
public class GJWin {
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint pid);
}
"@
while ($true) {
  try {
    $h = [GJWin]::GetForegroundWindow()
    $procId = 0
    [void][GJWin]::GetWindowThreadProcessId($h, [ref]$procId)
    if ($procId -ne 0) {
      $p = Get-Process -Id $procId -ErrorAction SilentlyContinue
      if ($p) {
        Write-Output ("GJTICK|" + $p.ProcessName)
      }
    }
  } catch {}
  Start-Sleep -Seconds ${POLL_SECONDS}
}
`;

function todayKey(d = new Date()) {
  const p = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

class ScreenTimeTracker {
  constructor(store) {
    this.store = store;
    this.proc = null;
    this.buf = '';
  }

  start() {
    if (this.proc) return;
    if (process.platform !== 'win32') return; // nothing to track outside Windows
    const scriptPath = path.join(os.tmpdir(), 'growjee-focus-screentime.ps1');
    try {
      fs.writeFileSync(scriptPath, PS_SCRIPT, 'utf8');
    } catch (e) {
      console.error('could not write screen-time script', e);
      return;
    }
    this.proc = spawn(
      'powershell.exe',
      ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', scriptPath],
      { windowsHide: true }
    );
    this.proc.stdout.on('data', chunk => this._onData(chunk));
    this.proc.on('exit', () => { this.proc = null; });
    this.proc.on('error', e => console.error('screen-time tracker error', e));
  }

  _onData(chunk) {
    this.buf += chunk.toString();
    const lines = this.buf.split(/\r?\n/);
    this.buf = lines.pop(); // keep any partial trailing line
    let changed = false;
    for (const line of lines) {
      const m = line.match(/^GJTICK\|(.+)$/);
      if (!m) continue;
      const name = m[1].trim();
      if (!name || IGNORE.has(name.toLowerCase())) continue;
      const day = todayKey();
      const st = this.store.get().screenTime;
      if (!st[day]) st[day] = {};
      st[day][name] = (st[day][name] || 0) + POLL_SECONDS;
      changed = true;
    }
    if (changed) this.store.save();
  }

  stop() {
    if (this.proc) {
      try { this.proc.kill(); } catch {}
      this.proc = null;
    }
  }

  getDay(day = todayKey()) {
    return this.store.get().screenTime[day] || {};
  }

  getRange(days = 7) {
    const out = [];
    const now = new Date();
    for (let i = days - 1; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(d.getDate() - i);
      const key = todayKey(d);
      const apps = this.store.get().screenTime[key] || {};
      const totalSeconds = Object.values(apps).reduce((a, b) => a + b, 0);
      out.push({ day: key, totalSeconds, apps });
    }
    return out;
  }
}

module.exports = { ScreenTimeTracker, todayKey };
