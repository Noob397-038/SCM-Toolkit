# SCM-Toolkit

A supply chain toolkit for students and small teams. One home page lists every tool; click a card to open it. It grows from two earlier tools:

- [Inventory-Planner](https://github.com/Noob397-038/Inventory-Planner): EOQ, safety stock, reorder point, price breaks, ABC analysis
- [Freight-Planner](https://github.com/Noob397-038/Freight-Planner): container fit, air vs LCL vs FCL, landed freight cost, Incoterms

**Status:** Phase 1, early development. Nothing here is final.

## About the data
Every example uses sample data. Freight rates and other prices are illustrative, not market prices. No real company or personal data belongs in this repo.

## How it is built
Designed by Siam and built with AI assistance. Calculations are pure functions with automated tests. The plan, decisions and task board live in a separate private planning repo.

## Branches
| Branch | Use |
|---|---|
| `main` | The working branch. Small commits, tests pass before every push. The GitHub Pages preview deploys from here. |
| `dev` | Retired (31 Dec 2026). Kept only until Siam deletes it. |

## Run the tests
Run `npm test` (needs Node). Open `index.html` through a local server, not by double-clicking, because it uses ES modules.

## Licence
Not set yet. Until a licence is added, all rights are reserved.
