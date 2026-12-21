# User Manual & Operating Guide: HexaCore Agent for the HexaGen Suite

---

## 1. End-to-End Developer Workflow

HexaCore Agent is a local MCP server (plus CLI) that your AI client uses as its governed "hands" on any project directory — existing or new. It does not need your project to be running.

1. **One-time setup** — nothing to build: `npx -y hexacore-agent` runs the published package (or build from source, see §2).
2. **Register it in your AI client** — Claude Code, Cursor, VS Code, Antigravity (see §5).
3. **Open any HexaGen project** — HexaCore detects every stack in the workspace (monorepos included, two levels deep) from its manifest files, and takes the workspace root from the client's MCP roots.
4. **Work in a governed loop**:
   - `resume_session` → where the last session stopped.
   - Design: `search_knowledge_base`, `define_contract`, `record_decision`.
   - Build: `execute_scaffolding` (preview with `dryRun`) or `orchestrate_task` for several slices.
   - Verify: `run_quality_assurance` (test, typecheck, lint, build) and `check_architecture`.
   - Learn: when a check goes green, `record_lesson` with the `episodeId` it reports.
   - Close: `record_handoff`.

Every file HexaCore writes is checkpointed; `rollback_changes` undoes it exactly.

---

## 2. One-Time Core Setup Guide

### Prerequisites
- **Node.js** 20 or higher.
- The toolchains of the stacks you work with (HexaCore drives them; it doesn't bundle them).

### Installation
The MCP clients below start it with `npx -y hexacore-agent`; nothing else to install. For the CLI: `npm install -g hexacore-agent` (then `hexacore <command>`).

From source:
```bash
git clone https://github.com/rbaezc/hexacore_agent.git
cd hexacore_agent
npm install
npm run build
npm test
```

---

## 3. System Overview

- **Governance brain** — bilingual (English/Spanish) BM25 search over the bundled rules (`docs/rules/`), the project's own rules (`.hexagen/rules/*.md`, plus the folders listed in `hexacore.json` `knowledge`, e.g. `{ "knowledge": ["docs/skills"] }`, read in place with their subfolders) and its ADRs (`docs/adr/`). A listed folder that is missing or outside the workspace is reported in the search result's `configErrors`.
- **Scaffolding** — generates slices adapted to the host project: .NET root namespace and test project, Elixir app name, Dart package, JS test runner and module resolution.
- **Quality assurance** — runs each stack's native tools with machine-readable reporters (JSON, JUnit, TRX, go test -json…) and returns structured failures with file and line.
- **Architecture audit** — cross-slice coupling, layer dependency direction and the 250-line limit, for all 11 stacks.
- **Orchestration** — persisted plans that survive crashes and can be resumed.
- **Change control** — checkpoints for every write; all-or-nothing rollback that refuses to clobber later edits.
- **Memory** — plans, ADR index, QA history and handoff notes in `.hexagen/state.json`.
- **User model** — preferences the user states (`remember_preference`) plus habits observed from how they use HexaCore, at the top of every briefing.
- **Learning loop** — resolved failures become episodes, the model distills them into lessons (`.hexagen/skills/`), lessons are suggested when a similar check fails and credited when the fix that turns the check green matches them; proven ones are exported as Claude Code skills and can be shared with your other projects through the lesson library (`~/.hexacore/`).

---

## 4. HexaGen Suite Support (11 Stacks)

Each stack scaffolds a full slice by default: domain (entity + repository port), application (use cases), infrastructure (in-memory adapter), presentation, a composition root, and tests. Pass `layer` to generate a single layer.

| HexaGen Variant | Stack | Detection File | Test Runner (as invoked) | Generated Slice Root |
| :--- | :--- | :--- | :--- | :--- |
| **hexagen** | Elixir / Phoenix | `mix.exs` | `mix test` | `lib/<app>/<slice>/` + `lib/<app>_web/controllers/` |
| **nodehexagen** | Node.js / TypeScript | `package.json` | `vitest --reporter=json` / `jest --json` | `src/features/<slice>/` |
| **laravelhexagen** | PHP / Laravel | `composer.json` | `php artisan test --log-junit` | `app/Features/<Slice>/` |
| **nethexagen / hexagensharp** | .NET / C# | `*.csproj` / `*.sln` | `dotnet test --logger trx` | `<Project>/Features/<Slice>/` |
| **rusthexagen** | Rust / Axum | `Cargo.toml` | `cargo test` | `src/slices/<slice>/` |
| **pyhexagen** | Python / FastAPI | `pyproject.toml` / `requirements.txt` | `pytest --junitxml` | `app/slices/<slice>/` |
| **reacthexagen** | React | `package.json` (react) | `vitest` / `jest` | `src/features/<slice>/` |
| **gohexagen** | Go | `go.mod` | `go test -json ./...` | `internal/slices/<slice>/` |
| **flutterhexagen** | Flutter / Dart | `pubspec.yaml` | `flutter test --reporter json` | `lib/features/<slice>/` |
| **rubyhexagen** | Ruby / Rails | `Gemfile` | `bundle exec rspec --format json` | `app/features/<slice>/` |
| **reactnativehexagen** | React Native | `package.json` (react-native/expo) | `vitest` / `jest` | `src/features/<slice>/` |

Detailed per-stack rules: `docs/rules/stacks/<stack>.md`.

---

## 5. MCP Integration

HexaCore speaks MCP over stdio.

### Claude Code
```bash
claude mcp add hexacore-agent -- npx -y hexacore-agent
```

### Generic `mcp.json`
```json
{
  "mcpServers": {
    "hexacore-agent": {
      "command": "npx",
      "args": ["-y", "hexacore-agent"]
    }
  }
}
```

From source, use `node <path-to-hexacore_agent>/dist/cli/mcp_launcher.js` as the command.

- **Workspace**: taken from the client's MCP roots; otherwise the server's working directory. `HEXACORE_WORKSPACE=/path` overrides both.
- **Auto-fix**: enabled automatically when the client supports MCP sampling. Without it, HexaCore returns structured failures and the client model fixes them.

---

## 6. MCP Tool Catalog

| Tool | Purpose |
| :--- | :--- |
| `resume_session` | Briefing: unfinished plans, last QA per check, recent ADRs, last handoff, recent checkpoints, detected stacks. Call first. With `agent`, the handoffs addressed to that agent come first (`handoffsForYou`). |
| `search_knowledge_base(query, topK?)` | Rule retrieval across bundled rules, project rules and ADRs (English/Spanish). |
| `execute_scaffolding(stack, sliceName, layer?, targetDir?, dryRun?, overwrite?, includeTests?)` | Generate a slice. Refuses to overwrite unless `overwrite: true`; `dryRun` returns planned files with content. |
| `run_quality_assurance(stack, checks?, scope?, cwd?, target?)` | `test`, `typecheck`, `lint`, `build`, `ui`, `security`. Structured results; missing tools are `skipped` (never `passed`). Streams progress. `ui` audits `target` (a prototype, an `.html` file or a `http://localhost` URL) and attaches screenshots when Playwright is installed. `security` audits infrastructure as code with Checkov (or Trivy) in `cwd`, default the workspace root, whatever the stack. |
| `check_architecture(path?, strict?)` | Audit coupling, layer direction and file size. `strict` fails on warnings too. |
| `orchestrate_task(description, targetStack, slices? \| sliceName, targetDir?, overwrite?, qaChecks?, autoFix?)` | Persisted plan: rules → scaffold each slice → architecture → QA (+ auto-fix). Returns `nextActions`. |
| `resume_plan(planId, autoFix?)` | Continue a plan from its first unfinished step. |
| `list_checkpoints(limit?)` | Recent checkpoints and the files each touched. |
| `rollback_changes(checkpointId, force?)` | Undo a checkpoint; refuses if files changed afterwards unless `force`. |
| `record_decision(title, context, decision, consequences, alternatives?, status?, tags?)` | Write an ADR to `docs/adr/` and index it. |
| `define_contract(sliceName, operations[], …)` | Write `contracts/<slice>.openapi.yaml` (OpenAPI 3.1). |
| `record_handoff(summary, nextSteps?, openQuestions?, to?)` | Leave context for the next session; `to` (e.g. `"qa"`) hands it to that agent role. |
| `record_lesson(title, problem, solution, example?, stack?, tags?, episodeId?, updateId?)` | Save a lesson to `.hexagen/skills/`; `updateId` rewrites one and keeps its history. Returns near-duplicates. |
| `rate_lesson(lessonId, helpful?, retire?)` | Explicit feedback on a suggested lesson, or retire it. |
| `review_lessons(query?, stack?)` | Failures without a lesson, lessons needing review, near-duplicates, stale lessons, exportable and shareable lessons, best lessons, the library; `query` searches lessons. |
| `merge_lessons(keepId, mergeIds[], title?, problem?, solution?, example?, tags?)` | Fold near-duplicates into one lesson: it gets their evidence and history, the others are retired. Optional rewrite (fields left out keep their text). |
| `export_skills(lessonIds?)` | Write lessons as `.claude/skills/hexacore-<name>/SKILL.md` (default: every proven lesson not yet exported). |
| `share_lessons(lessonIds?)` | Copy proven lessons to your lesson library so your other projects get them (default: every proven lesson new to the library or rewritten since it was shared). |
| `remember_preference(text, category?, scope?, replaceId?)` | Remember how the user likes to work (`user` scope: every project; `project`: this one). Shown in every briefing. Refuses credential-like text. |
| `forget_preference(id? \| observed? \| all?)` | Forget one preference, the observed habits, or everything. |
| `create_prototype(name, html? \| edits?, files?, basedOn?, target?, note?)` | Save a new version of an HTML prototype in `.hexagen/prototypes/<name>/` (a checkpoint). Returns the local preview URL and the static UI findings. |
| `list_prototypes()` | Prototypes, their versions, intended targets, promotions and preview URLs. |
| `export_agents(roles?, serverName?, overwrite?)` | Write the dev, qa, e2e and security roles as Claude Code subagents in `.claude/agents/hexacore-<role>.md` (a checkpoint). Hand-edited files are kept unless `overwrite`. |
| `promote_prototype(name, target, version?, overwrite?)` | Copy a version to an `.html` target through a checkpoint and audit it there; for any other target, return the design tokens, the markup and the steps to port it. |

Every tool also accepts `agent` (e.g. `"qa"`): checkpoints, rollbacks, QA runs and handoffs made by the call are attributed to it. `HEXACORE_AGENT` is the default for a whole process.

**Prompts** (slash commands in most clients): `design_feature`, `implement_slice`, `fix_failing_checks`, `prototype_ui`.
**Resources**: every rule document (`hexacore://knowledge/...`) and the session briefing (`hexacore://session/briefing`).

---

## 7. CLI

The CLI calls the same tools (same validation) and prints JSON to stdout. Exit codes: `0` ok, `1` error, `2` checks/plan not green.

```bash
npm start -- state --workspace ../my_app
npm start -- rag "reglas de capas en go"
npm start -- scaffold rust payments --dryRun --workspace ../my_app
npm start -- scaffold rust payments --workspace ../my_app
npm start -- qa rust --checks typecheck,test --workspace ../my_app
npm start -- arch --strict --workspace ../my_app
npm start -- orchestrate dotnet orders,invoices --checks build,test --workspace ../my_app
npm start -- resume plan_123 --workspace ../my_app
npm start -- checkpoints --workspace ../my_app
npm start -- rollback cp_123 --workspace ../my_app
npm start -- lessons "namespace error" --stack dotnet --workspace ../my_app
npm start -- export-skills --workspace ../my_app
npm start -- share-lessons --workspace ../my_app
npm start -- prototype landing ./draft.html --note "first draft" --workspace ../my_app
npm start -- prototypes --workspace ../my_app
npm start -- ui landing --workspace ../my_app          # or: ui docs/index.html | ui http://localhost:5173
npm start -- security infra --workspace ../my_app      # IaC audit with Checkov or Trivy (default: whole workspace)
npm start -- preview --open --workspace ../my_app      # serves .hexagen/prototypes until Ctrl+C
npm start -- promote landing docs/index.html --overwrite --workspace ../my_app
npm start -- watch --checks typecheck,test --notify console,voice --lang es --workspace ../my_app
npm start -- voice setup --model small
npm start -- listen --lang es --workspace ../my_app   # Enter to talk, Enter to stop; or type a command
npm start -- agents export qa,e2e --server hexacore --workspace ../my_app
npm start -- activity --last 50 --workspace ../my_app # follows until Ctrl+C; --once prints and exits
```

`watch`, `listen` and `activity` run in the foreground until Ctrl+C (or "salir" / "exit") and write to stderr only.

Installed from npm (or after `npm run build`), the same commands are available as `hexacore <command>`.

---

## 8. Governance & Security Policies

1. **250-line limit** for every source file (generated code is blocked before writing; existing code is reported by `check_architecture`).
2. **Layer direction**: domain → nothing; application → domain; infrastructure → domain/application; presentation → application/domain.
3. **No horizontal coupling** between slices; communicate via `shared/domain` contracts or domain events. Importing another slice's public module is a warning, its internals an error. Slices that exist to coordinate others can be declared in `hexacore.json` (`{ "architecture": { "compositionSlices": ["orchestrator"] } }`): their public-module imports are expected, their internal imports are still errors.
   - **Your own layout** (ADR 4): a project that already uses vertical slices with its own folders and layers describes them in `hexacore.json`, and `check_architecture` audits it with those rules instead of the built-in layouts. Example, a .NET modular monolith with an Angular front end:
     ```json
     {
       "architecture": {
         "layout": [
           "src/Modules/{slice}/{slice}.{layer}/**",
           "src/Modules/{slice}/{slice}/{layer}/**",
           "src/Modules/{slice}/{slice}/*",
           "web/src/app/features/{slice}/{layer}/**"
         ],
         "namespaces": ["{slice}.{layer}", "{slice}"],
         "layers": {
           "Contracts":      { "public": true, "dependsOn": [] },
           "Domain":         { "dependsOn": ["Contracts"] },
           "Features":       { "dependsOn": ["Domain", "Infrastructure", "Persistence", "Contracts"] },
           "Infrastructure": { "dependsOn": ["Domain", "Contracts"] },
           "Persistence":    { "dependsOn": ["Domain", "Contracts"] }
         },
         "ignore": ["**/Migraciones/**"],
         "maxFileLines": 400
       }
     }
     ```
     - **`layout`**: where slices live. Patterns use `{slice}`, `{layer}`, `*` (one directory level) and `**` (any depth). The first pattern that matches wins. A repeated `{slice}` must be the same name. A pattern without `{layer}` is the slice root.
     - **`namespaces`**: resolve C# `using` directives the same way; sub-namespaces belong to the match. Relative TS/JS imports are resolved through `layout`.
     - **`layers`**: layer names are case-insensitive.
       - Other slices may use a `public` layer. Using any other layer of another slice is an error. Using another slice's root is a warning, unless the slice is in `compositionSlices`.
       - Inside a slice, a layer may use itself, the layers in its `dependsOn`, and layers not declared. `["*"]` or no `dependsOn` means unrestricted.
     - **`ignore`**: globs left out of the audit, such as generated code.
     - **`maxFileLines`**: replaces the 250-line limit.
     - **Tests**: files named like tests (`*.spec.ts`, `*Tests.cs`…) are exempt from the layer rules and the line limit.
     - **Errors**: when the config is wrong, the report lists the problems in `configErrors` and the audit uses the default rules. `layout: "custom"` in the report confirms yours was used, and `slices` lists what it found.
     - Without `layout`, nothing changes.
4. **Tests are the specification**: automated fixes never edit test files.
5. **Reversible writes**: every write goes through a checkpoint in `.hexagen/checkpoints/`.
6. **Sandboxed execution**: allowlisted executables only, argv without a shell, path traversal blocked, process-tree kill on timeout.
7. **Circuit breaker** per stack and check: opens on infrastructure failures (spawn errors, timeouts) — never on failing tests.

Recommended `.gitignore` entries for projects using HexaCore:
```
.hexagen/checkpoints/
.hexagen/telemetry.log
```
Commit `.hexagen/state.json` if you want plans, ADR index and handoffs shared with your team, and `.hexagen/skills/` + `.hexagen/learning.json` to share learned lessons and their track record.

### How lessons are scored
- When a check turns red, HexaCore snapshots the project's text files (dependencies, build output and `.hexagen/` are left out). When it turns green, it compares the two states.
- A lesson offered while the check was red is **credited** only if the fix resembles it: at least 2 of its terms, and at least 15% of them, appear in the changed lines or file names. Offered lessons the fix doesn't resemble are reported as unconfirmed: no credit and no penalty. `rate_lesson` fixes a missed match.
- A check that goes green without any file changing (a flaky test, an environment fix) credits nobody.
- Without a snapshot of the red state (the server restarted, or the CLI, which runs each command in a new process), every offered lesson is credited, as before (`attribution: correlational`).
- A lesson is **debited** once if its failure stays red for 5 runs. `rate_lesson` adds explicit votes.
- Lessons nobody has offered or rewritten for 60 days start losing weight in search, down to 60% at a year; being offered again restores it. `review_lessons` lists the ones idle for 180 days or more (`stale`): still accurate?
- `review_lessons` lists near-duplicate pairs (`duplicates`); `merge_lessons` keeps one, adds the others' evidence, episodes and tags, and retires them. Skills exported from a retired lesson stay in `.claude/skills/`: delete them or re-export the survivor.
- Effectiveness = (helped + 1) / (helped + not helped + 2). It multiplies the lesson's search score.
- A lesson with 3 or more negatives and an effectiveness below 35% is flagged **needs_review**: rewrite it (`record_lesson` with `updateId`) or retire it.
- A lesson that is **exportable** has helped at least 3 times with an effectiveness of 70% or more. The same bar applies to sharing it.

### User model
- **Stated preferences** (`remember_preference`): one sentence of guidance each, `user` scope in `~/.hexacore/profile.json` or `project` scope in `.hexagen/profile.json`. Restating one refreshes it; `replaceId` rewrites it. Credential-like text is refused.
- **Observed habits** (user scope): counted from successful tool calls. Shown only with enough evidence:
  - stacks with at least 20% of 5+ calls;
  - the check set used in at least 60% of 5+ QA runs;
  - scaffolding previewed with `dryRun` about as often as it is written (3+ scaffolds);
  - rollbacks of at least 25% of 5+ writes.
- Both are listed first in `resume_session` ("How this user works"), and returned as `profile`.
- `forget_preference`: `id`, `observed: true` (reset habits) or `all: true`. `HEXACORE_PROFILE=off` disables the user profile (project preferences still work).

### UI prototypes and the `ui` check
- **Storage**: `.hexagen/prototypes/<name>/` holds the current version (what the preview serves and what the learning loop compares); `.versions/<name>/v<N>/` keeps every version, `.meta/<name>.json` the history and promotions, `.shots/` the screenshots. Every save and every promotion is a checkpoint.
- **Preview server**: `http://127.0.0.1:4173/<name>/` (the next free port when taken; `HEXACORE_PREVIEW_PORT`, `HEXACORE_PREVIEW=off`). Loopback only, read-only, only the prototypes folder; requests with another `Host` are refused. The current version reloads itself when a new one is saved; `/<name>/v<N>/` shows an old version.
- **Static rules** (always): `ui/viewport-meta`, `ui/title`, `ui/html-lang`, `ui/undefined-token`, `ui/dark-only-token`, `ui/no-dark-mode`, `ui/body-background`, `ui/fixed-width`, `ui/img-alt`, `ui/control-name`, `ui/input-label`, `ui/heading-order`, `ui/broken-anchor`, `ui/unpinned-cdn`.
- **Rendered rules** (Playwright + Chromium in the project, or next to HexaCore): `ui/overflow`, `ui/contrast` (4.5:1, 3:1 for large text), `ui/clipped-text`, `ui/console-error`, `ui/failed-request`, at 390×844 and 1280×800, light and dark. HexaCore does not bundle Playwright (about 150 MB with Chromium); without it the result says so in `notes` and only the static rules count.
- **Errors fail the check; warnings** (`html-lang`, `no-dark-mode`, `body-background`, `fixed-width`, `input-label`, `heading-order`, `href="#"`, `unpinned-cdn`, `clipped-text`, `failed-request`) are listed in `warnings`.
- URLs are limited to `localhost`, `127.0.0.1` and `[::1]`: the check never opens a page on the internet.

### Watch mode
- **Runs**: after `--debounce` ms (default 2000) without changes, the checks (`--checks`, default `typecheck,test`; toolchain checks only) run for every detected stack, in its directory. One run at a time; changes during a run cause exactly one more run.
- **Ignored paths**: `node_modules`, `dist`, `build`, `out`, `coverage`, `target`, `bin`, `obj`, `venv`, `__pycache__`, `vendor`, `_build`, `deps`, every dot-directory (`.git`, `.hexagen`…), `*.log`, `*.tsbuildinfo`, editor swap files, and the plain-name and `*.ext` entries of the root `.gitignore`.
- **Alerts**: a check that goes red (`broke`), goes green (`fixed`) or is red on the first run interrupts you through every notifier; a check that stays red, or a green first run, is only logged. A skipped check (tool missing) never changes the known status.
- **Notifiers** (`--notify`): `console`; `desktop` (Windows toast via PowerShell, `osascript` on macOS, `notify-send` on Linux); `voice` (System.Speech with a voice of the alert's language when one is installed, `say`, `spd-say`). A notifier that fails is logged and the others still run. Alert text is passed in environment variables or argv, never as script code.
- **Memory**: each run is added to the QA history with `source: "watch"` and observed by the learning loop, so `resume_session` reports "node/test (2 failing, seen by watch mode at …)".
- **Dispatch** (`--dispatch qa`, off by default): when checks break (or are red on the first run), watch records a handoff from `watch` to `qa` (failing checks, up to 5 failures with file, line, test and first error line, and what to do next) and then opens `claude --agent hexacore-qa "<prompt>"` with `HEXACORE_AGENT=qa`. The prompt only names the checks and tells the agent to read the handoff; it is limited to letters, digits and `,./:_-` because it travels through terminal command lines.
- **Launchers** (`--launcher`): `wt` splits the current Windows Terminal window (PowerShell, script passed with `-EncodedCommand`); `tmux` runs `split-window -h`; a template with `{command}`, `{prompt}`, `{agent}`, `{role}` or `{cwd}` runs through your shell; `print` only prints the command. Default: `tmux` inside tmux, `wt` inside Windows Terminal, otherwise `print`. If the launcher fails, the command to run by hand is printed; the handoff is already saved. Export the roles first (`hexacore agents export`); watch warns when `.claude/agents/hexacore-qa.md` is missing.
- **Guardrails**: still-failing checks never dispatch; one agent per failing check; at most `--maxAgents` (default 1) in flight; an agent stops counting when all its checks pass, when the role records a handoff, or after `--cooldown` (default `10m`; `90s`, `1h` or ms also work); a check whose agent timed out gets no new one until it has passed once; at most 5 agents per watch session. Every start and every skip is logged with its reason, and the handoff shows in `hexacore activity`.

### Voice commands
- **Pipeline**: Enter starts ffmpeg (16 kHz mono WAV: DirectShow on Windows, the first microphone unless `HEXACORE_MIC`; avfoundation on macOS; PulseAudio on Linux), Enter stops it, whisper.cpp transcribes it offline in the session's language, and the answer is printed and spoken (`--mute` to print only). Typed lines are handled the same way.
- **Commands** (Spanish or English, accents and punctuation ignored): where we left off (`resume_session`), run checks (`run_quality_assurance`; named checks, or typecheck + test), is anything broken (latest QA history), list / open prototypes (opens the preview in the browser), list checkpoints, undo the last change, help, exit.
- **Safety**: only the last open checkpoint can be undone by voice; HexaCore says what it will undo and how many files it touches, and runs `rollback_changes` only after "sí" / "yes". "No", or any other command, cancels. Rollbacks are never forced: if files changed after the checkpoint, the refusal is read out.
- **Setup** (`voice setup`): lists the microphones ffmpeg sees, finds `whisper-cli` (`HEXACORE_WHISPER`, `~/.hexacore/whisper/`, `~/.hexacore/whisper/Release/`, then `PATH`), and downloads the model from whisper.cpp's Hugging Face repository to `~/.hexacore/models/` (through a `.part` file, so an interrupted download never leaves a truncated model). `base` is the default; `small` is more accurate for accented or noisy speech.

### Lesson library (your other projects)
- `share_lessons` copies proven lessons to `~/.hexacore/lessons/` (index and stats in `~/.hexacore/learning.json`). `HEXACORE_HOME` moves it; `HEXACORE_LIBRARY=off` disables it.
- In another project, library lessons for its stacks are suggested after the project's own lessons, with ids `library:<id>`. Their outcomes update the library stats, and `rate_lesson` accepts library ids.
- Sharing again after a rewrite updates the library copy; its stats keep accumulating across projects.
- Several HexaCore servers write the library with atomic writes, but without a cross-process lock: two simultaneous updates can drop one of them.

---

## 9. Troubleshooting & FAQ

- **A check says `skipped`.** Its tool isn't installed or configured (e.g. no `tsconfig.json`, no ESLint config, PHPStan not in `vendor/`). The `skipReason` says which. Skipped means *not verified*.
- **Tests fail and nothing auto-fixes them.** Your client doesn't support MCP sampling; fix the failures listed in the result (file, line, message) and re-run `run_quality_assurance`.
- **"Refusing to overwrite".** The files exist. Preview with `dryRun: true`, then pass `overwrite: true` if intended — it stays reversible.
- **Watch mode never speaks.** `voice` needs a text-to-speech voice: on Windows any SAPI voice (Settings › Time & language › Speech), on Linux `spd-say`. The terminal shows `! voice notification failed` when it is missing.
- **`listen` hears nothing or the wrong words.** Run `hexacore voice setup` and check that the first microphone listed is the one you use (or set `HEXACORE_MIC`). For better accuracy use `--model small` (466 MB). Say the command after the `●` appears.
- **Rollback reports conflicts.** Someone edited those files after HexaCore wrote them. Nothing was changed. Review, then `force: true` if you really want the old content back.
- **The `security` check is skipped.** Either no scanner is installed (`pip install checkov`, or Trivy from https://trivy.dev) or no infrastructure code was found where it ran; pass `cwd` to point it at your `infra/` folder. A file the scanner cannot parse is reported as a failure, because it was not audited.
- **The `ui` check says "Browser checks need Playwright".** Run `npm i -D playwright && npx playwright install chromium` in the project. Until then only the static rules run.
- **The preview URL doesn't open.** Another program may hold the port: HexaCore moves to the next free one, so use the URL the tool returns. With `HEXACORE_PREVIEW=off`, open `.hexagen/prototypes/<name>/index.html` instead.
- **"Circuit breaker is OPEN".** The toolchain itself failed repeatedly (crashes or timeouts). Fix the environment; it retries automatically after 30 seconds.
- **A lesson keeps being suggested but doesn't fit.** `rate_lesson` with `helpful: false`, or `retire: true`. Retired lessons stay on disk but are never offered.
- **HexaCore keeps doing something I don't like.** Tell the model; it should `remember_preference` it. `resume_session` shows what HexaCore knows about how you work, and `forget_preference` removes it.
- **Wrong workspace.** Set `HEXACORE_WORKSPACE` in the MCP server configuration, or pass `--workspace` to the CLI.
