// Tiny JSON file store — no native deps, so it builds the same on every platform.
// Lives at %APPDATA%/GrowJEE Focus/store.json (handed to us by main.js via `file`).
const fs = require('fs');
const path = require('path');

function defaults() {
  return {
    settings: {
      launchMinimized: true,
      flushDnsOnChange: true,
    },
    siteBlockList: [
      // domain, blocked (bool) — redirected to 127.0.0.1 in the hosts file when blocked
      { domain: 'instagram.com', blocked: false },
      { domain: 'www.instagram.com', blocked: false },
      { domain: 'youtube.com', blocked: false },
      { domain: 'www.youtube.com', blocked: false },
      { domain: 'twitter.com', blocked: false },
      { domain: 'x.com', blocked: false },
      { domain: 'reddit.com', blocked: false },
      { domain: 'www.reddit.com', blocked: false },
    ],
    appBlockList: [
      // processName (no .exe needed, matched case-insensitively), blocked (bool)
      { name: 'Discord', blocked: false },
      { name: 'Steam', blocked: false },
    ],
    focusBlockExtra: {
      // extra sites/apps that apply ONLY while a focus session is running,
      // on top of whatever is permanently blocked above
      sites: [],
      apps: [],
    },
    sessions: [], // {id, start, end, plannedMin, completed, violations}
    screenTime: {}, // { 'YYYY-MM-DD': { 'processName': seconds } }
  };
}

class Store {
  constructor(file) {
    this.file = file;
    this.data = this._load();
  }

  _load() {
    try {
      const raw = fs.readFileSync(this.file, 'utf8');
      const parsed = JSON.parse(raw);
      return { ...defaults(), ...parsed };
    } catch {
      const d = defaults();
      this._writeSync(d);
      return d;
    }
  }

  _writeSync(data) {
    try {
      fs.mkdirSync(path.dirname(this.file), { recursive: true });
      const tmp = this.file + '.tmp';
      fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
      fs.renameSync(tmp, this.file);
    } catch (e) {
      console.error('store write failed', e);
    }
  }

  get() {
    return this.data;
  }

  save() {
    this._writeSync(this.data);
  }

  set(patch) {
    this.data = { ...this.data, ...patch };
    this.save();
    return this.data;
  }
}

module.exports = { Store, defaults };
