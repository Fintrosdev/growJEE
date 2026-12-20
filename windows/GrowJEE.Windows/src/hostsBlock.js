// Blocks websites by redirecting their domains to 127.0.0.1 in the Windows
// hosts file. Requires administrator rights to write
// C:\Windows\System32\drivers\etc\hosts — the packaged app is marked
// requireAdministrator in package.json's build config so Windows elevates it
// (via UAC) on every launch.
//
// We only ever touch a clearly marked block between MARK_START/MARK_END, so a
// user's own hosts entries are left alone and we can always find + remove
// exactly what we added.
const fs = require('fs');
const { exec } = require('child_process');

const HOSTS_PATH = process.env.SystemRoot
  ? `${process.env.SystemRoot}\\System32\\drivers\\etc\\hosts`
  : 'C:\\Windows\\System32\\drivers\\etc\\hosts';

const MARK_START = '# >>> GrowJEE Focus — managed block (do not edit by hand) >>>';
const MARK_END = '# <<< GrowJEE Focus — managed block <<<';

function readHosts() {
  try {
    return fs.readFileSync(HOSTS_PATH, 'utf8');
  } catch (e) {
    throw new Error(`Could not read the hosts file (${e.code}). Is GrowJEE Focus running as Administrator?`);
  }
}

function stripManagedBlock(text) {
  const start = text.indexOf(MARK_START);
  const end = text.indexOf(MARK_END);
  if (start === -1 || end === -1) return text.trimEnd() + '\n';
  const before = text.slice(0, start);
  const after = text.slice(end + MARK_END.length);
  return (before.trimEnd() + '\n' + after.trimStart()).trimEnd() + '\n';
}

function buildManagedBlock(domains) {
  if (!domains.length) return '';
  const lines = domains.map(d => `127.0.0.1 ${d}`);
  return `${MARK_START}\n${lines.join('\n')}\n${MARK_END}\n`;
}

/**
 * Rewrites the hosts file so exactly `domains` (deduped, lowercased) are
 * redirected to localhost. Pass an empty array to clear all blocks.
 */
function applyBlockedDomains(domains) {
  const clean = [...new Set(domains.map(d => String(d).trim().toLowerCase()).filter(Boolean))];
  const current = readHosts();
  const withoutBlock = stripManagedBlock(current);
  const next = clean.length ? `${withoutBlock}\n${buildManagedBlock(clean)}` : withoutBlock;
  try {
    fs.writeFileSync(HOSTS_PATH, next, 'utf8');
  } catch (e) {
    throw new Error(`Could not write the hosts file (${e.code}). Is GrowJEE Focus running as Administrator?`);
  }
  return clean;
}

function flushDns() {
  return new Promise(resolve => {
    exec('ipconfig /flushdns', (err, stdout, stderr) => {
      resolve({ ok: !err, stdout, stderr });
    });
  });
}

function currentlyBlocked() {
  const text = readHosts();
  const start = text.indexOf(MARK_START);
  const end = text.indexOf(MARK_END);
  if (start === -1 || end === -1) return [];
  const chunk = text.slice(start + MARK_START.length, end);
  return chunk
    .split(/\r?\n/)
    .map(l => l.trim())
    .filter(l => l.startsWith('127.0.0.1'))
    .map(l => l.replace(/^127\.0\.0\.1\s+/, ''));
}

module.exports = { applyBlockedDomains, flushDns, currentlyBlocked, HOSTS_PATH };
