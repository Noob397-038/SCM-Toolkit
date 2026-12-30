/* Launcher model builder and DOM renderer for SCM-Toolkit */

import { TOOLS, filterTools, groupByArea } from "./core/tools.js";

export const TEXT = {
  openTool: "Open tool",
  comingSoon: "Coming soon",
  emptyMessage: "No tools match your search"
};

/**
 * Pure function that builds the render model for the launcher page.
 * Safe to call and test in Node without a DOM.
 */
export function buildLauncherModel(tools, query = "") {
  const normalizedQuery = typeof query === "string" ? query.trim() : "";
  const matched = filterTools(tools, normalizedQuery);
  const grouped = groupByArea(matched);

  const groups = grouped.map((group) => ({
    area: group.area,
    cards: group.tools.map((tool) => {
      const linkable = tool.available === true;
      return {
        id: tool.id,
        name: tool.name,
        summary: tool.summary,
        status: tool.status,
        badgeClass: `badge badge--${String(tool.status).toLowerCase()}`,
        linkable,
        href: linkable ? tool.path : null,
        footerLabel: linkable ? TEXT.openTool : TEXT.comingSoon
      };
    })
  }));

  return {
    query: normalizedQuery,
    totalCount: matched.length,
    isEmpty: matched.length === 0,
    emptyMessage: matched.length === 0 ? TEXT.emptyMessage : "",
    groups
  };
}

function createCardElement(card) {
  const el = document.createElement(card.linkable ? "a" : "article");
  el.className = card.linkable ? "tool-card" : "tool-card tool-card--unavailable";
  if (card.linkable && card.href) {
    el.href = card.href;
  } else {
    el.setAttribute("aria-disabled", "true");
  }

  const body = document.createElement("div");
  body.className = "tool-card__body";

  const header = document.createElement("div");
  header.className = "tool-card__header";

  const title = document.createElement("h3");
  title.className = "tool-card__title";
  title.textContent = card.name;

  const badge = document.createElement("span");
  badge.className = card.badgeClass;
  badge.textContent = card.status;

  header.append(title, badge);

  const summary = document.createElement("p");
  summary.className = "tool-card__summary";
  summary.textContent = card.summary;

  body.append(header, summary);

  const footer = document.createElement("div");
  footer.className = "tool-card__footer";

  const footerText = document.createElement("span");
  footerText.className = card.linkable ? "tool-card__action" : "tool-card__soon";
  footerText.textContent = card.footerLabel;

  footer.append(footerText);
  el.append(body, footer);
  return el;
}

function renderCatalog(container, model) {
  container.replaceChildren();

  if (model.isEmpty) {
    const empty = document.createElement("p");
    empty.className = "empty-state";
    empty.textContent = model.emptyMessage;
    container.append(empty);
    return;
  }

  for (const group of model.groups) {
    const section = document.createElement("section");
    section.className = "area-section";
    section.setAttribute("aria-labelledby", `area-${group.area.toLowerCase()}`);

    const heading = document.createElement("h2");
    heading.className = "area-section__heading";
    heading.id = `area-${group.area.toLowerCase()}`;
    heading.textContent = group.area;

    const grid = document.createElement("div");
    grid.className = "tool-grid";

    for (const card of group.cards) {
      grid.append(createCardElement(card));
    }

    section.append(heading, grid);
    container.append(section);
  }
}

export function initLauncher() {
  if (typeof document === "undefined") {
    return;
  }
  const catalogEl = document.getElementById("catalog");
  const searchEl = document.getElementById("tool-search");
  if (!catalogEl) {
    return;
  }

  const update = () => {
    const query = searchEl ? searchEl.value : "";
    const model = buildLauncherModel(TOOLS, query);
    renderCatalog(catalogEl, model);
  };

  if (searchEl) {
    searchEl.addEventListener("input", update);
  }
  update();
}

if (typeof document !== "undefined") {
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initLauncher);
  } else {
    initLauncher();
  }
}
