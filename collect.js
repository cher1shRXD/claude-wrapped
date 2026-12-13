// Collects the prompts YOU typed into AI coding tools, plus usage counters (tokens, models,
// tool calls, lines changed), and puts them on your clipboard.
// Nothing is uploaded: there is no network code here. File names, code and AI replies are not copied.
// ASCII only on purpose (Windows PowerShell pipes mangle anything else).
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), zlib = require('zlib'), crypto = require('crypto');
const { spawnSync } = require('child_process');
const { pathToFileURL, fileURLToPath } = require('url');
process.removeAllListeners('warning'); // hide the node:sqlite "experimental" notice
const HOME = os.homedir(), J = path.join, notes = [];
const note = s => { if (!notes.includes(s)) notes.push(s); };
const json = s => { try { return JSON.parse(s); } catch { return null; } };
const text = f => { try { return fs.readFileSync(f, 'utf8'); } catch { return ''; } };
const ls = d => { try { return fs.readdirSync(d, { withFileTypes: true }); } catch { return []; } };
const walk = d => ls(d).flatMap(e => e.isDirectory() ? walk(J(d, e.name)) : [J(d, e.name)]);
const APPS = process.platform === 'darwin' ? J(HOME, 'Library/Application Support') : process.platform === 'win32' ? (process.env.APPDATA || J(HOME, 'AppData/Roaming')) : (process.env.XDG_CONFIG_HOME || J(HOME, '.config'));

function read(file) {
  if (!file.endsWith('.zst')) return fs.readFileSync(file);
  if (zlib.zstdDecompressSync) return zlib.zstdDecompressSync(fs.readFileSync(file));
  const r = spawnSync('zstd', ['-dcq', file], { maxBuffer: 2 ** 31 });
  if (r.status !== 0) { note('Some Codex sessions are zstd-compressed. Node 22.15+ is needed to read them.'); return Buffer.alloc(0); }
  return r.stdout;
}
// Line by line on the buffer, so huge session files do not hit the string size limit.
function* lines(file, needles) {
  let b; try { b = read(file); } catch { note('Could not read ' + path.basename(file)); return; }
  for (let i = 0; i < b.length;) {
    let j = b.indexOf(10, i); if (j < 0) j = b.length;
    const l = b.subarray(i, j); i = j + 1;
    if (!needles || needles.some(n => l.includes(n))) { const o = json(l.toString()); if (o) yield o; }
  }
}

// ---- usage counters, summed per tool and per local day
const work = new Map();
const KIND = { cmd: 0, edit: 1, read: 2, web: 3, etc: 4 };
function day(tool, ts) {
  if (!Number.isFinite(ts)) return null;
  const t = new Date(ts); t.setHours(12, 0, 0, 0); const k = tool + t.getTime();
  if (!work.has(k)) work.set(k, { k: 'w', tool, timestamp: t.getTime(), c: [0, 0, 0, 0, 0], tk: [0, 0], ln: [0, 0], stop: 0, commit: 0, long: 0, m: {}, x: {} });
  return work.get(k);
}
const use = (d, kind, n = 1) => { if (d) d.c[KIND[kind]] += n; };
const model = (d, m) => { if (d && typeof m === 'string') d.m[m] = (d.m[m] || 0) + 1; };
const tokens = (d, total, out) => { if (d) { d.tk[0] += total || 0; d.tk[1] += out || 0; } };
function diff(d, file, add, del) {
  if (!d) return; d.ln[0] += add; d.ln[1] += del;
  const x = path.extname(String(file || '')).slice(1).toLowerCase(); if (/^[a-z]{1,6}$/.test(x)) d.x[x] = (d.x[x] || 0) + add;
}
const nLines = s => s ? String(s).replace(/\n$/, '').split('\n').length : 0;
const plusMinus = ls => ls.reduce((a, l) => { if (/^\+(?!\+\+ )/.test(l)) a[0]++; else if (/^-(?!-- )/.test(l)) a[1]++; return a; }, [0, 0]);
const isCommit = s => /\bgit\b[^|;&\n]*\bcommit\b/.test(s || '');
const kindOf = n => /web|browser|fetch_url|url/i.test(n) ? 'web' : /terminal|shell|command|^bash$|^exec/i.test(n) ? 'cmd' : /write|edit|replace|patch|create_?file|insert|delete_file|notebook/i.test(n) ? 'edit' : /read|grep|glob|search|list|view|find|^ls$|lints|codebase|usages/i.test(n) ? 'read' : 'etc';

function claude() {
  const root = process.env.CLAUDE_CONFIG_DIR || J(HOME, '.claude'), f = J(root, 'history.jsonl');
  const out = fs.existsSync(f) ? [...lines(f)].filter(o => typeof o.display === 'string').map(o => [o.timestamp, o.display, o.project]) : [];
  // Transcripts are deleted after about 30 days by default, so counters cover less than prompts do.
  const seen = new Set(), usage = new Map(); let first = Infinity;
  for (const t of walk(J(root, 'projects'))) {
    if (!t.endsWith('.jsonl')) continue; let ask = false;
    for (const o of lines(t, ['"type":"assistant"', '"type":"user"', 'turn_duration'])) {
      const ts = Date.parse(o.timestamp), d = day('claude', ts), g = o.message || {}; if (!d) continue;
      if (o.type === 'assistant') {
        first = Math.min(first, ts);
        if (g.usage && g.id) usage.set(g.id, [ts, g.usage]);
        if (ask && g.model && !o.isSidechain) { model(d, g.model); ask = false; }
        for (const b of Array.isArray(g.content) ? g.content : []) if (b.type === 'tool_use' && !seen.has(b.id)) {
          seen.add(b.id); use(d, /^mcp__.*(chrome|browser|playwright)/.test(b.name) ? 'web' : b.name.startsWith('mcp__') ? 'etc' : kindOf(b.name));
          if (b.name === 'Bash' && isCommit(b.input && b.input.command)) d.commit++;
        }
      } else if (o.type === 'user' && !seen.has(o.uuid)) {
        seen.add(o.uuid);
        const c = g.content, r = o.toolUseResult;
        if (typeof c === 'string' ? !o.isMeta : Array.isArray(c) && c.some(b => b.type === 'text') && !o.isMeta) ask = true;
        if (Array.isArray(c) && c.some(b => b.type === 'text' && /interrupted by user/.test(b.text))) { d.stop++; ask = false; }
        if (r && Array.isArray(r.structuredPatch)) {
          const [a, m] = r.structuredPatch.length ? plusMinus(r.structuredPatch.flatMap(h => h.lines || [])) : [r.originalFile ? 0 : nLines(r.content), 0];
          diff(d, r.filePath, a, m);
        }
      } else if (o.type === 'system' && o.subtype === 'turn_duration') d.long = Math.max(d.long, Math.round((o.durationMs || 0) / 1000));
    }
  }
  for (const [ts, u] of usage.values()) tokens(day('claude', ts), (u.input_tokens || 0) + (u.cache_creation_input_tokens || 0) + (u.cache_read_input_tokens || 0) + (u.output_tokens || 0), u.output_tokens);
  // Older days survive only as daily totals in stats-cache.json (input + output, no cache reads).
  const sc = json(text(J(root, 'stats-cache.json'))) || {};
  const at = s => new Date(s + 'T12:00:00').getTime(), old = s => at(s) < first - 864e5;
  for (const e of sc.dailyActivity || []) if (old(e.date)) use(day('claude', at(e.date)), 'etc', e.toolCallCount || 0);
  for (const e of sc.dailyModelTokens || []) if (old(e.date)) { const n = Object.values(e.tokensByModel || {}).reduce((a, b) => a + b, 0); tokens(day('claude', at(e.date)), n, n); }
  return out;
}

function codex() {
  const root = process.env.CODEX_HOME || J(HOME, '.codex'), out = [], ids = new Set(), seen = new Set();
  for (const f of [...walk(J(root, 'sessions')), ...walk(J(root, 'archived_sessions'))]) {
    if (!/\.jsonl(\.zst)?$/.test(f)) continue;
    let cwd = '', skip = false, prev = null; const items = [], events = [], todo = [], cmdI = [], cmdF = [], chI = [], chF = [];
    for (const o of lines(f, ['session_meta', 'UserMessage', 'user_message', 'token_count', 'turn_context', 'task_complete', 'turn_aborted', '"CommandExecution"', '"FileChange"', '"WebSearch"', '"McpToolCall"', '"function_call"', '"custom_tool_call"'])) {
      const p = o.payload || {}, ts = Date.parse(o.timestamp), it = p.item || {};
      if (o.type === 'session_meta') {
        // scripted runs and subagents are not something the person typed
        if (p.source === 'exec' || p.thread_source === 'subagent' || (p.source && p.source.subagent)) { skip = true; }
        cwd = cwd || p.cwd || ''; if (p.id) ids.add(p.id);
      } else if (o.type === 'turn_context') todo.push(() => model(day('codex', ts), p.model));
      else if (p.type === 'user_message' && typeof p.message === 'string') events.push([ts, p.message, '']);
      else if (p.type === 'token_count' && p.info && p.info.total_token_usage) {
        const a = p.info.total_token_usage, l = p.info.last_token_usage || a, up = prev && a.total_tokens >= prev.total_tokens;
        const n = up ? [a.total_tokens - prev.total_tokens, a.output_tokens - prev.output_tokens] : [l.total_tokens, l.output_tokens]; prev = a;
        todo.push(() => tokens(day('codex', ts), n[0], n[1]));
      } else if (p.type === 'turn_aborted') todo.push(() => { const d = day('codex', ts); if (d && p.reason !== 'replaced') d.stop++; });
      else if (p.type === 'task_complete') todo.push(() => { const d = day('codex', ts); if (d) d.long = Math.max(d.long, Math.round((p.duration_ms || 0) / 1000)); });
      else if (p.type === 'function_call' || p.type === 'custom_tool_call') {
        if (p.name === 'apply_patch') chF.push([ts, p.input || p.arguments || '']);
        else if (/^(exec_command|shell|shell_command|local_shell)$/.test(p.name)) cmdF.push([ts, p.arguments || '', 'cmd']);
      } else if (p.type === 'item_completed') {
        if (it.type === 'UserMessage') items.push([ts, (it.content || []).map(c => c.text || '').join(' '), it.id]);
        else if (it.type === 'CommandExecution') {
          const q = Array.isArray(it.parsed_cmd) ? it.parsed_cmd : [];
          cmdI.push([ts, [].concat(it.command || '').join(' '), q.length && q.every(x => /read|search|list/.test(x.type || '')) ? 'read' : 'cmd']);
        } else if (it.type === 'FileChange') chI.push([ts, it.changes || {}]);
        else if (it.type === 'WebSearch') todo.push(() => use(day('codex', ts), 'web'));
        else if (it.type === 'McpToolCall') todo.push(() => use(day('codex', ts), 'etc'));
      }
    }
    if (skip) continue;
    todo.forEach(fn => fn());
    for (const [ts, c, k] of cmdI.length ? cmdI : cmdF) { const d = day('codex', ts); use(d, k); if (d && isCommit(c)) d.commit++; }
    if (chI.length) for (const [ts, ch] of chI) {
      const d = day('codex', ts); use(d, 'edit');
      for (const [file, c] of Object.entries(ch)) {
        if (c.type === 'add') diff(d, file, nLines(c.content), 0);
        else if (c.type === 'delete') diff(d, file, 0, nLines(c.content));
        else diff(d, file, ...plusMinus(String(c.unified_diff || c.content || '').split('\n')));
      }
    } else for (const [ts, patch] of chF) {
      const d = day('codex', ts); use(d, 'edit');
      for (const part of patch.split(/^\*\*\* (?:Add|Update|Delete) File: /m).slice(1)) { const l = part.split('\n'); diff(d, l[0].trim(), ...plusMinus(l.slice(1))); }
    }
    for (let [ts, t, id] of items.length ? items : events) {
      // the desktop app prepends browser/file context and puts the typed text under this heading
      const m = [...t.matchAll(/^## My request(?: for Codex)?:/gm)].pop(); if (m) t = t.slice(m.index + m[0].length);
      t = t.trim();
      if (!t || /^<[a-z][\w-]*[ >]/.test(t)) continue; // injected context
      const k = id || ts + t; if (seen.has(k)) continue; seen.add(k);
      out.push([ts, t, cwd]);
    }
  }
  const h = J(root, 'history.jsonl');
  if (fs.existsSync(h)) for (const o of lines(h)) if (typeof o.text === 'string' && !ids.has(o.session_id)) out.push([o.ts * 1000, o.text, '']);
  return out;
}

function query(db, sql) {
  let S; try { S = require('node:sqlite').DatabaseSync; } catch { }
  if (S) for (const target of [db, Object.assign(pathToFileURL(db), { search: '?immutable=1' })]) {
    let c; try { c = new S(target, { readOnly: true }); return c.prepare(sql).all(); } catch { } finally { try { c.close(); } catch { } }
  }
  const r = spawnSync('sqlite3', ['-readonly', '-json', db, sql], { maxBuffer: 2 ** 30, encoding: 'utf8' });
  if (r.status === 0) return json(r.stdout || '[]') || [];
  return null;
}
const when = v => typeof v === 'number' ? v : Date.parse(v);
function folderOf(dir) { try { return fileURLToPath(json(text(J(dir, 'workspace.json'))).folder); } catch { return ''; } }
function cursor() {
  const user = J(APPS, 'Cursor', 'User'), db = J(user, 'globalStorage', 'state.vscdb');
  if (!fs.existsSync(db)) return [];
  const x = p => "json_extract(value,'$." + p + "')";
  const com = query(db, `select substr(key,14) id, ${x('createdAt')} a, ${x('modelConfig.modelName')} m, ${x('totalLinesAdded')} p, ${x('totalLinesRemoved')} n, ${x('status')} s from cursorDiskKV where key like 'composerData:%' and json_valid(value)`);
  if (!com) { note('Could not open the Cursor database. Node 22.13+ is needed.'); return []; }
  const C = Object.fromEntries(com.map(c => [c.id, c]));
  const rows = query(db, `select substr(key,10,36) c, ${x('type')} y, case when ${x('type')}=1 then ${x('text')} end t, ${x('createdAt')} a, ${x('modelInfo.modelName')} m, ${x('toolFormerData.name')} f, ${x('tokenCount.inputTokens')} i, ${x('tokenCount.outputTokens')} o from cursorDiskKV where key like 'bubbleId:%' and json_valid(value)`) || [];
  const proj = {};
  for (const e of ls(J(user, 'workspaceStorage'))) {
    const d = J(user, 'workspaceStorage', e.name), folder = folderOf(d), f = J(d, 'state.vscdb'); if (!folder || !fs.existsSync(f)) continue;
    const r = query(f, "select value v from ItemTable where key='composer.composerData'");
    const v = r && r[0] && json(r[0].v); for (const c of (v && v.allComposers) || []) proj[c.composerId] = folder;
  }
  for (const c of com) { const d = day('cursor', c.a); if (d) { d.ln[0] += c.p || 0; d.ln[1] += c.n || 0; if (c.s === 'aborted') d.stop++; } }
  const out = [];
  for (const r of rows) {
    const c = C[r.c] || {}, ts = r.a ? when(r.a) : c.a, d = day('cursor', ts);
    if (r.f) use(d, kindOf(r.f)); tokens(d, (r.i || 0) + (r.o || 0), r.o);
    if (r.y === 1 && r.t) { model(d, r.m || c.m); out.push([ts, r.t, proj[r.c]]); }
  }
  return out;
}

function antigravity() {
  const root = J(HOME, '.gemini'), out = [], h = J(root, 'antigravity-cli', 'history.jsonl'), locked = new Set(), typed = new Set(), done = new Set();
  if (fs.existsSync(h)) for (const o of lines(h)) if (typeof o.display === 'string' && o.type !== 'slash_command') { out.push([o.timestamp, o.display, o.workspace]); typed.add(o.conversationId); }
  for (const app of ['antigravity', 'antigravity-ide', 'antigravity-cli']) {
    const cli = app === 'antigravity-cli';
    for (const e of ls(J(root, app, 'brain'))) {
      const f = J(root, app, 'brain', e.name, '.system_generated', 'logs', 'transcript.jsonl');
      if (done.has(e.name) || (cli && !typed.has(e.name)) || !fs.existsSync(f)) continue; done.add(e.name);
      for (const o of lines(f)) {
        const ts = Date.parse(o.created_at);
        for (const t of o.tool_calls || []) use(day('agy', ts), kindOf(t.name || ''));
        if (cli || o.type !== 'USER_INPUT') continue;
        const m = /<USER_REQUEST>([\s\S]*?)<\/USER_REQUEST>/.exec(o.content || '');
        out.push([ts, (m ? m[1] : o.content || '').trim(), '']);
      }
    }
    if (!cli) for (const e of ls(J(root, app, 'conversations'))) if (e.name.endsWith('.pb')) locked.add(e.name.slice(0, -3));
  }
  const n = [...locked].filter(x => !done.has(x)).length;
  if (n) note(n + ' Antigravity IDE conversation(s) are stored in an unreadable format and were skipped.');
  return out;
}

function gemini() {
  const root = J(HOME, '.gemini'), out = [], known = {}, seen = new Set();
  for (const p of Object.keys((json(text(J(root, 'projects.json'))) || {}).projects || {})) known[crypto.createHash('sha256').update(p).digest('hex')] = p;
  for (const e of ls(J(root, 'tmp'))) {
    const dir = J(root, 'tmp', e.name), proj = text(J(dir, '.project_root')).trim() || known[e.name] || dir, typed = new Set();
    for (const m of json(text(J(dir, 'logs.json'))) || []) if (m.type === 'user' && typeof m.message === 'string') { typed.add(m.sessionId); out.push([Date.parse(m.timestamp), m.message, proj]); }
    // only sessions the person typed in; scripted "gemini -p" runs leave no entry in logs.json
    for (const f of walk(J(dir, 'chats'))) {
      let sid, msgs = []; const whole = f.endsWith('.json') && json(text(f));
      if (whole) { sid = whole.sessionId; msgs = whole.messages || []; }
      else for (const o of lines(f)) { if (o.sessionId) sid = o.sessionId; if (o.type) msgs.push(o); }
      if (!typed.has(sid)) continue; let ask = false;
      const last = new Map(msgs.map(m => [m.id, m])); // later lines replace earlier ones with the same id
      for (const m of last.values()) {
        if (m.id && seen.has(m.id)) continue; seen.add(m.id);
        const d = day('gemini', Date.parse(m.timestamp));
        if (m.type === 'user') ask = true;
        if (m.type === 'info' && /cancel/i.test(String(m.content)) && d) d.stop++;
        if (m.type !== 'gemini') continue;
        if (ask) { model(d, m.model); ask = false; }
        if (m.tokens) tokens(d, m.tokens.total, (m.tokens.output || 0) + (m.tokens.thoughts || 0));
        for (const t of m.toolCalls || []) { use(d, kindOf(t.name || '')); if (d && isCommit(t.args && t.args.command)) d.commit++; }
      }
    }
  }
  return out;
}

function copilot() {
  const out = [], seen = new Set(), files = [];
  for (const app of ['Code', 'Code - Insiders', 'VSCodium']) {
    const user = J(APPS, app, 'User');
    for (const e of ls(J(user, 'workspaceStorage'))) { const d = J(user, 'workspaceStorage', e.name), p = folderOf(d); for (const f of walk(J(d, 'chatSessions'))) files.push([f, p]); }
    for (const f of walk(J(user, 'globalStorage', 'emptyWindowChatSessions'))) files.push([f, '']);
  }
  for (const [f, proj] of files) {
    let s = null;
    if (f.endsWith('.json')) s = json(text(f));
    else if (f.endsWith('.jsonl')) for (const o of lines(f)) { // newer format: a snapshot followed by edits to replay
      if (o.kind === 0) { s = o.v; continue; }
      if (!s || !Array.isArray(o.k) || !o.k.length || o.k.some(k => k === '__proto__')) continue;
      let t = s; for (const k of o.k.slice(0, -1)) { t = t && t[k]; } const k = o.k[o.k.length - 1]; if (!t || typeof t !== 'object') continue;
      if (o.kind === 1) t[k] = o.v;
      else if (o.kind === 2) { const a = Array.isArray(t[k]) ? t[k] : (t[k] = []); if (Number.isInteger(o.i)) a.length = Math.min(a.length, o.i); for (const v of o.v || []) a.push(v); }
    }
    for (const r of (s && s.requests) || []) {
      if (!r || seen.has(r.requestId)) continue; seen.add(r.requestId);
      const ts = r.timestamp, t = r.message && r.message.text, d = day('copilot', ts); if (!d || !t) continue;
      out.push([ts, t, proj]); model(d, r.modelId);
      if (r.isCanceled || (r.modelState && r.modelState.value === 2)) d.stop++;
      for (const p of r.response || []) {
        if (!p) continue;
        if (p.kind === 'toolInvocationSerialized') { use(d, kindOf(p.toolId || '')); const c = p.toolSpecificData && p.toolSpecificData.commandLine; if (isCommit(c && (c.original || c))) d.commit++; }
        if (p.kind === 'textEditGroup') for (const e of (p.edits || []).flat()) if (e && e.range) diff(d, p.uri && p.uri.path, nLines(e.text), Math.max(0, e.range.endLineNumber - e.range.startLineNumber));
      }
    }
  }
  return out;
}

const rows = [];
console.log('\n  Reading local history, this can take a few seconds...\n');
for (const [id, label, fn] of [['claude', 'Claude Code', claude], ['codex', 'Codex', codex], ['cursor', 'Cursor', cursor], ['agy', 'Antigravity', antigravity], ['gemini', 'Gemini CLI', gemini], ['copilot', 'VS Code Copilot', copilot]]) {
  let r = []; try { r = fn(); } catch (e) { note(label + ' failed: ' + e.message); }
  r = r.filter(x => Number.isFinite(x[0]) && x[1]);
  console.log('  ' + label.padEnd(16) + String(r.length).padStart(7) + ' prompts');
  for (const [timestamp, display, project] of r) rows.push({ tool: id, timestamp, display, project: project || '' });
}
for (const n of notes) console.log('  ! ' + n);
if (!rows.length) { console.log('\n  Nothing found.\n'); process.exit(1); }
for (const d of work.values()) if (d.c.some(Boolean) || d.tk[0] || d.ln[0] || d.ln[1] || d.stop || d.long || Object.keys(d.m).length) rows.push(d);

const body = rows.map(r => JSON.stringify(r)).join('\n');
const ascii = () => body.replace(/[\u0080-￿]/g, c => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0')); // clip.exe is not UTF-8
const put = (cmd, args, input) => { const r = spawnSync(cmd, args, { input, stdio: ['pipe', 'ignore', 'ignore'], env: { ...process.env, LC_ALL: 'en_US.UTF-8' } }); return !r.error && r.status === 0; };
const ok = process.argv.includes('--file') ? false
  : process.platform === 'darwin' ? put('pbcopy', [], body)
  : process.platform === 'win32' ? put('clip.exe', [], ascii())
  : (process.env.WAYLAND_DISPLAY && put('wl-copy', [], body)) || put('xclip', ['-sel', 'clip'], body) || put('xsel', ['-ib'], body) || put('clip.exe', [], ascii());
if (ok) console.log('\n  Copied. Go back to the page and paste.\n');
else { const f = J(process.cwd(), 'ttalkkak.jsonl'); fs.writeFileSync(f, body); console.log('\n  Saved to ' + f + '\n  Drop that file on the page.\n'); }
