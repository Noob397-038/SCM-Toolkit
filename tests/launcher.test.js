import test from "node:test";
import assert from "node:assert";
import { TOOLS } from "../js/core/tools.js";
import { buildLauncherModel, TEXT } from "../js/launcher.js";

test("empty query returns all tools grouped by area", () => {
  const model = buildLauncherModel(TOOLS, "");
  assert.strictEqual(model.isEmpty, false);
  assert.strictEqual(model.totalCount, TOOLS.length);
  assert.strictEqual(model.emptyMessage, "");
  assert.deepStrictEqual(
    model.groups.map((g) => g.area),
    ["Inventory", "Logistics", "Procurement", "Planning"]
  );
  assert.strictEqual(model.groups[0].cards[0].id, "inventory-planner");
  assert.strictEqual(model.groups[1].cards[0].id, "freight-planner");
  assert.deepStrictEqual(model.groups[2].cards.map((c) => c.id), ["landed-cost", "supplier-scorecard"]);
  assert.strictEqual(model.groups[3].cards[0].id, "forecast");
});

test("filtered query returns only matching tools and areas", () => {
  const model = buildLauncherModel(TOOLS, "container");
  assert.strictEqual(model.isEmpty, false);
  assert.strictEqual(model.totalCount, 1);
  assert.deepStrictEqual(
    model.groups.map((g) => g.area),
    ["Logistics"]
  );
  assert.strictEqual(model.groups[0].cards[0].name, "Freight Planner");
  assert.strictEqual(model.groups[0].cards[0].badgeClass, "badge badge--beta");
});

test("no match returns an empty model with message", () => {
  const model = buildLauncherModel(TOOLS, "no-such-tool-xyz");
  assert.strictEqual(model.isEmpty, true);
  assert.strictEqual(model.totalCount, 0);
  assert.deepStrictEqual(model.groups, []);
  assert.strictEqual(model.emptyMessage, TEXT.emptyMessage);
});

test("unavailable tools are marked not linkable and available tools are linkable", () => {
  const sample = [
    {
      id: "alpha-tool",
      name: "Alpha Tool",
      area: "Inventory",
      summary: "Unavailable sample.",
      status: "Soon",
      path: "tools/alpha-tool/index.html",
      available: false
    },
    {
      id: "beta-tool",
      name: "Beta Tool",
      area: "Inventory",
      summary: "Available sample.",
      status: "Beta",
      path: "tools/beta-tool/index.html",
      available: true
    }
  ];

  const model = buildLauncherModel(sample, "");
  const cards = model.groups[0].cards;

  assert.strictEqual(cards[0].linkable, false);
  assert.strictEqual(cards[0].href, null);
  assert.strictEqual(cards[0].footerLabel, "Coming soon");

  assert.strictEqual(cards[1].linkable, true);
  assert.strictEqual(cards[1].href, "tools/beta-tool/index.html");
  assert.strictEqual(cards[1].footerLabel, "Open tool");
});

test("both planners are linkable Beta cards", () => {
  const cards = buildLauncherModel(TOOLS, "planner").groups.flatMap((g) => g.cards);
  for (const id of ["inventory-planner", "freight-planner"]) {
    const card = cards.find((c) => c.id === id);
    assert.strictEqual(card.linkable, true);
    assert.strictEqual(card.href, `tools/${id}/index.html`);
    assert.strictEqual(card.badgeClass, "badge badge--beta");
  }
});
