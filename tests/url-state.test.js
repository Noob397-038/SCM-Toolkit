import test from "node:test";
import assert from "node:assert";
import { encodeState, decodeState, readHash, writeHash } from "../js/core/url-state.js";

const SAMPLE_SCHEMA = {
  a: "number",
  b: "string",
  flag: "boolean",
  off: "boolean"
};

test("encodeState sorts keys, skips empty/null/undefined/non-finite values, and encodes spaces", () => {
  const encoded = encodeState({
    b: "hello world & more=1",
    a: 12.5,
    skipNull: null,
    skipUndef: undefined,
    skipEmpty: "",
    skipNaN: NaN,
    skipInf: Infinity,
    flag: true
  });
  assert.strictEqual(encoded, "a=12.5&b=hello%20world%20%26%20more%3D1&flag=true");
});

test("encodeState and decodeState round trip numbers, strings with symbols, and booleans", () => {
  const input = {
    a: 12000,
    b: "EOQ sample: A & B + 100%",
    flag: true,
    off: false
  };
  const encoded = encodeState(input);
  assert.deepStrictEqual(decodeState(`#${encoded}`, SAMPLE_SCHEMA), input);
  assert.deepStrictEqual(decodeState(encoded, SAMPLE_SCHEMA), input);
});

test("decodeState drops unknown keys, bad numbers, and invalid booleans", () => {
  const decoded = decodeState("#a=abc&b=ok&extra=999&flag=maybe&off=false", SAMPLE_SCHEMA);
  assert.deepStrictEqual(decoded, { b: "ok", off: false });

  const nonFinite = decodeState("#a=Infinity", SAMPLE_SCHEMA);
  assert.deepStrictEqual(nonFinite, {});
});

test("decodeState handles malformed percent-encoding without throwing", () => {
  const decoded = decodeState("#a=10&b=%E0%A4%A&flag=true", SAMPLE_SCHEMA);
  assert.deepStrictEqual(decoded, { a: 10, flag: true });
});

test("decodeState returns empty object for empty or missing input", () => {
  assert.deepStrictEqual(decodeState("", SAMPLE_SCHEMA), {});
  assert.deepStrictEqual(decodeState("#", SAMPLE_SCHEMA), {});
  assert.deepStrictEqual(decodeState(null, SAMPLE_SCHEMA), {});
});

test("readHash and writeHash are safe no-ops in Node", () => {
  assert.strictEqual(readHash(), "");
  assert.doesNotThrow(() => writeHash({ a: 1 }));
});
