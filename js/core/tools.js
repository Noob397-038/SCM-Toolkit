/* Tool registry and pure query/validation helpers for SCM-Toolkit */

export const AREAS = [
  "Inventory",
  "Logistics",
  "Procurement",
  "Planning",
  "KPIs",
  "Study"
];

export const STATUSES = ["New", "Beta", "Stable", "Soon"];

const TEXT = {
  inventoryPlannerName: "Inventory Planner",
  inventoryPlannerSummary: "EOQ, safety stock, reorder point, ABC analysis and price breaks.",
  freightPlannerName: "Freight Planner",
  freightPlannerSummary: "Compare air, LCL and FCL cost, container fit, Incoterms and CO2.",
  eoqName: "EOQ Calculator",
  landedCostName: "Landed Cost Calculator",
  landedCostSummary: "Add freight, insurance, duty, tax and handling to find the true cost per unit of an import.",
  forecastName: "Demand Forecasting",
  forecastSummary: "Compare naive, moving average and exponential smoothing on your history, with error measures.",
  scorecardName: "Supplier Scorecard",
  scorecardSummary: "Rank suppliers by a weighted score across your own criteria.",
  eoqSummary: "Find the order size that minimises ordering plus holding cost, with the working shown.",
  notArray: "Tools registry must be an array.",
  entryNotObject: (index) => `Tool at index ${index} must be an object.`,
  missingField: (index, field) => `Tool at index ${index} is missing required field "${field}".`,
  badIdFormat: (id) => `Tool id "${id}" must be lowercase letters, numbers, and hyphens only.`,
  duplicateId: (id) => `Duplicate tool id "${id}".`,
  badArea: (id, area) => `Tool "${id}" has invalid area "${area}".`,
  badStatus: (id, status) => `Tool "${id}" has invalid status "${status}".`,
  badPath: (id, path) => `Tool "${id}" path "${path}" must start with "tools/" and end with "/index.html".`,
  badAvailable: (id) => `Tool "${id}" field "available" must be a boolean.`
};

export const TOOLS = [
  {
    id: "inventory-planner",
    name: TEXT.inventoryPlannerName,
    area: "Inventory",
    summary: TEXT.inventoryPlannerSummary,
    status: "Beta",
    path: "tools/inventory-planner/index.html",
    available: true
  },
  {
    id: "freight-planner",
    name: TEXT.freightPlannerName,
    area: "Logistics",
    summary: TEXT.freightPlannerSummary,
    status: "Beta",
    path: "tools/freight-planner/index.html",
    available: true
  },
  {
    id: "eoq",
    name: TEXT.eoqName,
    area: "Inventory",
    summary: TEXT.eoqSummary,
    status: "New",
    path: "tools/eoq/index.html",
    available: true
  },
  {
    id: "landed-cost",
    name: TEXT.landedCostName,
    area: "Procurement",
    summary: TEXT.landedCostSummary,
    status: "New",
    path: "tools/landed-cost/index.html",
    available: true
  },
  {
    id: "supplier-scorecard",
    name: TEXT.scorecardName,
    area: "Procurement",
    summary: TEXT.scorecardSummary,
    status: "New",
    path: "tools/supplier-scorecard/index.html",
    available: true
  },
  {
    id: "forecast",
    name: TEXT.forecastName,
    area: "Planning",
    summary: TEXT.forecastSummary,
    status: "New",
    path: "tools/forecast/index.html",
    available: true
  }
];

const ID_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const REQUIRED_STRING_FIELDS = ["id", "name", "area", "summary", "status", "path"];
const PATH_PREFIX = "tools/";
const PATH_SUFFIX = "/index.html";

/**
 * Validate a list of tool definitions.
 * Returns an array of problem descriptions; empty means valid.
 */
export function validateTools(tools) {
  const problems = [];

  if (!Array.isArray(tools)) {
    problems.push(TEXT.notArray);
    return problems;
  }

  const seenIds = new Set();

  tools.forEach((tool, index) => {
    if (tool === null || typeof tool !== "object" || Array.isArray(tool)) {
      problems.push(TEXT.entryNotObject(index));
      return;
    }

    for (const field of REQUIRED_STRING_FIELDS) {
      if (typeof tool[field] !== "string" || tool[field].trim() === "") {
        problems.push(TEXT.missingField(index, field));
      }
    }

    if (typeof tool.available !== "boolean") {
      if (tool.available === undefined) {
        problems.push(TEXT.missingField(index, "available"));
      } else {
        problems.push(TEXT.badAvailable(tool.id || `#${index}`));
      }
    }

    const idLabel = typeof tool.id === "string" && tool.id.trim() !== ""
      ? tool.id
      : `#${index}`;

    if (typeof tool.id === "string" && tool.id.trim() !== "") {
      if (!ID_PATTERN.test(tool.id)) {
        problems.push(TEXT.badIdFormat(tool.id));
      }
      if (seenIds.has(tool.id)) {
        problems.push(TEXT.duplicateId(tool.id));
      } else {
        seenIds.add(tool.id);
      }
    }

    if (typeof tool.area === "string" && tool.area.trim() !== "" && !AREAS.includes(tool.area)) {
      problems.push(TEXT.badArea(idLabel, tool.area));
    }

    if (typeof tool.status === "string" && tool.status.trim() !== "" && !STATUSES.includes(tool.status)) {
      problems.push(TEXT.badStatus(idLabel, tool.status));
    }

    if (typeof tool.path === "string" && tool.path.trim() !== "") {
      const hasValidAffixes = tool.path.startsWith(PATH_PREFIX) && tool.path.endsWith(PATH_SUFFIX);
      const hasSegment = tool.path.length > PATH_PREFIX.length + PATH_SUFFIX.length;
      if (!hasValidAffixes || !hasSegment) {
        problems.push(TEXT.badPath(idLabel, tool.path));
      }
    }
  });

  return problems;
}

/**
 * Find a tool by id in the default TOOLS registry.
 */
export function getTool(id) {
  if (typeof id !== "string") {
    return undefined;
  }
  return TOOLS.find((tool) => tool.id === id);
}

/**
 * Group tools by area in AREAS order, skipping empty areas.
 */
export function groupByArea(tools) {
  const buckets = new Map();
  for (const area of AREAS) {
    buckets.set(area, []);
  }

  for (const tool of tools) {
    const list = buckets.get(tool.area);
    if (list) {
      list.push(tool);
    }
  }

  const groups = [];
  for (const area of AREAS) {
    const items = buckets.get(area);
    if (items.length > 0) {
      groups.push({ area, tools: items });
    }
  }

  return groups;
}

/**
 * Filter tools by case-insensitive match on name, summary, or area.
 * Empty or whitespace-only query returns all tools.
 */
export function filterTools(tools, query) {
  const normalized = typeof query === "string" ? query.trim().toLowerCase() : "";
  if (normalized === "") {
    return tools.slice();
  }

  return tools.filter((tool) => {
    const haystack = `${tool.name} ${tool.summary} ${tool.area}`.toLowerCase();
    return haystack.includes(normalized);
  });
}
