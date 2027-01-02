import test from "node:test";
import assert from "node:assert";
import { parseNumber, hasAnyInput, normaliseRaw, makeKeymap, rawToHash, hashToRaw, splitList, csvRowsFor, rawToState } from "../js/core/tool-page.js";

test("parseNumber handles blanks, text, commas and numbers", () => {
  assert.strictEqual(parseNumber(""), null);
  assert.strictEqual(parseNumber("   "), null);
  assert.strictEqual(parseNumber("12.5"), 12.5);
  assert.strictEqual(parseNumber(" 1,200 "), 1200);
  assert.strictEqual(parseNumber("-3"), -3);
  assert.ok(Number.isNaN(parseNumber("abc")));
  assert.ok(Number.isNaN(parseNumber("Infinity")));
  assert.strictEqual(parseNumber(7), 7);
  assert.ok(Number.isNaN(parseNumber(NaN)));
  assert.strictEqual(parseNumber(undefined), null);
});

test("hasAnyInput looks for non-blank text", () => {
  assert.strictEqual(hasAnyInput({ a: "", b: "  " }), false);
  assert.strictEqual(hasAnyInput({ a: "", b: "1" }), true);
  assert.strictEqual(hasAnyInput(null), false);
});

test("normaliseRaw fills every name with a string", () => {
  assert.deepStrictEqual(normaliseRaw(["a", "b", "c"], { a: "1", b: 2 }), { a: "1", b: "2", c: "" });
  assert.deepStrictEqual(normaliseRaw(["a"], null), { a: "" });
});

test("hash round trip keeps text, newlines and symbols; blanks are skipped", () => {
  const names = ["series", "n", "note"];
  const keymap = makeKeymap(names);
  const raw = { series: "10\n12, 14", n: "3", note: "" };
  const hash = rawToHash(raw, keymap);
  assert.ok(!hash.includes("f2"));
  assert.deepStrictEqual(hashToRaw(`#${hash}`, keymap), { series: "10\n12, 14", n: "3", note: "" });
});

test("hashToRaw ignores unknown keys and survives bad input", () => {
  const keymap = makeKeymap(["a"]);
  assert.deepStrictEqual(hashToRaw("#zz=1&f0=%E0%A4%A", keymap), { a: "" });
  assert.deepStrictEqual(hashToRaw("", keymap), { a: "" });
});

test("splitList splits on newlines, commas, semicolons, tabs and spaces", () => {
  assert.deepStrictEqual(splitList("1, 2;3\n4\t5  6"), ["1", "2", "3", "4", "5", "6"]);
  assert.deepStrictEqual(splitList(""), []);
  assert.deepStrictEqual(splitList(null), []);
});

test("csvRowsFor lays out title, inputs, results and working", () => {
  const rows = csvRowsFor({ title: "T", inputs: [["a", 1]], results: [["b", 2]], steps: [{ label: "L", formula: "F", value: 3, unit: "u" }] });
  assert.deepStrictEqual(rows[0], ["T"]);
  assert.deepStrictEqual(rows[2], ["Inputs"]);
  assert.deepStrictEqual(rows[3], ["a", 1]);
  assert.ok(rows.some((r) => r[0] === "L" && r[1] === "F" && r[2] === 3 && r[3] === "u"));
  assert.ok(rows.some((r) => r[0] === "Results"));
});

test("rawToState gives an object (what writeHash needs), not an encoded string", () => {
  const keymap = makeKeymap(["a", "b"]);
  assert.deepStrictEqual(rawToState({ a: "1", b: " " }, keymap), { f0: "1" });
  assert.strictEqual(typeof rawToState({ a: "1" }, keymap), "object");
});
