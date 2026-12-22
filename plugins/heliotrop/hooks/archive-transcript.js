// Stop: keep a copy of the session's transcripts for later analysis, because the desktop app may delete them later, and
// delete old copies for good, a little per day. Only in projects with a contract, including supported legacy paths.
// Never fails the session: silent, always exit 0.
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const c = require('./common');

const MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;
const PRUNE_EVERY_MS = 24 * 60 * 60 * 1000;
const PRUNE_SPAN_MS = 2 * 24 * 60 * 60 * 1000; // one run deletes at most this span of time, counted from the oldest copy
const PRUNE_MARK = '.last-prune'; // in the archive root; its mtime is the time of the last run
// The names this hook gives transcripts. Any other file in the archive is the owner's.
const TRANSCRIPT = /^(?:[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}|agent-.+)\.jsonl$/i;

// Copies src to dst unless dst already has the same size and mtime. The copy gets the source's mtime, so an archived
// file's age counts from the last change of the transcript, not from the copying.
function copyIfChanged(src, dst) {
  const s = fs.statSync(src);
  if (Date.now() - s.mtimeMs > MAX_AGE_MS) return; // pruning would delete it again
  try {
    const d = fs.statSync(dst);
    if (d.size === s.size && Math.floor(d.mtimeMs) === Math.floor(s.mtimeMs)) return;
  } catch (e) { /* not archived yet */ }
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  fs.copyFileSync(src, dst);
  fs.utimesSync(dst, s.atime, s.mtime);
}

// The archived transcripts below dir as { file, mtime }, without those of the current session, which goes by any of
// `ids`. Links are not followed: what they point to is not ours.
function transcriptsIn(dir, ids) {
  const out = [];
  for (const name of fs.readdirSync(dir)) {
    if (ids.includes(name.replace(/\.jsonl$/i, ''))) continue;
    const file = path.join(dir, name);
    try {
      const s = fs.lstatSync(file);
      if (s.isDirectory()) out.push(...transcriptsIn(file, ids));
      else if (s.isFile() && TRANSCRIPT.test(name)) out.push({ file, mtime: s.mtimeMs });
    } catch (e) { /* skip this entry */ }
  }
  return out;
}

// Deletes a transcript and then its `.meta.json` sidecar, which is useless without it. A failure keeps the sidecar.
function remove(file) {
  fs.unlinkSync(file);
  const sidecar = file.replace(/\.jsonl$/i, '.meta.json');
  const s = fs.lstatSync(sidecar, { throwIfNoEntry: false });
  if (s && s.isFile()) fs.unlinkSync(sidecar);
}

// Deleting is final and the system clock may be wrong, so every doubt keeps the files:
// - The first run, and one after an implausible mark, only sets the mark.
// - Age counts back from the newest copy of another session when that is earlier than now. A clock that has just jumped
//   ahead cannot have dated it.
// - A run deletes only the oldest PRUNE_SPAN_MS, so a clock that stays wrong costs little before someone notices.
function prune(archive, ids) {
  const root = fs.lstatSync(archive, { throwIfNoEntry: false });
  if (!root || !root.isDirectory()) return;
  const mark = path.join(archive, PRUNE_MARK);
  const last = fs.lstatSync(mark, { throwIfNoEntry: false });
  const now = Date.now();
  const sinceLast = last ? now - last.mtimeMs : NaN;
  if (sinceLast >= 0 && sinceLast < PRUNE_EVERY_MS) return;
  if (last) fs.unlinkSync(mark);
  fs.writeFileSync(mark, '', { flag: 'wx' }); // before the work, so a failing run is not repeated at every stop
  if (!(sinceLast >= 0 && sinceLast < MAX_AGE_MS)) return;

  const transcripts = transcriptsIn(archive, ids);
  let oldest = Infinity;
  let newest = -Infinity;
  for (const { mtime } of transcripts) {
    oldest = Math.min(oldest, mtime);
    newest = Math.max(newest, mtime);
  }
  const cutoff = Math.min(Math.min(now, newest) - MAX_AGE_MS, oldest + PRUNE_SPAN_MS);
  for (const { file, mtime } of transcripts) {
    // Read the age again: another session may have copied the file anew since the listing.
    try { if (mtime < cutoff && fs.lstatSync(file).mtimeMs === mtime) remove(file); } catch (e) { /* skip this file */ }
  }
}

function run(input) {
  if (!c.findProjectDir(c.startDir(input))) return;
  if (!input.transcript_path || !fs.existsSync(input.transcript_path)) return;

  const archive = path.join(os.homedir(), '.claude', 'heliotrop-archive');
  if (!path.isAbsolute(archive)) return;
  const srcDir = path.dirname(input.transcript_path);
  const dstDir = path.join(archive, path.basename(srcDir));
  const files = [path.basename(input.transcript_path)];

  const id = input.session_id || path.basename(input.transcript_path, '.jsonl');
  const subDir = path.join(srcDir, id, 'subagents');
  if (fs.existsSync(subDir)) {
    for (const f of fs.readdirSync(subDir)) {
      if (/\.(jsonl|meta\.json)$/.test(f)) files.push(path.join(id, 'subagents', f));
    }
  }
  for (const rel of files) {
    try { copyIfChanged(path.join(srcDir, rel), path.join(dstDir, rel)); } catch (e) { /* skip this file */ }
  }
  prune(archive, [id, path.basename(input.transcript_path, '.jsonl')]); // the two names may differ
}

let raw = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (c) => { raw += c; });
process.stdin.on('end', () => {
  try { run(JSON.parse(raw.replace(/^﻿/, '') || '{}')); } catch (e) { /* never fail the session */ }
  process.exit(0);
});
process.stdin.on('error', () => process.exit(0));
