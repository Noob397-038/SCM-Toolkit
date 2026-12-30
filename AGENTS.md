# Rules for AI coding agents (Antigravity and others)

Read these before every task. If a task conflicts with a rule, stop and ask.

## Context
- This is SCM-Toolkit, a supply chain toolkit: a launcher home page with a card per tool. Tools start from Inventory-Planner and Freight-Planner (reference repos: https://github.com/Noob397-038/Inventory-Planner and https://github.com/Noob397-038/Freight-Planner).
- The plan, task board and decisions are in the private repo SCM-Toolkit-Planning. The current task is given in the prompt you receive. Do not invent extra tasks.
- This repo is PUBLIC. Never commit secrets, keys, tokens, real client data or personal data. Use sample data only.

## Working rules
1. Work on the `dev` branch, or a `task-N-short-name` branch made from `dev`. Never commit to `main`.
2. Keep each run small: do one task. Do not build the whole app at once.
3. Calculations are pure functions in their own module with tests. A task is not finished until the tests pass. Test command: see the README or `package.json` once it exists. Never delete or weaken a test to make it pass.
4. When porting from Inventory-Planner or Freight-Planner, results must stay identical. Their tests must still pass.
5. Follow the design of the reference repos: palette paper `#F3EEE4`, ink `#141312`, terracotta `#B4451F`, teal `#2F5560`, ochre `#8C6A24`; fonts Anton, Cormorant Garamond, DM Sans (self-hosted); calm, professional look.
6. No new dependency, framework or build tool unless the task says so.
7. No user accounts, no server, no network calls to third-party services. Saving and loading go through the single storage module.
8. After each run, give a short summary: what changed, the list of changed files, the test results, and anything you were unsure about. Do not claim something works unless you ran it.
9. Say plainly that the tools are designed by Siam and built with AI assistance. Do not claim hand-written code.
10. Commit messages: short, say what and why.

## GitHub access rules (the agent is signed in with Siam's full GitHub account)
11. Work only with the repo `Noob397-038/SCM-Toolkit`. Never read, clone, change or mention any other repo of his.
12. Never change repo settings, visibility, branch rules, Pages settings or collaborators.
13. Never push to `main` and never merge. Push to `dev` or a task branch and open a pull request. Siam merges.
14. Never delete a branch, tag or repo. Never force-push.
15. Ask Siam before any command that writes to GitHub (push, pull request, issue, release). Never print tokens or credentials.
