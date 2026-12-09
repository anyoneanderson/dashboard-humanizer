# AGENTS.md

Guidance for AI coding agents (Claude Code, Codex CLI and others) that edit this repository.

## What This Repository Is

`dashboard-humanizer` is one agent skill, also packaged as a Claude Code plugin. An agent that follows it builds a single-file HTML mock of a Japanese admin screen. The mock starts from 1 of 12 archetypes, adds blocks from a catalog of 21 and uses 1 of 11 measured token sets. Before the agent shows the mock, a static checker must report FAIL 0.

## Layout

| Path | Contents |
| --- | --- |
| `skills/dashboard-humanizer/SKILL.md` | The skill itself, the entry point the agent reads |
| `skills/dashboard-humanizer/references/*.md` / `*.ja.md` | Rules, parts index and token catalog in English and Japanese |
| `skills/dashboard-humanizer/references/tokens/*.css` | 11 token sets; each defines the same 55 custom properties |
| `skills/dashboard-humanizer/references/archetypes/*.html` | Tier 1: 12 screen archetypes (`01`–`12`) |
| `skills/dashboard-humanizer/references/blocks/*.html` | Tier 2: 21 blocks (`B01`–`B21`) in 3 catalog files |
| `skills/dashboard-humanizer/references/scripts/dashboard-humanizer-check.mjs` | Static anti-slop checker (Node.js standard library only) |
| `skills/dashboard-humanizer/references/scripts/tests/run_tests.sh` | Contract tests for tokens, archetypes, blocks and checker rules |
| `scripts/check-skill-line-budget.sh`, `scripts/check_skill_quality.sh` | Repository-level checks for `SKILL.md` |
| `scripts/build-pages.mjs` | Builds the static GitHub Pages catalog into `_site/` (git-ignored) |
| `scripts/build-readme-images.mjs` | Renders `docs/images/*.png` with headless Chrome |
| `.claude-plugin/` | Claude Code plugin and marketplace manifests |

## Rules for Changes

- Bilingual parity: every `references/<name>.md` has a `references/<name>.ja.md` with the same content and the same number of Markdown headings. When you add or rename a heading in one file, change the other in the same commit. The tests compare the heading counts.
- `SKILL.md` stays under 500 lines, keeps English headings with a `## Language Rules` section, and keeps the title `# dashboard-humanizer — <short description>`.
- No hardcoded hex colors in archetypes or blocks outside the `/* TOKENS:BEGIN … */` to `/* TOKENS:END */` region. Style everything else with `--ui-*` and `--brand-*` custom properties, so that a token swap restyles the whole page. Official provider logos (`<svg data-brand-logo>`) are the only exception.
- Every archetype and block file must pass the checker with FAIL 0 / WARN 0 under all 11 token sets. The tests run that matrix.
- When you add a checker rule: give it a kebab-case ID, add a negative fixture to `run_tests.sh`, add a row to the fix table in `SKILL.md` Step 4, and document it in `dashboard-rules.md` and `dashboard-rules.ja.md`.
- Do not write tool or server names of specific design or component catalog services into `SKILL.md` or `references/*.md`. Describe the capability instead ("if a UI component registry tool is connected").
- Sample data uses fictional Japanese companies and people (for example 株式会社みなと製作所, 株式会社青葉ロジスティクス). Never use real client, project or repository names, and avoid cliché dummies such as 山田太郎 or サンプル株式会社.
- Keep the checker and build scripts on the Node.js standard library. Do not add npm dependencies.

## Commands

```bash
# Contract tests (about 250 checks, one Node.js process)
bash skills/dashboard-humanizer/references/scripts/tests/run_tests.sh

# SKILL.md budget and quality
bash scripts/check-skill-line-budget.sh
bash scripts/check_skill_quality.sh skills/dashboard-humanizer/SKILL.md

# Check one mock (add --allow <rule-id> only for patterns the user explicitly asked for)
node skills/dashboard-humanizer/references/scripts/dashboard-humanizer-check.mjs path/to/mock.html

# Static catalog for GitHub Pages; open _site/index.html through any static server
node scripts/build-pages.mjs

# README images (needs Google Chrome and network access for fonts and icons)
node scripts/build-readme-images.mjs
```

CI (`.github/workflows/ci.yml`) runs the tests, both `SKILL.md` checks and the Pages build on Node.js 22. `.github/workflows/pages.yml` deploys `_site/` to GitHub Pages on every push to `main`.
