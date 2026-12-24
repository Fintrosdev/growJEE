// A focus session applies the permanent block lists plus a session-only
// extra list (sites/apps you only want blocked while actually focusing),
// counts down, and logs the session either way it ends.
const crypto = require('crypto');

class FocusSession {
  /**
   * @param store         Store instance
   * @param recompute()   -> Promise   re-reads the store + this.isActive() and
   *                                   (re)applies the right combined block set.
   *                                   Same function main.js calls after any
   *                                   block-list edit, so there's one source
   *                                   of truth for "what should be blocked now".
   */
  constructor(store, recompute, onFinish) {
    this.onFinish = onFinish || (() => {});
    this.store = store;
    this.recompute = recompute;
    this.timer = null;
    this.active = null; // {id, start, end, plannedMin}
  }

  isActive() {
    return !!this.active;
  }

  status() {
    if (!this.active) return { active: false };
    const remainingMs = Math.max(0, this.active.end - Date.now());
    return {
      active: true,
      id: this.active.id,
      start: this.active.start,
      end: this.active.end,
      plannedMin: this.active.plannedMin,
      meta: this.active.meta,
      remainingSec: Math.round(remainingMs / 1000),
    };
  }

  async start(minutes, meta = {}) {
    if (this.active) throw new Error('A focus session is already running.');
    const now = Date.now();
    this.active = {
      id: crypto.randomUUID(),
      start: now,
      end: now + minutes * 60 * 1000,
      plannedMin: minutes,
      meta,
    };
    this.timer = setTimeout(() => this._finish(true), minutes * 60 * 1000);
    await this.recompute();
    return this.status();
  }

  async _finish(completed) {
    if (!this.active) return;
    const finished = this.active;
    this.active = null;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;

    const data = this.store.get();
    data.sessions.push({
      id: finished.id,
      start: finished.start,
      end: Date.now(),
      plannedMin: finished.plannedMin,
      completed,
    });
    this.store.save();
    const doneMin = (Date.now() - finished.start) / 60000;
    try { this.onFinish({ finished, completed, doneMin }); } catch (e) { console.error(e); }

    // drop back to just the permanent block lists
    await this.recompute();
  }

  async stop() {
    if (!this.active) return { active: false };
    await this._finish(false);
    return { active: false };
  }

  recentSessions(limit = 20) {
    return [...this.store.get().sessions].slice(-limit).reverse();
  }
}

module.exports = { FocusSession };
