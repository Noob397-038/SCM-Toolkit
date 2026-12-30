import test from "node:test";
import assert from "node:assert";
import { createStorage, storage } from "../js/core/storage.js";

function createFakeBackend() {
  const map = new Map();
  return {
    map,
    get length() {
      return map.size;
    },
    key(index) {
      const keys = Array.from(map.keys());
      return index >= 0 && index < keys.length ? keys[index] : null;
    },
    getItem(key) {
      return map.has(key) ? map.get(key) : null;
    },
    setItem(key, value) {
      map.set(String(key), String(value));
    },
    removeItem(key) {
      map.delete(key);
    }
  };
}

test("save and load round trip for string, number, object, and array", () => {
  const backend = createFakeBackend();
  const s = createStorage(backend);

  assert.deepStrictEqual(s.save("str", "hello"), { ok: true });
  assert.deepStrictEqual(s.save("num", 42.5), { ok: true });
  assert.deepStrictEqual(s.save("obj", { a: 1, nested: { ok: true } }), { ok: true });
  assert.deepStrictEqual(s.save("arr", [1, "two", { three: 3 }]), { ok: true });
  assert.deepStrictEqual(s.save("zero", 0), { ok: true });
  assert.deepStrictEqual(s.save("bool", false), { ok: true });
  assert.deepStrictEqual(s.save("empty", ""), { ok: true });
  assert.deepStrictEqual(s.save("nil", null), { ok: true });

  assert.strictEqual(s.load("str"), "hello");
  assert.strictEqual(s.load("num"), 42.5);
  assert.deepStrictEqual(s.load("obj"), { a: 1, nested: { ok: true } });
  assert.deepStrictEqual(s.load("arr"), [1, "two", { three: 3 }]);
  assert.strictEqual(s.load("zero", 99), 0);
  assert.strictEqual(s.load("bool", true), false);
  assert.strictEqual(s.load("empty", "fallback"), "");
  assert.strictEqual(s.load("nil", "fallback"), null);
});

test("load returns fallback when key is missing, corrupt, or unknown version", () => {
  const backend = createFakeBackend();
  const s = createStorage(backend);

  assert.strictEqual(s.load("missing", "default"), "default");

  backend.setItem("scm-toolkit:corrupt", "{not valid json");
  assert.strictEqual(s.load("corrupt", "fallback-corrupt"), "fallback-corrupt");

  backend.setItem("scm-toolkit:future", JSON.stringify({ v: 99, data: "secret" }));
  assert.strictEqual(s.load("future", "fallback-version"), "fallback-version");
});

test("keys are prefixed in backend, keys() hides prefix, and foreign keys are ignored", () => {
  const backend = createFakeBackend();
  const s = createStorage(backend);

  backend.setItem("other-app:setting", "ignored");
  backend.setItem("plain-key", "ignored-too");
  s.save("alpha", 1);
  s.save("beta", 2);

  assert.ok(backend.map.has("scm-toolkit:alpha"));
  assert.ok(backend.map.has("scm-toolkit:beta"));
  assert.deepStrictEqual(s.keys().sort(), ["alpha", "beta"]);

  const exported = JSON.parse(s.exportAll());
  assert.strictEqual(exported.app, "scm-toolkit");
  assert.strictEqual(exported.version, 1);
  assert.ok(typeof exported.exportedAt === "string" && exported.exportedAt.length > 0);
  assert.deepStrictEqual(exported.items, { alpha: 1, beta: 2 });
});

test("remove deletes only the requested prefixed key", () => {
  const backend = createFakeBackend();
  const s = createStorage(backend);

  s.save("one", 1);
  s.save("two", 2);
  s.remove("one");

  assert.strictEqual(s.load("one", null), null);
  assert.strictEqual(s.load("two", null), 2);
  assert.deepStrictEqual(s.keys(), ["two"]);
});

test("save returns ok:false when setItem throws", () => {
  const failingBackend = {
    length: 0,
    key() {
      return null;
    },
    getItem() {
      return null;
    },
    setItem() {
      throw new Error("QuotaExceededError");
    },
    removeItem() {}
  };

  const s = createStorage(failingBackend);
  const result = s.save("big", "x".repeat(10));
  assert.strictEqual(result.ok, false);
  assert.ok(typeof result.error === "string" && result.error.length > 0);
});

test("exportAll then importAll reproduces data in a fresh storage", () => {
  const source = createStorage(createFakeBackend());
  source.save("eoq", { demand: 1200, cost: 50 });
  source.save("notes", ["first", "second"]);

  const dump = source.exportAll();

  const target = createStorage(createFakeBackend());
  const result = target.importAll(dump);

  assert.deepStrictEqual(result, { ok: true, count: 2 });
  assert.deepStrictEqual(target.load("eoq"), { demand: 1200, cost: 50 });
  assert.deepStrictEqual(target.load("notes"), ["first", "second"]);
});

test("importAll rejects invalid inputs and leaves existing data untouched", () => {
  const s = createStorage(createFakeBackend());
  s.save("existing", "keep-me");

  const badCases = [
    "not json {{{",
    JSON.stringify({ app: "other-app", version: 1, items: { a: 1 } }),
    JSON.stringify({ app: "scm-toolkit", version: 2, items: { a: 1 } }),
    JSON.stringify({ app: "scm-toolkit", version: 1, items: ["not", "an", "object"] }),
    JSON.stringify({ app: "scm-toolkit", version: 1, items: null }),
    JSON.stringify({ app: "scm-toolkit", version: 1, items: "nope" }),
    JSON.stringify(null)
  ];

  for (const payload of badCases) {
    const res = s.importAll(payload);
    assert.strictEqual(res.ok, false);
    assert.ok(typeof res.error === "string" && res.error.length > 0);
    assert.strictEqual(s.load("existing"), "keep-me");
    assert.deepStrictEqual(s.keys(), ["existing"]);
  }
});

test("importAll merges imported keys and leaves unrelated existing app keys in place", () => {
  const s = createStorage(createFakeBackend());
  s.save("unrelated", "stay");
  s.save("shared", "old");

  const payload = JSON.stringify({
    app: "scm-toolkit",
    version: 1,
    exportedAt: "2026-01-01T00:00:00.000Z",
    items: {
      shared: "new",
      added: 123
    }
  });

  const result = s.importAll(payload);
  assert.deepStrictEqual(result, { ok: true, count: 2 });
  assert.strictEqual(s.load("unrelated"), "stay");
  assert.strictEqual(s.load("shared"), "new");
  assert.strictEqual(s.load("added"), 123);
  assert.deepStrictEqual(s.keys().sort(), ["added", "shared", "unrelated"]);
});

test("default storage instance works safely in Node without localStorage", () => {
  const res = storage.save("node-check", { ok: true });
  assert.deepStrictEqual(res, { ok: true });
  assert.deepStrictEqual(storage.load("node-check"), { ok: true });
  storage.remove("node-check");
});
