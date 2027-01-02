import test from "node:test";
import assert from "node:assert";
import {
  AREAS,
  STATUSES,
  TOOLS,
  validateTools,
  getTool,
  groupByArea,
  filterTools
} from "../js/core/tools.js";

function makeValidTool(overrides = {}) {
  return {
    id: "sample-tool",
    name: "Sample Tool",
    area: "Inventory",
    summary: "Sample summary text.",
    status: "Soon",
    path: "tools/sample-tool/index.html",
    available: false,
    ...overrides
  };
}

test("AREAS and STATUSES match expected order and values", () => {
  assert.deepStrictEqual(AREAS, [
    "Inventory",
    "Logistics",
    "Procurement",
    "Planning",
    "KPIs",
    "Study"
  ]);
  assert.deepStrictEqual(STATUSES, ["New", "Beta", "Stable", "Soon"]);
});

test("real TOOLS registry passes validateTools", () => {
  const problems = validateTools(TOOLS);
  assert.deepStrictEqual(problems, []);
  assert.strictEqual(TOOLS.length, 6);
});

test("validateTools catches duplicate ids", () => {
  const list = [
    makeValidTool({ id: "dup-tool", path: "tools/dup-tool/index.html" }),
    makeValidTool({ id: "dup-tool", path: "tools/dup-tool/index.html" })
  ];
  const problems = validateTools(list);
  assert.ok(problems.some((p) => p.toLowerCase().includes("duplicate")));
});

test("validateTools catches bad id format", () => {
  const list = [makeValidTool({ id: "Bad_ID" })];
  const problems = validateTools(list);
  assert.ok(problems.some((p) => p.toLowerCase().includes("lowercase")));
});

test("validateTools catches bad area", () => {
  const list = [makeValidTool({ area: "Finance" })];
  const problems = validateTools(list);
  assert.ok(problems.some((p) => p.toLowerCase().includes("area")));
});

test("validateTools catches bad status", () => {
  const list = [makeValidTool({ status: "Archived" })];
  const problems = validateTools(list);
  assert.ok(problems.some((p) => p.toLowerCase().includes("status")));
});

test("validateTools catches missing field", () => {
  const tool = makeValidTool();
  delete tool.summary;
  const problems = validateTools([tool]);
  assert.ok(problems.some((p) => p.includes("summary")));
});

test("validateTools catches bad path", () => {
  const wrongPrefix = validateTools([makeValidTool({ path: "app/sample-tool/index.html" })]);
  assert.ok(wrongPrefix.some((p) => p.toLowerCase().includes("path")));

  const wrongSuffix = validateTools([makeValidTool({ path: "tools/sample-tool/home.html" })]);
  assert.ok(wrongSuffix.some((p) => p.toLowerCase().includes("path")));

  const emptySegment = validateTools([makeValidTool({ path: "tools//index.html" })]);
  assert.ok(emptySegment.some((p) => p.toLowerCase().includes("path")));
});

test("validateTools catches non-boolean available", () => {
  const problems = validateTools([makeValidTool({ available: "false" })]);
  assert.ok(problems.some((p) => p.includes("available")));
});

test("validateTools catches non-array input", () => {
  const problems = validateTools(null);
  assert.ok(problems.length > 0);
});

test("groupByArea returns tools in AREAS order and skips empty areas", () => {
  const list = [
    makeValidTool({ id: "study-a", area: "Study", path: "tools/study-a/index.html" }),
    makeValidTool({ id: "inv-a", area: "Inventory", path: "tools/inv-a/index.html" }),
    makeValidTool({ id: "log-a", area: "Logistics", path: "tools/log-a/index.html" }),
    makeValidTool({ id: "inv-b", area: "Inventory", path: "tools/inv-b/index.html" })
  ];
  const groups = groupByArea(list);
  assert.deepStrictEqual(
    groups.map((g) => g.area),
    ["Inventory", "Logistics", "Study"]
  );
  assert.deepStrictEqual(
    groups[0].tools.map((t) => t.id),
    ["inv-a", "inv-b"]
  );
  assert.strictEqual(groups[1].tools.length, 1);
  assert.strictEqual(groups[2].tools.length, 1);
});

test("filterTools matches name, summary, and area case-insensitively", () => {
  assert.strictEqual(filterTools(TOOLS, "").length, TOOLS.length);
  assert.strictEqual(filterTools(TOOLS, "   ").length, TOOLS.length);

  const byName = filterTools(TOOLS, "fReIgHt");
  assert.deepStrictEqual(byName.map((t) => t.id), ["freight-planner", "landed-cost"]);

  const bySummary = filterTools(TOOLS, "EOQ");
  assert.deepStrictEqual(bySummary.map((t) => t.id), ["inventory-planner", "eoq"]);

  const byArea = filterTools(TOOLS, "lOgIsTiCs");
  assert.deepStrictEqual(byArea.map((t) => t.id), ["freight-planner"]);

  const noMatch = filterTools(TOOLS, "blockchain");
  assert.deepStrictEqual(noMatch, []);
});

test("getTool returns matching tool or undefined", () => {
  const found = getTool("inventory-planner");
  assert.ok(found);
  assert.strictEqual(found.name, "Inventory Planner");

  assert.strictEqual(getTool("missing-tool"), undefined);
});

test("eoq tool is available and grouped under Inventory with Inventory Planner", () => {
  const eoq = getTool("eoq");
  assert.ok(eoq);
  assert.strictEqual(eoq.name, "EOQ Calculator");
  assert.strictEqual(eoq.area, "Inventory");
  assert.strictEqual(eoq.status, "New");
  assert.strictEqual(eoq.path, "tools/eoq/index.html");
  assert.strictEqual(eoq.available, true);

  const groups = groupByArea(TOOLS);
  const inventoryGroup = groups.find((g) => g.area === "Inventory");
  assert.ok(inventoryGroup);
  assert.deepStrictEqual(
    inventoryGroup.tools.map((t) => t.id),
    ["inventory-planner", "eoq"]
  );
});

test("both planners are available as Beta", () => {
  for (const id of ["inventory-planner", "freight-planner"]) {
    assert.strictEqual(getTool(id).available, true);
    assert.strictEqual(getTool(id).status, "Beta");
  }
});

test("the three procurement and planning tools are registered, available and New", () => {
  for (const [id, area] of [["landed-cost", "Procurement"], ["supplier-scorecard", "Procurement"], ["forecast", "Planning"]]) {
    const tool = getTool(id);
    assert.strictEqual(tool.area, area);
    assert.strictEqual(tool.available, true);
    assert.strictEqual(tool.status, "New");
    assert.strictEqual(tool.path, `tools/${id}/index.html`);
  }
});
