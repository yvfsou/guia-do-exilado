'use strict';
/** Node.js + koffi host running PoB2 headless through the user's lua51.dll. */
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const koffi = require('koffi');
const { resolveLuaDir, validatePobPath } = require('./pob-discovery.cjs');

const LUA_MULTRET = -1;
const LUA_GLOBALSINDEX = -10002;

class PobError extends Error {
  constructor(code, message, details = null) {
    super(String(message || code || 'PoB2 error'));
    this.name = 'PobError';
    this.code = String(code || 'SIDECAR_ERROR');
    this.details = details ?? null;
  }

  toPayload() {
    return {
      code: this.code,
      message: this.message,
      details: this.details,
    };
  }
}

function toPosix(p) {
  return String(p || '').replace(/\\/g, '/');
}

function luaQuote(s) {
  return String(s || '')
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')
    .replace(/\r/g, '\\r')
    .replace(/\n/g, '\\n');
}

function createLuaCFunctionProto() {
  if (createLuaCFunctionProto._cached) return createLuaCFunctionProto._cached;
  try {
    createLuaCFunctionProto._cached = koffi.proto('int __cdecl LuaCFunction(void* L)');
  } catch {
    createLuaCFunctionProto._cached = 'LuaCFunction';
  }
  return createLuaCFunctionProto._cached;
}

class LuaHost {
  constructor(pobPath) {
    const val = validatePobPath(pobPath);
    if (!val.valid) {
      throw new PobError(val.code || 'POB_PATH_INVALID', val.message, val.details);
    }
    this.config = {
      pobPath: val.path,
      layout: val.layout,
      version: val.version,
      programPath: val.programPath,
      runtimePath: val.runtimePath,
      luaModulesPath: val.luaModulesPath,
      luaDll: val.luaDll,
      luaDir: resolveLuaDir(),
    };
    this._cwdAnchor = process.cwd();
    this._booted = false;
    this._traderLoaded = false;
    this._bridgeReqId = 0;
    this._callbacks = [];
    this._loadedLibs = [];
    this.api = this._loadLua();
    this.L = this.api.luaL_newstate();
    if (!this.L) {
      throw new PobError('POB_BOOT_FAILED', 'Failed to allocate Lua state via lua51.dll.');
    }
  }

  /** lua51.dll on Windows; a PE file cannot load on Linux/macOS, so use the system LuaJIT there. */
  _luaLibraryPath() {
    if (process.platform === 'win32') return this.config.luaDll;
    const names =
      process.platform === 'darwin'
        ? ['libluajit-5.1.2.dylib', 'libluajit-5.1.dylib']
        : ['libluajit-5.1.so.2', 'libluajit-5.1.so', 'libluajit.so'];
    const dirs = ['', '/usr/lib', '/usr/lib64', '/usr/lib/x86_64-linux-gnu', '/usr/local/lib', '/opt/homebrew/lib'];
    for (const name of names) {
      for (const dir of dirs) {
        const full = dir ? path.join(dir, name) : name;
        try {
          koffi.load(full).unload?.();
          return full;
        } catch {
          /* try the next candidate */
        }
      }
    }
    throw new Error('LuaJIT 5.1 not found; install the luajit package (libluajit-5.1)');
  }

  /**
   * PoB matches the English "No such file or directory" to tell a missing Settings.xml from a real error.
   * Electron sets the user's locale (e.g. pt_BR), which localizes strerror; force the messages back to English.
   */
  _forceEnglishErrors() {
    if (process.platform === 'win32') return;
    try {
      const libc = koffi.load(process.platform === 'darwin' ? 'libc.dylib' : 'libc.so.6');
      const setlocale = libc.func('const char* setlocale(int category, const char* locale)');
      const LC_MESSAGES = process.platform === 'darwin' ? 6 : 5;
      setlocale(LC_MESSAGES, 'C');
    } catch {
      /* best effort */
    }
  }

  _loadLua() {
    this._forceEnglishErrors();
    if (process.platform === 'win32') {
      try {
        const kernel32 = koffi.load('kernel32.dll');
        const SetDllDirectoryW = kernel32.func('bool __stdcall SetDllDirectoryW(str16 lpPathName)');
        SetDllDirectoryW(this.config.runtimePath);
      } catch {
        /* ignore if unavailable */
      }
    }

    // Preload dependent DLLs from runtimePath so LuaJIT package.loadlib resolves them.
    for (const dep of ['zlib1.dll', 'libcurl.dll', 'lcurl.dll']) {
      const depPath = path.join(this.config.runtimePath, dep);
      if (fs.existsSync(depPath)) {
        try {
          this._loadedLibs.push(koffi.load(depPath));
        } catch {
          /* best effort */
        }
      }
    }

    let lua;
    try {
      lua = koffi.load(this._luaLibraryPath());
    } catch (err) {
      throw new PobError('POB_BOOT_FAILED', `Failed to load the Lua engine: ${err?.message || err}`, {
        luaDll: this.config.luaDll,
      });
    }

    const LuaCFunction = createLuaCFunctionProto();
    return {
      LuaCFunction,
      luaL_newstate: lua.func('void* __cdecl luaL_newstate()'),
      luaL_openlibs: lua.func('void __cdecl luaL_openlibs(void* L)'),
      luaL_loadbuffer: lua.func('int __cdecl luaL_loadbuffer(void* L, const uint8_t* buff, size_t sz, const char* name)'),
      luaL_loadstring: lua.func('int __cdecl luaL_loadstring(void* L, const char* s)'),
      lua_pcall: lua.func('int __cdecl lua_pcall(void* L, int nargs, int nresults, int errfunc)'),
      lua_tolstring_str: lua.func('const char* __cdecl lua_tolstring(void* L, int idx, void* len)'),
      lua_tolstring_ptr: lua.func('void* __cdecl lua_tolstring(void* L, int idx, _Out_ size_t* len)'),
      lua_pushlstring: lua.func('void __cdecl lua_pushlstring(void* L, const uint8_t* s, size_t len)'),
      lua_pushstring: lua.func('void __cdecl lua_pushstring(void* L, const char* s)'),
      lua_pushnil: lua.func('void __cdecl lua_pushnil(void* L)'),
      lua_pushcclosure: lua.func('void __cdecl lua_pushcclosure(void* L, LuaCFunction* fn, int n)'),
      lua_setfield: lua.func('void __cdecl lua_setfield(void* L, int idx, const char* k)'),
      lua_getfield: lua.func('void __cdecl lua_getfield(void* L, int idx, const char* k)'),
      lua_gettop: lua.func('int __cdecl lua_gettop(void* L)'),
      lua_settop: lua.func('void __cdecl lua_settop(void* L, int idx)'),
      lua_close: lua.func('void __cdecl lua_close(void* L)'),
    };
  }

  _withProgramCwd(fn) {
    const prev = process.cwd();
    try {
      process.chdir(this.config.programPath);
      return fn();
    } finally {
      try {
        process.chdir(prev);
      } catch {
        process.chdir(this._cwdAnchor);
      }
    }
  }

  _readLuaString(idx) {
    try {
      return this.api.lua_tolstring_str(this.L, idx, null) || '';
    } catch {
      return '';
    }
  }

  _readLuaBuffer(idx) {
    const lenOut = [0];
    const ptr = this.api.lua_tolstring_ptr(this.L, idx, lenOut);
    if (!ptr) return null;
    const len = Number(lenOut[0]) || 0;
    if (len <= 0) return Buffer.alloc(0);
    return Buffer.from(koffi.decode(ptr, 'uint8_t', len));
  }

  _pushLuaBuffer(buf) {
    const b = Buffer.isBuffer(buf) ? buf : Buffer.from(buf || []);
    if (b.length === 0) {
      this.api.lua_pushstring(this.L, '');
    } else {
      this.api.lua_pushlstring(this.L, b, b.length);
    }
  }

  _check(status, what, closeOnError = false) {
    if (status === 0) return;
    const text = this._readLuaString(-1) || '?';
    try {
      this.api.lua_settop(this.L, 0);
    } catch {
      /* ignore */
    }
    if (closeOnError) this.close();
    throw new PobError(closeOnError ? 'POB_BOOT_FAILED' : 'LUA_ERROR', `Lua error during ${what}: ${text}`);
  }

  _dostring(code, what, closeOnError = false) {
    const buf = Buffer.from(String(code || ''), 'utf8');
    const chunk = buf.length ? buf : Buffer.alloc(1);
    this._check(this.api.luaL_loadbuffer(this.L, chunk, buf.length, `=${what}`), what, closeOnError);
    this._check(this.api.lua_pcall(this.L, 0, LUA_MULTRET, 0), what, closeOnError);
  }

  _loadFileBuffer(filePath, what, closeOnError = false) {
    const buf = fs.readFileSync(filePath);
    const chunk = buf.length ? buf : Buffer.alloc(1);
    this._check(this.api.luaL_loadbuffer(this.L, chunk, buf.length, `@${toPosix(filePath)}`), what, closeOnError);
    this._check(this.api.lua_pcall(this.L, 0, LUA_MULTRET, 0), what, closeOnError);
  }

  _bindGlobalCallback(name, fn) {
    const cb = koffi.register(fn, koffi.pointer(this.api.LuaCFunction));
    this._callbacks.push(cb);
    this.api.lua_pushcclosure(this.L, cb, 0);
    this.api.lua_setfield(this.L, LUA_GLOBALSINDEX, name);
  }

  _registerHostCallbacks() {
    this._bindGlobalCallback('Deflate', (L) => {
      try {
        const argc = this.api.lua_gettop(L);
        if (argc < 1) {
          this.api.lua_pushnil(L);
          this.api.lua_pushstring(L, 'Deflate expects 1 argument');
          return 2;
        }
        const raw = this._readLuaBuffer(1);
        if (raw === null) {
          this.api.lua_pushnil(L);
          this.api.lua_pushstring(L, 'Deflate argument must be a string');
          return 2;
        }
        const compressed = zlib.deflateSync(raw);
        this._pushLuaBuffer(compressed);
        return 1;
      } catch (err) {
        this.api.lua_pushnil(L);
        this.api.lua_pushstring(L, String(err?.message || err));
        return 2;
      }
    });

    this._bindGlobalCallback('Inflate', (L) => {
      try {
        const argc = this.api.lua_gettop(L);
        if (argc < 1) {
          this.api.lua_pushnil(L);
          this.api.lua_pushstring(L, 'Inflate expects 1 argument');
          return 2;
        }
        const raw = this._readLuaBuffer(1);
        if (raw === null) {
          this.api.lua_pushnil(L);
          this.api.lua_pushstring(L, 'Inflate argument must be a string');
          return 2;
        }
        let out;
        try {
          out = zlib.inflateSync(raw);
        } catch {
          out = zlib.inflateRawSync(raw);
        }
        this._pushLuaBuffer(out);
        return 1;
      } catch (err) {
        this.api.lua_pushnil(L);
        this.api.lua_pushstring(L, String(err?.message || err));
        return 2;
      }
    });

    this._bindGlobalCallback('ConPrintf', (L) => {
      try {
        const argc = this.api.lua_gettop(L);
        if (argc >= 1) {
          const msg = this._readLuaString(1);
          if (msg) process.stderr.write(`[pob-lua] ${msg}\n`);
        }
      } catch {
        /* ignore console printf failures */
      }
      return 0;
    });

    this._bindGlobalCallback('ConPrintTable', () => 0);
  }

  boot() {
    if (this._booted) return;
    if (!this.L) {
      throw new PobError('POB_BOOT_FAILED', 'Lua state is not initialized.');
    }

    this.api.luaL_openlibs(this.L);

    const src = toPosix(this.config.programPath);
    const runtime = toPosix(this.config.runtimePath);
    const luaModules = toPosix(this.config.luaModulesPath);
    const luaDir = this.config.luaDir;
    const bridge = toPosix(path.join(luaDir, 'bridge.lua'));
    const headlessWrapper = toPosix(path.join(luaDir, 'pob_headless_wrapper.lua'));
    const simplegraphicDef = toPosix(path.join(luaDir, 'pob_simplegraphic.def.lua'));
    const workerInit = toPosix(path.join(luaDir, 'worker_init.lua'));

    const prelude = [
      `POE2VALUE_BRIDGE = "${luaQuote(bridge)}"`,
      `POE2VALUE_HEADLESS_WRAPPER = "${luaQuote(headlessWrapper)}"`,
      `POE2VALUE_SIMPLEGRAPHIC_DEF = "${luaQuote(simplegraphicDef)}"`,
      `POE2VALUE_POB_PROGRAM = "${luaQuote(src)}"`,
      `package.path = table.concat({ "${luaQuote(src)}/?.lua", "${luaQuote(src)}/?/init.lua", "${luaQuote(luaModules)}/?.lua", "${luaQuote(luaModules)}/?/init.lua", package.path }, ";")`,
      `package.cpath = table.concat({ "${luaQuote(runtime)}/?.dll", package.cpath }, ";")`,
      `arg = { [0] = "${luaQuote(workerInit)}" }`,
      // PoB files start with a "#@ SimpleGraphic" line; newer system LuaJIT builds no longer skip it.
      `local rawloadfile = loadfile
loadfile = function(name, ...)
  local f, err = rawloadfile(name, ...)
  if f or type(name) ~= "string" or not tostring(err):find("unexpected symbol near '#'", 1, true) then return f, err end
  local h = io.open(name, "rb")
  if not h then return f, err end
  local text = h:read("*a")
  h:close()
  return loadstring((text:gsub("^#[^\\n]*", "")), "@" .. name)
end
dofile = function(name)
  local f, err = loadfile(name)
  if not f then error(err, 2) end
  return f()
end`,
      // Windows-only native modules: lua-utf8 gets a pure-Lua stand-in elsewhere.
      ...(process.platform === 'win32'
        ? []
        : [`package.preload["lua-utf8"] = assert(loadfile("${luaQuote(toPosix(path.join(luaDir, 'utf8_shim.lua')))}"))`]),
      `io.stdout:setvbuf("no")`,
      `io.stdout = io.stderr`,
    ].join('\n');

    this._dostring(prelude, 'prelude', true);

    this._withProgramCwd(() => {
      this._loadFileBuffer(path.join(luaDir, 'worker_init.lua'), 'worker_init.lua', true);
    });

    // Re-bind after worker_init.lua so pob_simplegraphic.def.lua stubs do not shadow Deflate/Inflate/ConPrintf.
    this._registerHostCallbacks();
    this._booted = true;
  }

  dispatchBridge(method, params = {}) {
    if (!this._booted) this.boot();
    const id = ++this._bridgeReqId;
    const payload = JSON.stringify({ id, method, params: params || {} });
    const rawReply = this._withProgramCwd(() => {
      this.api.lua_getfield(this.L, LUA_GLOBALSINDEX, 'poe2value_dispatch');
      this.api.lua_pushstring(this.L, payload);
      this._check(this.api.lua_pcall(this.L, 1, 1, 0), `bridge:${method}`);
      const msg = this._readLuaString(-1);
      this.api.lua_settop(this.L, 0);
      return msg;
    });

    if (!rawReply) {
      throw new PobError('LUA_EMPTY_RESPONSE', `Bridge returned empty response for '${method}'.`);
    }
    let reply;
    try {
      reply = JSON.parse(rawReply);
    } catch (err) {
      throw new PobError('LUA_INVALID_JSON', `Bridge returned invalid JSON for '${method}': ${err?.message || err}`);
    }
    if (!reply.ok) {
      const errObj = reply.error || {};
      throw new PobError(errObj.code || 'CALC_FAILED', errObj.message || `Lua bridge error in '${method}'.`, errObj.details ?? null);
    }
    return reply.result ?? {};
  }

  ensureTraderLoaded() {
    if (!this._booted) this.boot();
    if (this._traderLoaded) return;
    const traderPath = path.join(this.config.luaDir, 'trader_bridge.lua');
    if (!fs.existsSync(traderPath)) {
      throw new PobError('TRADER_LUA_MISSING', `trader_bridge.lua not found at ${traderPath}`);
    }
    this._withProgramCwd(() => {
      this._loadFileBuffer(traderPath, 'trader_bridge.lua');
    });
    this._traderLoaded = true;
  }

  dispatchTrader(method, params = {}) {
    this.ensureTraderLoaded();
    const payload = JSON.stringify({ method, params: params || {} });
    const rawReply = this._withProgramCwd(() => {
      this.api.lua_getfield(this.L, LUA_GLOBALSINDEX, 'gde_trader_dispatch');
      this.api.lua_pushstring(this.L, payload);
      this._check(this.api.lua_pcall(this.L, 1, 1, 0), `trader:${method}`);
      const msg = this._readLuaString(-1);
      this.api.lua_settop(this.L, 0);
      return msg;
    });

    if (!rawReply) {
      throw new PobError('TRADER_LUA_EMPTY', `Empty response from trader_bridge.lua for '${method}'.`);
    }
    let reply;
    try {
      reply = JSON.parse(rawReply);
    } catch (err) {
      throw new PobError('TRADER_LUA_INVALID_JSON', `Invalid JSON from trader_bridge.lua for '${method}': ${err?.message || err}`);
    }
    if (!reply.ok) {
      const errObj = reply.error || {};
      throw new PobError(errObj.code || 'TRADER_LUA_ERROR', errObj.message || 'Trader Lua call failed.', errObj.details ?? null);
    }
    return reply.result ?? {};
  }

  close() {
    if (this.L) {
      try {
        this.api.lua_close(this.L);
      } catch {
        /* ignore */
      }
      this.L = null;
    }
    this._booted = false;
    this._traderLoaded = false;

    for (const cb of this._callbacks) {
      try {
        koffi.unregister(cb);
      } catch {
        /* ignore */
      }
    }
    this._callbacks = [];

    try {
      process.chdir(this._cwdAnchor);
    } catch {
      /* ignore */
    }
  }
}

module.exports = { LuaHost, PobError };
