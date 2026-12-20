// Kills blocked desktop apps by process name and keeps them from staying
// open — it polls the running process list and re-kills a match every tick,
// which is the same approach Regain/Cold Turkey-style blockers use since
// Windows has no simple "deny launch" hook without a kernel driver.
const { exec } = require('child_process');

const POLL_MS = 3000;

function listProcessNames() {
  return new Promise((resolve, reject) => {
    // CSV, no header — easy to parse without a PowerShell dependency.
    exec('tasklist /fo csv /nh', { windowsHide: true, maxBuffer: 4 * 1024 * 1024 }, (err, stdout) => {
      if (err) return reject(err);
      const names = [];
      for (const line of stdout.split(/\r?\n/)) {
        const m = line.match(/^"([^"]+)"/);
        if (m) names.push(m[1]);
      }
      resolve(names);
    });
  });
}

function killByName(exeName) {
  return new Promise(resolve => {
    const name = exeName.toLowerCase().endsWith('.exe') ? exeName : `${exeName}.exe`;
    exec(`taskkill /IM "${name}" /F`, { windowsHide: true }, () => resolve());
  });
}

class ProcessWatcher {
  constructor(onKill) {
    this.timer = null;
    this.blockedNames = []; // normalized, no .exe
    this.onKill = onKill || (() => {});
  }

  setBlockedNames(names) {
    this.blockedNames = [...new Set(names.map(n => n.replace(/\.exe$/i, '').toLowerCase()).filter(Boolean))];
  }

  start() {
    if (this.timer) return;
    const tick = async () => {
      if (!this.blockedNames.length) return;
      try {
        const running = await listProcessNames();
        const runningLower = running.map(n => n.toLowerCase());
        for (const target of this.blockedNames) {
          const hit = runningLower.find(n => n === `${target}.exe` || n === target);
          if (hit) {
            await killByName(target);
            this.onKill(target);
          }
        }
      } catch (e) {
        // tasklist is always present on Windows; a failure here usually means
        // we're not actually on Windows (dev/testing) — stay quiet.
      }
    };
    this.timer = setInterval(tick, POLL_MS);
    tick();
  }

  stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }
}

module.exports = { ProcessWatcher, listProcessNames, killByName };
