<p align="center">
  <img src="docs/assets/nereus-social-oldman.png" alt="Nereus — hold fast for the truth" width="900">
</p>

<p align="center"><strong>An opinionated development harness for Claude Code.</strong></p>

<p align="center">
  <a href="https://github.com/snwlee/Nereus/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/snwlee/Nereus/actions/workflows/ci.yml/badge.svg"></a>
  <img alt="Version" src="https://img.shields.io/github/v/tag/snwlee/Nereus?label=version&color=1f4e79">
  <a href="LICENSE"><img alt="MIT" src="https://img.shields.io/badge/license-MIT-blue.svg"></a>
  <img alt="Platforms" src="https://img.shields.io/badge/macOS%20%7C%20Windows-lightgrey">
</p>

<p align="center"><b>English</b> · <a href="README.ko.md">한국어</a></p>

---

Interview first. Spec before code. TDD enforced by hooks. Three reviewers in parallel. Hand off before the context window fills.

## Install

```
/plugin marketplace add snwlee/Nereus
/plugin install nereus@nereus
/nereus:setup
```

Requires Node 22+ and Git. `setup` detects the external tools, installs what you approve, and writes the config file.

### Plugins

The core harness is the workflow. Domain packs add skills and one expert agent each, and are installed only if you need them — they never patch the core, they attach through a data-only `nereus-extension.json`.

| Plugin | Version | What it adds |
|---|---|---|
| `nereus` | 0.27.1 | The workflow itself: 26 skills, 10 expert agents, Node hooks, auto-compaction at 50%, setup and doctor |
| `nereus-game` | 0.3.0 | Game development: Roblox, Unity (mobile), Switch, Flutter/Flame adapters plus level, balance, narrative, sound, liveops and compliance skills |
| `nereus-ads` | 0.1.0 | AdMob operations: the policy gate that keeps an account alive, placement design, and revenue levers |
| `nereus-l10n` | 0.1.0 | Localization: source strings, store listings and ASO, plus typeface coverage — the constraint that silently breaks a whole locale |
| `nereus-3d` | 0.1.0 | three.js: incomplete `dispose`, unwired dispose helpers, missing `renderer.info` instrumentation, draw-call budgets and GPU leaks |

```
/plugin install nereus-game@nereus     # or nereus-ads, nereus-l10n, nereus-3d
/nereus:doctor                         # after installing anything, check for shadowed MCP servers and routes
```

Each pack routes narrowly on its own vocabulary. `/nereus:doctor` reports collisions; it never uninstalls anything.

## Flow

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/nereus-flow-dark.png">
    <img src="docs/assets/nereus-flow-light.png" alt="Nereus workflow: intake → spec → build → e2e → review → finish, with auto-compaction at 50%" width="900">
  </picture>
</p>

Each stage calls the next only when its own gate passes. Day to day you only type `/nereus:intake`.

Context is managed by Claude Code's own auto-compaction, set to 50% of the context window (`CLAUDE_AUTOCOMPACT_PCT_OVERRIDE=50`, applied by `/nereus:setup`). Right before compaction the PreCompact hook tells the summary to keep five sections — original request, final goal, completed work, remaining work, MUST NOT — so failed approaches survive the summary. There is no handoff file or `/clear` cycle for interactive sessions; only `/nereus:loop` iterations pass state through handoff files.

<sub>Built with <a href="https://github.com/tt-a1i/archify">archify</a> (MIT) from a checked-in JSON IR, not hand-drawn: <a href="docs/diagrams/nereus-flow.workflow.json"><code>docs/diagrams/nereus-flow.workflow.json</code></a>. Regenerate with <code>archify deliver workflow docs/diagrams/nereus-flow.workflow.json out.html --quality showcase</code>.</sub>

## Commands

| Command | Purpose |
|---|---|
| `/nereus:setup` | Detect and install tools, write config, report MCP resident cost |
| `/nereus:intake [--quick]` | Interview until requirements are unambiguous |
| `/nereus:spec` | Generate spec and tasks (greenfield or brownfield, auto-detected) |
| `/nereus:build` | Implement tasks with TDD |
| `/nereus:e2e` | End-to-end checks for `[flow]` tasks |
| `/nereus:debug` | Four-phase root-cause investigation before any fix |
| `/nereus:design` | Three stages for any design/UI/UX work — generate direction candidates (ui-ux-pro-max), critique the direction, critique the render; hard gate at finish |
| `/nereus:goldfish` | Design-doc review by fresh-context subagents (Elephant-Goldfish Model): five stages, converges on two clean rounds; runs at the end of spec for medium/large work |
| `/nereus:review` | Parallel review, severity gate |
| `/nereus:drift` | Report where checked-in specs and READMEs no longer match the code |
| `/nereus:finish` | Completion gate (test evidence + integrity scan + design feedback), then commit, archive |
| `/nereus:loop "goal" --max N` | Autonomous loop with a fresh session per iteration |
| `/nereus:continue on\|off` | Continue remaining tasks inside the current session (off by default; auto-compaction handles context) |
| `/nereus:learn` | Review and approve what the hooks observed; approved rules are injected next session |
| `/nereus:hud` | One-line status: task progress, verification state, context % |
| `/nereus:doctor` | Report conflicts with other harness plugins — shadowed MCP servers, duplicate agent or skill names, shared hook points. Reports only, never uninstalls |
| `/nereus:pdf`, `/nereus:image`, `/nereus:research`, `/nereus:seo`, `/nereus:phone`, `/nereus:sfx` | Standalone skills |

### Multiple sessions in one checkout

Nereus registers the task file before creating or resuming a work item. HUD and auto-continue use that session's registration. Intake and review notes live under the session directory printed at startup. A second session can register a different change, while the edit hook rejects changes to another session's registered work when the harness supports blocking. Nereus serializes each OpenSpec archive through its spec commit within the checkout.

Work registrations survive closing a session. Resume that session or, once you've confirmed the previous owner has stopped, run `session-work.mjs release SESSION_ID` with the owner ID shown in the conflict. The same script's `claim SESSION_ID TASKS_FILE` registers the new session. If a crash leaves a stale `.nereus/session-work/registry.lock`, confirm that no registration operation is running before removing it. For an interrupted archive, first confirm OpenSpec has exited and inspect the change and canonical specs. If the archive succeeded, commit its results before releasing the registration. A stale `.nereus/session-work/archive.json` marked as running can be removed after this inspection so the owner can retry or release.

Shell commands, external editors, and direct OpenSpec commands can edit the shared checkout independently of the hooks. Use separate Git worktrees when sharing source files or running parallel loops with automatic commits.

## Skill routing

Compressed descriptions alone don't make the model reach for a skill, so it is planted at two points.
- **SessionStart**: a compact skill map (trigger → skill) once per fresh context.
- **UserPromptSubmit**: a regex router (`hooks/scripts/lib/router.mjs`) names the matching skill in one line, once per skill per session. No LLM call.

Process skills (`debug`, `intake`) come before implementation skills.

## Agents

Core: `architect` `backend` `frontend` `app` `researcher` `seo` `reviewer` `security` `qa` `writer`

Domain packs add one expert each: `gameplay-engineer` `level-designer` `economy-designer` `narrative-writer` `art-director` `game-ux` (game) · `ads-engineer` · `l10n-engineer` · `graphics-engineer` (3D).

Each agent is a persona, an allow-list of tools, and an output contract. Agents never call each other; the workflow skills orchestrate. Domain agents do not redefine the TDD procedure — they reuse `nereus:build`.

## Hooks

| Event | What it does |
|---|---|
| UserPromptSubmit | `learn-watch`: records the correction and nudges once per session |
| PreToolUse | `pre-tool-guard`: blocks commands/edits matching rules (`--no-verify`, force push, secret files). On `git commit`, blocks staged secrets and `.env`; debug logs are warnings only |
| SessionStart | Injects high-confidence learnings and the skill map, reports missing tools. Inside `/nereus:loop` iterations it also injects the latest handoff |
| PostToolUse | `tdd-guard`: warns when source is edited before its test. `observe`: appends raw observations, no judgment |
| PostToolUseFailure | `observe`: records failed shell commands (the fail-then-fix learning signal) |
| PreCompact | Tells the compaction summary to keep five sections (request, goal, done, remaining, MUST NOT) |
| Stop | Continues the next task when `/nereus:continue` is armed; otherwise flags uncommitted changes or missing/stale test evidence |

All hooks are Node scripts. No bash, zero runtime dependencies, identical on macOS and Windows.

## Config

`~/.config/nereus/config.json` (Windows: `%APPDATA%\nereus\config.json`). A project-level `.nereus/config.json` overrides it.

```json
{
  "secondOpinion": "egm",
  "tdd": { "exclude": ["**/migrations/**", "**/*.config.*", "**/generated/**"] },
  "design": { "enforce": "block", "widths": [320, 768, 1440] },
  "commitQuality": { "block": ["secret", "env_file"], "warn": ["debug_log"] },
  "pdf": { "engine": "typst", "font": "Noto Sans KR" },
  "image": { "backend": "auto" }
}
```

`secondOpinion` selects the code reviewers. `"egm"` (default) runs OCR and independent EGM reviewers, `"codex"` adds Codex Review, and `"none"` runs OCR alone. An explicit array such as `["ocr", "egm"]` also works.

In Codex, `nereus:review` and `nereus:goldfish` run independent EGM reviews in fresh Claude CLI sessions. Install and sign in to Claude Code to use this path.

`design.enforce` defaults to `"block"`: touching a design surface without a Gemini critique round stops `finish`. Set it to `"warn"` if you want the warning without the gate.

### Task grades (subagent model per task)

`nereus:spec` rates each task `상` (high) / `중` (mid) / `하` (low) with a one-line reason (`- Grade: 하 — copy tweak`). `nereus:build` and `nereus:loop` start the task's subagent on the matching model and effort. Tasks without a grade (and every existing spec) behave exactly as before: the agent's frontmatter model.

| Grade | Criteria | Claude | Codex |
|---|---|---|---|
| 상 | design, security, bugs with unknown cause, large refactors | opus / high | gpt-6.2-astra / high |
| 중 | ordinary implementation, review, research | sonnet / medium | gpt-6.2-sol / medium |
| 하 | copy, config, simple edits, lookups | haiku / low | gpt-6-luna / low |

The agent's frontmatter model is a **ceiling**: a grade never raises a subagent above it unless `grades.allowRaise` is `true`, and opus-pinned agents (`security`, `architect`, `gameplay-engineer`) are never lowered. If the runtime cannot set a subagent model, one warning line is printed and the default model is used. Override the mapping per runtime:

```json
{ "grades": { "enabled": true, "allowRaise": false,
  "models": { "claude": { "하": { "model": "sonnet", "effort": "low" } } } } }
```

The ceiling and pinned rules apply to **build** (subagents with a frontmatter model). **Loop** sessions are plain `claude -p` runs with no agent ceiling, so `allowRaise` has no effect there: a `상` task always runs on the mapped model (opus by default). A malformed `grades` value is ignored with one warning line and the default mapping is used.

Resolve one task by hand: `node plugins/nereus/skills/spec/scripts/grade-models.mjs --grade 하 --agent nereus/backend`.


## Development

```bash
npm ci && npm test
claude plugin validate .
```

Design doc: [`docs/specs/2026-09-05-nereus-harness-design.md`](docs/specs/2026-09-05-nereus-harness-design.md)

## License

[MIT](LICENSE)
