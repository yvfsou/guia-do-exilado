'use strict';
/** Reads a Lua data file of the form `return { ... }` (PoB2's tree.lua) into plain JS, without running any Lua.
 * Tables keyed 1..n become arrays; anything else becomes an object. Only literals are accepted. */

const ESCAPES = { n: '\n', t: '\t', r: '\r', a: '\x07', b: '\b', f: '\f', v: '\v', '\\': '\\', '"': '"', "'": "'", '\n': '\n' };

function parseLuaTable(text) {
  const src = String(text);
  let i = 0;

  const fail = (msg) => {
    throw new Error(`lua table: ${msg} at ${i}`);
  };
  const longOpen = (at) => /^\[=*\[/.exec(src.slice(at, at + 16));

  function skip() {
    for (;;) {
      const c = src.charCodeAt(i);
      if (c === 32 || c === 9 || c === 10 || c === 13) {
        i++;
      } else if (c === 45 && src.charCodeAt(i + 1) === 45) {
        const long = longOpen(i + 2);
        if (long) {
          const close = `]${long[0].slice(1, -1)}]`;
          const end = src.indexOf(close, i + 2 + long[0].length);
          i = end < 0 ? src.length : end + close.length;
        } else {
          const nl = src.indexOf('\n', i);
          i = nl < 0 ? src.length : nl + 1;
        }
      } else {
        return;
      }
    }
  }

  function str() {
    const q = src[i++];
    let out = '';
    for (;;) {
      const c = src[i++];
      if (c === undefined) fail('unterminated string');
      if (c === q) return out;
      if (c !== '\\') {
        out += c;
        continue;
      }
      const e = src[i++];
      if (e === '\r') {
        out += '\n';
        if (src[i] === '\n') i++;
      } else if (e === 'z') {
        while (/\s/.test(src[i] || '')) i++;
      } else if (e === 'x' && /^[0-9a-fA-F]{2}$/.test(src.slice(i, i + 2))) {
        out += String.fromCharCode(parseInt(src.slice(i, i + 2), 16));
        i += 2;
      } else if (e === 'u' && src[i] === '{') {
        const end = src.indexOf('}', i);
        const cp = end > i ? parseInt(src.slice(i + 1, end), 16) : NaN;
        if (!Number.isInteger(cp) || cp > 0x10ffff) fail('bad \\u escape');
        out += String.fromCodePoint(cp);
        i = end + 1;
      } else if (ESCAPES[e] !== undefined) {
        out += ESCAPES[e];
      } else if (e >= '0' && e <= '9') {
        const m = /^\d{1,3}/.exec(src.slice(i - 1, i + 2))[0];
        i += m.length - 1;
        out += String.fromCharCode(Number(m));
      } else {
        fail(`bad escape \\${e}`);
      }
    }
  }

  function longStr() {
    const open = longOpen(i)[0];
    const close = `]${open.slice(1, -1)}]`;
    const start = i + open.length;
    const end = src.indexOf(close, start);
    if (end < 0) fail('unterminated long string');
    i = end + close.length;
    return src.slice(src[start] === '\n' ? start + 1 : start, end);
  }

  function num() {
    const m = /^-?(0[xX][0-9a-fA-F]+|(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?)/.exec(src.slice(i, i + 48));
    if (!m) fail('bad number');
    i += m[0].length;
    return Number(m[0]);
  }

  function value() {
    skip();
    const c = src[i];
    if (c === '{') return table();
    if (c === '"' || c === "'") return str();
    if (c === '[' && longOpen(i)) return longStr();
    if (c === '-' || c === '.' || (c >= '0' && c <= '9')) return num();
    const w = /^[A-Za-z_]\w*/.exec(src.slice(i, i + 16));
    if (w) {
      i += w[0].length;
      if (w[0] === 'true') return true;
      if (w[0] === 'false') return false;
      if (w[0] === 'nil') return null;
    }
    return fail('unexpected value');
  }

  function key() {
    if (src[i] === '[' && !longOpen(i)) {
      i++;
      const k = value();
      skip();
      if (src[i++] !== ']') fail('expected ]');
      skip();
      if (src[i++] !== '=') fail('expected =');
      return k;
    }
    const w = /^([A-Za-z_]\w*)\s*=(?!=)/.exec(src.slice(i, i + 128));
    if (!w) return undefined;
    i += w[0].length;
    return w[1];
  }

  function table() {
    i++;
    const entries = [];
    let next = 1;
    for (;;) {
      skip();
      if (src[i] === '}') {
        i++;
        break;
      }
      if (i >= src.length) fail('unterminated table');
      const k = key();
      entries.push([k === undefined ? next++ : k, value()]);
      skip();
      if (src[i] === ',' || src[i] === ';') i++;
    }
    if (entries.every(([k], n) => k === n + 1)) return entries.map(([, v]) => v);
    // A mostly filled 1..n list with holes (tree groups) matches tree.json's array with nulls; sparse ids stay an object.
    const ints = entries.length && entries.every(([k]) => Number.isInteger(k) && k > 0);
    let max = 0;
    if (ints) for (const [k] of entries) if (k > max) max = k;
    if (ints && max <= entries.length * 2) {
      const arr = new Array(max).fill(null);
      for (const [k, v] of entries) arr[k - 1] = v;
      return arr;
    }
    const obj = {};
    for (const [k, v] of entries) obj[k] = v;
    return obj;
  }

  skip();
  if (!src.startsWith('return', i)) fail('expected return');
  i += 6;
  const out = value();
  skip();
  if (i < src.length) fail('trailing data');
  return out;
}

Object.assign(exports, { parseLuaTable });
