# Rules for AI coding agents (Claude, Antigravity and others)

Read these before every task. If a task conflicts with a rule, stop and ask.

## Context
- This is SCM-Toolkit, a supply chain toolkit: a launcher home page with a card per tool. Tools start from Inventory-Planner and Freight-Planner (reference repos: https://github.com/Noob397-038/Inventory-Planner and https://github.com/Noob397-038/Freight-Planner).
- The plan, task board and decisions are in the private repo SCM-Toolkit-Planning (read `docs/TASKS.md`, `docs/DECISIONS.md`, `docs/ARCHITECTURE.md`). The current task is given in the prompt you receive. Do not invent extra tasks.
- This repo is PUBLIC. Never commit secrets, keys, tokens, real client data or personal data. Use sample data only.

## Working rules
1. Work directly on `main` (Siam's decision on 31 Dec 2026: no branch workflow while Claude builds). Commit in small steps, one commit per finished subtask, and only when `npm test` passes. The old `dev` branch is retired.
2. Do one task at a time, finish it before the next. Large tasks with many subtasks are fine when Siam asks for them.
3. Calculations are pure functions in their own module with tests. A task is not finished until the tests pass. Test command: see the README or `package.json` once it exists. Never delete or weaken a test to make it pass.
4. When porting from Inventory-Planner or Freight-Planner, results must stay identical. Their tests must still pass.
5. Follow the design of the reference repos: palette paper `#F3EEE4`, ink `#141312`, terracotta `#B4451F`, teal `#2F5560`, ochre `#8C6A24`; fonts Anton, Cormorant Garamond, DM Sans (self-hosted); calm, professional look.
6. No new dependency, framework or build tool unless the task says so.
7. No user accounts, no server, no network calls to third-party services. Saving and loading go through the single storage module.
8. After each run, give a short summary: what changed, the list of changed files, the test results, and anything you were unsure about. Do not claim something works unless you ran it.
9. Say plainly that the tools are designed by Siam and built with AI assistance. Do not claim hand-written code.
10. Commit messages: short, say what and why.

## GitHub access rules (the agent may be signed in with Siam's full GitHub account)
11. Work only with the repos `Noob397-038/SCM-Toolkit` and `Noob397-038/SCM-Toolkit-Planning` (task board and decisions only). Never read, clone, change or mention any other repo of his.
12. Never change repo settings, visibility, branch rules, Pages settings or collaborators. If one needs changing, tell Siam what to click.
13. Push to `main` after each finished task, with the tests passing, then give the summary. Never push work that fails its tests. Never push secrets or real data.
14. Never delete a branch, tag or repo. Never force-push. Never rewrite history.
15. Ask Siam before creating issues, releases or pull requests, or anything that is not a normal push to `main`. Never print tokens or credentials.
