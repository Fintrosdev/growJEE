// Talks to the SAME Supabase project as the GrowJEE web app, so one account
// shows the same XP, chapters, study log and subscription on web and desktop.
// Uses the web app's public publishable key (safe to embed — Row Level Security
// is what protects data) and plain REST, exactly like the web app does.
const { safeStorage } = require('electron');

const URL_BASE = 'https://filbyqskhaivvimxudjr.supabase.co';
const KEY = 'sb_publishable_U8rPRHcKY3usIzTKNW47LQ_1e1uwqoS';

function todayLocal() {
  const d = new Date();
  const p = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

class Cloud {
  constructor(store) {
    this.store = store;
    this.session = this._loadSession();
    this.cache = this.store.get().cloudCache || null; // last pulled web data, for offline use
  }

  // ---- session persistence (encrypted with Windows DPAPI when available) ----
  _loadSession() {
    const raw = this.store.get().cloudSession;
    if (!raw) return null;
    try {
      const json = raw.enc && safeStorage.isEncryptionAvailable()
        ? safeStorage.decryptString(Buffer.from(raw.enc, 'base64'))
        : raw.plain;
      return json ? JSON.parse(json) : null;
    } catch { return null; }
  }
  _saveSession(s) {
    this.session = s;
    const d = this.store.get();
    if (!s) delete d.cloudSession;
    else {
      const json = JSON.stringify(s);
      d.cloudSession = safeStorage.isEncryptionAvailable()
        ? { enc: safeStorage.encryptString(json).toString('base64') }
        : { plain: json };
    }
    this.store.save();
  }

  // ---- low level ----
  async _api(path, { method = 'GET', body, token, prefer } = {}) {
    const headers = { apikey: KEY, 'Content-Type': 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;
    if (prefer) headers.Prefer = prefer;
    const res = await fetch(`${URL_BASE}${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    const raw = await res.text();
    let out = null;
    try { out = raw ? JSON.parse(raw) : null; } catch {}
    if (!res.ok) throw new Error(out?.msg || out?.message || out?.error_description || out?.hint || `Request failed (${res.status})`);
    return out;
  }

  async _token() {
    const s = this.session;
    if (!s?.access_token) throw new Error('Please sign in.');
    if (s.expires_at && s.expires_at > Date.now() / 1000 + 45) return s.access_token;
    const fresh = await this._api('/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: { refresh_token: s.refresh_token } });
    this._saveSession({ ...s, ...fresh, user: fresh.user || s.user, expires_at: fresh.expires_at || Math.floor(Date.now() / 1000) + (fresh.expires_in || 3600) });
    return this.session.access_token;
  }

  // ---- public ----
  status() {
    return { signedIn: !!this.session, email: this.session?.user?.email || null };
  }

  async signIn(email, password) {
    const s = await this._api('/auth/v1/token?grant_type=password', { method: 'POST', body: { email, password } });
    this._saveSession({ ...s, expires_at: s.expires_at || Math.floor(Date.now() / 1000) + (s.expires_in || 3600) });
    return this.sync();
  }

  signOut() {
    this._saveSession(null);
    this.cache = null;
    const d = this.store.get();
    delete d.cloudCache;
    this.store.save();
    return this.status();
  }

  /** Pull the web app's data + subscription. Falls back to the last cached copy offline. */
  async sync() {
    if (!this.session) return { ...this.status(), data: null, subscription: null };
    try {
      const token = await this._token();
      const uid = this.session.user.id;
      await this._flushPending(token, uid);
      const [rows, subs] = await Promise.all([
        this._api(`/rest/v1/jee_user_data?select=payload&user_id=eq.${uid}`, { token }),
        this._api(`/rest/v1/subscriptions?select=plan,status,current_period_end,free_cbt_used&user_id=eq.${uid}`, { token }).catch(() => []),
      ]);
      this.cache = { payload: rows?.[0]?.payload || null, subscription: subs?.[0] || null, at: Date.now() };
      this.store.get().cloudCache = this.cache;
      this.store.save();
      return { ...this.status(), data: this.cache.payload, subscription: this.cache.subscription, online: true };
    } catch (e) {
      return { ...this.status(), data: this.cache?.payload || null, subscription: this.cache?.subscription || null, online: false, error: e.message };
    }
  }

  /** Add a finished focus run to the web app's study log (same record shape the web app writes). */
  async logStudy({ subject, chapter, type, minutes, notes }) {
    const rec = {
      id: require('crypto').randomUUID(),
      Date: todayLocal(),
      Subject: subject || 'Physics',
      Chapter: chapter || '',
      'Study type': type || 'Concept Study',
      'Duration (min)': String(Math.max(1, Math.round(minutes))),
      Notes: notes || 'Focus session (Windows app)',
    };
    if (!this.session) { this._queue(rec); return { queued: true, reason: 'not signed in' }; }
    try {
      const token = await this._token();
      await this._appendDaily(token, this.session.user.id, rec);
      return { synced: true };
    } catch (e) {
      this._queue(rec);
      return { queued: true, reason: e.message };
    }
  }

  _queue(rec) {
    const d = this.store.get();
    d.pendingStudyLogs = [...(d.pendingStudyLogs || []), rec];
    this.store.save();
  }

  async _flushPending(token, uid) {
    const d = this.store.get();
    const pend = d.pendingStudyLogs || [];
    if (!pend.length) return;
    for (const rec of pend) await this._appendDaily(token, uid, rec);
    d.pendingStudyLogs = [];
    this.store.save();
  }

  // Read the latest payload right before writing so we never clobber what the web app just saved.
  async _appendDaily(token, uid, rec) {
    const rows = await this._api(`/rest/v1/jee_user_data?select=payload&user_id=eq.${uid}`, { token });
    const payload = rows?.[0]?.payload;
    if (!payload || !Array.isArray(payload.master) || !payload.records) {
      throw new Error('Open the web app once so your account has study data to add to.');
    }
    payload.records.daily = payload.records.daily || [];
    if (!payload.records.daily.some(r => r.id === rec.id)) payload.records.daily.unshift(rec);
    await this._api('/rest/v1/jee_user_data?on_conflict=user_id', {
      method: 'POST', token, prefer: 'resolution=merge-duplicates,return=minimal',
      body: { user_id: uid, payload, updated_at: new Date().toISOString() },
    });
    this.cache = { ...(this.cache || {}), payload, at: Date.now() };
    this.store.get().cloudCache = this.cache;
    this.store.save();
  }
}

module.exports = { Cloud };
