const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, 'postman', 'collections', 'Fitinity Community API');
const OUT = path.join(__dirname, 'Fitinity Community API.postman_collection.json');

// ---------- Minimal YAML parser (subset: maps, lists, scalars, quoted/block strings) ----------
function parseDoubleQuoted(s) {
  // s includes surrounding quotes, may span lines (YAML folding rules)
  let body = s.slice(1, -1);
  let out = '';
  let i = 0;
  while (i < body.length) {
    const c = body[i];
    if (c === '\\') {
      const n = body[i + 1];
      if (n === '\n') { // escaped line break: skip it and leading whitespace of next line
        i += 2;
        while (i < body.length && (body[i] === ' ' || body[i] === '\t')) i++;
        continue;
      }
      i += 2;
      switch (n) {
        case 'n': out += '\n'; break;
        case 'r': out += '\r'; break;
        case 't': out += '\t'; break;
        case '0': out += '\0'; break;
        case '"': out += '"'; break;
        case '\\': out += '\\'; break;
        case '/': out += '/'; break;
        case ' ': out += ' '; break;
        case 'b': out += '\b'; break;
        case 'f': out += '\f'; break;
        case 'x': out += String.fromCharCode(parseInt(body.substr(i, 2), 16)); i += 2; break;
        case 'u': out += String.fromCharCode(parseInt(body.substr(i, 4), 16)); i += 4; break;
        case 'U': out += String.fromCodePoint(parseInt(body.substr(i, 8), 16)); i += 8; break;
        default: out += n;
      }
    } else if (c === '\n') {
      // line folding: trim trailing spaces already emitted, consume following blank lines
      out = out.replace(/[ \t]+$/, '');
      let count = 0;
      while (body[i] === '\n') {
        count++;
        i++;
        while (i < body.length && (body[i] === ' ' || body[i] === '\t')) i++;
      }
      out += count === 1 ? ' ' : '\n'.repeat(count - 1);
    } else {
      out += c;
      i++;
    }
  }
  return out;
}

function parseSingleQuoted(s) {
  const body = s.slice(1, -1);
  return body.replace(/\n[ \t]*/g, ' ').replace(/''/g, "'");
}

function parsePlain(s) {
  const t = s.trim();
  if (t === '' || t === '~' || t === 'null') return null;
  if (t === 'true') return true;
  if (t === 'false') return false;
  if (/^-?\d+(\.\d+)?$/.test(t)) return Number(t);
  if (t === '[]') return [];
  if (t === '{}') return {};
  return t;
}

function parseYaml(text) {
  text = text.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
  const lines = text.split('\n');
  let pos = 0;

  const indentOf = (l) => l.length - l.trimStart().length;
  const isBlank = (l) => l.trim() === '' || l.trim().startsWith('#');

  function skipBlank() {
    while (pos < lines.length && isBlank(lines[pos])) pos++;
  }

  // Reads a scalar value starting from `first` (text after "key:" or "- "), possibly consuming more lines
  function readScalar(first, parentIndent) {
    const f = first.trim();
    if (f.startsWith('"')) {
      let acc = first.trimStart();
      // find closing unescaped quote
      const closed = (s) => {
        for (let i = 1; i < s.length; i++) {
          if (s[i] === '\\') { i++; continue; }
          if (s[i] === '"') return i === s.length - 1 || s.slice(i + 1).trim() === '' || s.slice(i + 1).trim().startsWith('#') ? i : -1;
        }
        return -1;
      };
      let idx = closed(acc);
      while (idx < 0 && pos < lines.length) {
        acc += '\n' + lines[pos++];
        idx = closed(acc);
      }
      return parseDoubleQuoted(acc.slice(0, idx + 1));
    }
    if (f.startsWith("'")) {
      let acc = first.trimStart();
      const closed = (s) => {
        for (let i = 1; i < s.length; i++) {
          if (s[i] === "'") {
            if (s[i + 1] === "'") { i++; continue; }
            return i;
          }
        }
        return -1;
      };
      let idx = closed(acc);
      while (idx < 0 && pos < lines.length) {
        acc += '\n' + lines[pos++];
        idx = closed(acc);
      }
      return parseSingleQuoted(acc.slice(0, idx + 1));
    }
    const bm = f.match(/^([|>])([+-]?)(\d*)$/);
    if (bm) {
      const style = bm[1];
      const chomp = bm[2];
      const blockLines = [];
      let blockIndent = null;
      while (pos < lines.length) {
        const l = lines[pos];
        if (l.trim() === '') { blockLines.push(''); pos++; continue; }
        const ind = indentOf(l);
        if (ind <= parentIndent) break;
        if (blockIndent === null) blockIndent = ind;
        if (ind < blockIndent) break;
        blockLines.push(l.slice(blockIndent));
        pos++;
      }
      // trailing blank lines
      let trailing = 0;
      while (blockLines.length && blockLines[blockLines.length - 1] === '') { blockLines.pop(); trailing++; }
      let result;
      if (style === '|') result = blockLines.join('\n');
      else {
        result = '';
        blockLines.forEach((l, i) => {
          if (i === 0) result = l;
          else if (l === '') result += '\n';
          else if (blockLines[i - 1] === '') result += l;
          else result += ' ' + l;
        });
      }
      if (chomp === '-') return result;
      if (chomp === '+') return result + '\n'.repeat(trailing + 1);
      return result + '\n';
    }
    // plain scalar, strip trailing comment
    let plain = first.replace(/\s+#.*$/, '');
    // flow collections (simple)
    if (/^[\[{]/.test(plain.trim())) {
      try { return JSON.parse(plain.trim()); } catch (e) { /* fall through */ }
    }
    return parsePlain(plain);
  }

  function parseBlock(indent) {
    skipBlank();
    if (pos >= lines.length) return null;
    const line = lines[pos];
    const ind = indentOf(line);
    if (ind < indent) return null;
    if (line.trimStart().startsWith('- ') || line.trim() === '-') return parseList(ind);
    return parseMap(ind);
  }

  function parseList(indent) {
    const arr = [];
    while (true) {
      skipBlank();
      if (pos >= lines.length) break;
      const line = lines[pos];
      const ind = indentOf(line);
      if (ind !== indent || !(line.trimStart().startsWith('- ') || line.trim() === '-')) break;
      const rest = line.trimStart().slice(1); // after '-'
      const restTrim = rest.trimStart();
      if (restTrim === '') {
        pos++;
        arr.push(parseBlock(indent + 1));
      } else if (/^[^\s"'\[{#|>-][^:]*:(\s|$)/.test(restTrim) || /^["'][^"']*["']:\s/.test(restTrim)) {
        // inline map start: rewrite the line as a map entry at deeper indent
        const newIndent = indent + (rest.length - restTrim.length) + 1;
        lines[pos] = ' '.repeat(newIndent) + restTrim;
        arr.push(parseMap(newIndent));
      } else {
        pos++;
        arr.push(readScalar(restTrim, indent));
      }
    }
    return arr;
  }

  function parseMap(indent) {
    const obj = {};
    while (true) {
      skipBlank();
      if (pos >= lines.length) break;
      const line = lines[pos];
      const ind = indentOf(line);
      if (ind !== indent) break;
      const t = line.trimStart();
      if (t.startsWith('- ')) break;
      const m = t.match(/^("(?:[^"\\]|\\.)*"|'(?:[^']|'')*'|[^:]+?):(?:\s+(.*))?$/);
      if (!m) throw new Error('Cannot parse line ' + (pos + 1) + ': ' + line);
      let key = m[1];
      if (key.startsWith('"')) key = parseDoubleQuoted(key);
      else if (key.startsWith("'")) key = parseSingleQuoted(key);
      const valText = m[2];
      pos++;
      if (valText === undefined || valText.trim() === '' || valText.trim().startsWith('#')) {
        // nested block or null
        skipBlank();
        if (pos < lines.length) {
          const nl = lines[pos];
          const nInd = indentOf(nl);
          const isList = nl.trimStart().startsWith('- ') || nl.trim() === '-';
          if (nInd > indent || (nInd === indent && isList)) {
            obj[key] = parseBlock(nInd);
            continue;
          }
        }
        obj[key] = null;
      } else {
        obj[key] = readScalar(valText, indent);
      }
    }
    return obj;
  }

  const result = parseBlock(0);
  return result;
}

// ---------- Conversion helpers ----------
const kvList = (v) => {
  // headers can be map or array
  if (!v) return [];
  if (Array.isArray(v)) {
    return v.map((h) => {
      const o = { key: h.key, value: h.value == null ? '' : String(h.value) };
      if (h.description) o.description = h.description;
      if (h.disabled) o.disabled = true;
      return o;
    });
  }
  return Object.entries(v).map(([key, value]) => ({ key, value: value == null ? '' : String(value) }));
};

function convertAuth(auth) {
  if (!auth || !auth.type) return undefined;
  if (auth.type === 'noauth') return { type: 'noauth' };
  const creds = auth.credentials;
  let arr = [];
  if (Array.isArray(creds)) {
    arr = creds.map((c) => ({ key: c.key, value: c.value, type: typeof c.value === 'boolean' ? 'boolean' : 'string' }));
  } else if (creds && typeof creds === 'object') {
    arr = Object.entries(creds).map(([key, value]) => ({
      key,
      value: value == null ? '' : value,
      type: typeof value === 'boolean' ? 'boolean' : 'string',
    }));
  }
  return { type: auth.type, [auth.type]: arr };
}

function convertAuthDef(auth) {
  if (Array.isArray(auth)) return auth.length ? convertAuth(auth[0]) : undefined;
  return convertAuth(auth);
}

function convertScripts(scripts) {
  if (!Array.isArray(scripts) || !scripts.length) return undefined;
  const events = [];
  for (const s of scripts) {
    let listen;
    if (/beforeRequest|beforeQuery|beforeInvoke/i.test(s.type)) listen = 'prerequest';
    else if (/afterResponse|onIncomingMessage/i.test(s.type)) listen = 'test';
    else continue;
    events.push({
      listen,
      script: { type: 'text/javascript', exec: String(s.code || '').split(/\r?\n/) },
    });
  }
  return events.length ? events : undefined;
}

function parseUrl(raw) {
  const url = { raw };
  try {
    let rest = raw;
    const pm = rest.match(/^([a-zA-Z][a-zA-Z0-9+.-]*):\/\//);
    if (pm) { url.protocol = pm[1]; rest = rest.slice(pm[0].length); }
    let query = '';
    const qi = rest.indexOf('?');
    if (qi >= 0) { query = rest.slice(qi + 1); rest = rest.slice(0, qi); }
    const hi = rest.indexOf('/');
    let hostPort = hi >= 0 ? rest.slice(0, hi) : rest;
    const pathStr = hi >= 0 ? rest.slice(hi + 1) : '';
    const pi = hostPort.lastIndexOf(':');
    if (pi >= 0 && /^\d+$/.test(hostPort.slice(pi + 1))) {
      url.port = hostPort.slice(pi + 1);
      hostPort = hostPort.slice(0, pi);
    }
    url.host = hostPort.split('.');
    if (pathStr) url.path = pathStr.split('/');
    if (query) {
      url.query = query.split('&').map((p) => {
        const [k, ...v] = p.split('=');
        return { key: k, value: v.join('=') };
      });
    }
  } catch (e) { /* keep raw only */ }
  return url;
}

function convertBody(body) {
  if (!body || !body.type || body.type === 'none') return undefined;
  const c = body.content;
  switch (body.type) {
    case 'json':
      return { mode: 'raw', raw: c == null ? '' : String(c), options: { raw: { language: 'json' } } };
    case 'text':
      return { mode: 'raw', raw: c == null ? '' : String(c), options: { raw: { language: 'text' } } };
    case 'xml':
      return { mode: 'raw', raw: c == null ? '' : String(c), options: { raw: { language: 'xml' } } };
    case 'html':
      return { mode: 'raw', raw: c == null ? '' : String(c), options: { raw: { language: 'html' } } };
    case 'javascript':
      return { mode: 'raw', raw: c == null ? '' : String(c), options: { raw: { language: 'javascript' } } };
    case 'urlencoded':
      return {
        mode: 'urlencoded',
        urlencoded: (c || []).map((i) => {
          const o = { key: i.key, value: i.value == null ? '' : String(i.value), type: 'text' };
          if (i.description) o.description = i.description;
          if (i.disabled) o.disabled = true;
          return o;
        }),
      };
    case 'formdata':
      return {
        mode: 'formdata',
        formdata: (c || []).map((i) => {
          const o = { key: i.key, type: i.type === 'file' ? 'file' : 'text' };
          if (o.type === 'file') {
            const src = Array.isArray(i.src) ? i.src : i.src != null ? [i.src] : [];
            o.src = src.length === 1 ? src[0] : src;
          } else {
            o.value = i.value == null ? '' : String(i.value);
          }
          if (i.contentType) o.contentType = i.contentType;
          if (i.description) o.description = i.description;
          if (i.disabled) o.disabled = true;
          return o;
        }),
      };
    case 'file':
      return { mode: 'file', file: {} };
    default:
      return undefined;
  }
}

function convertRequest(def, fallbackName) {
  const name = def.name || fallbackName;
  const rawUrl = def.url || '';
  const url = parseUrl(rawUrl);
  if (Array.isArray(def.queryParams) && def.queryParams.length) {
    url.query = def.queryParams.map((q) => {
      const o = { key: q.key, value: q.value == null ? '' : String(q.value) };
      if (q.description) o.description = q.description;
      if (q.disabled) o.disabled = true;
      return o;
    });
  }
  if (Array.isArray(def.pathVariables) && def.pathVariables.length) {
    url.variable = def.pathVariables.map((p) => ({ key: p.key, value: p.value == null ? '' : String(p.value) }));
  }
  const request = {
    method: (def.method || 'GET').toUpperCase(),
    header: kvList(def.headers),
    url,
  };
  const body = convertBody(def.body);
  if (body) request.body = body;
  const auth = convertAuth(def.auth);
  if (auth) request.auth = auth;
  if (def.description) request.description = def.description;
  const item = { name, request, response: [] };
  const events = convertScripts(def.scripts);
  if (events) item.event = events;
  return item;
}

function readDefinition(dir) {
  const p = path.join(dir, '.resources', 'definition.yaml');
  if (!fs.existsSync(p)) return {};
  return parseYaml(fs.readFileSync(p, 'utf8')) || {};
}

function buildItems(dir) {
  const entries = fs.readdirSync(dir, { withFileTypes: true }).filter((e) => e.name !== '.resources');
  const items = [];
  for (const e of entries) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) {
      const def = readDefinition(full);
      const folder = { name: def.name || e.name, item: buildItems(full) };
      if (def.description) folder.description = def.description;
      const auth = convertAuthDef(def.auth);
      if (auth) folder.auth = auth;
      const events = convertScripts(def.scripts);
      if (events) folder.event = events;
      items.push({ order: def.order == null ? 0 : def.order, node: folder });
    } else if (e.name.endsWith('.request.yaml')) {
      const def = parseYaml(fs.readFileSync(full, 'utf8')) || {};
      if (def.$kind && def.$kind !== 'http-request') {
        console.warn('Skipping non-HTTP request:', e.name);
        continue;
      }
      items.push({
        order: def.order == null ? 0 : def.order,
        node: convertRequest(def, e.name.replace(/\.request\.yaml$/, '')),
      });
    }
  }
  items.sort((a, b) => a.order - b.order);
  return items.map((i) => i.node);
}

// ---------- Main ----------
const def = readDefinition(ROOT);
const collection = {
  info: {
    name: def.name || 'Fitinity Community API',
    schema: 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json',
  },
  item: buildItems(ROOT),
};
if (def.description) collection.info.description = def.description;
const auth = convertAuthDef(def.auth);
if (auth) collection.auth = auth;
const events = convertScripts(def.scripts);
if (events) collection.event = events;
if (Array.isArray(def.variables) && def.variables.length) {
  collection.variable = def.variables.map((v) => {
    const o = { key: v.key, value: v.value == null ? '' : String(v.value) };
    if (v.description) o.description = v.description;
    if (v.disabled) o.disabled = true;
    if (v.secret) o.type = 'secret';
    return o;
  });
}

fs.writeFileSync(OUT, JSON.stringify(collection, null, 2), 'utf8');

// Validate
const check = JSON.parse(fs.readFileSync(OUT, 'utf8'));
let count = 0;
(function walk(items) { for (const i of items) { if (i.item) walk(i.item); else count++; } })(check.item);
console.log('OK: ' + OUT);
console.log('Requests: ' + count + ', top-level items: ' + check.item.length + ', variables: ' + (check.variable || []).length);
