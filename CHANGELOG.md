# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [3.9.0] - 2026-12-21

### Added

- **`security` check** (ADR 6): `run_quality_assurance` with `checks: ["security"]` (CLI: `hexacore security [dir]`) audits infrastructure as code with Checkov, or Trivy when Checkov is not installed: Terraform, CloudFormation/SAM, Kubernetes, Helm and Dockerfiles, including IAM wildcards and privilege escalation, public buckets, open security groups and missing encryption. Findings carry file, line, resource, rule id and the fix. It runs in `cwd` or the workspace root, whatever the stack. No scanner, or nothing to audit, is `skipped`; a file the scanner cannot parse fails the check. Inline suppressions with a reason are respected and counted as skipped.
- **`hexacore-security` agent role**: `export_agents` also writes `.claude/agents/hexacore-security.md`, which runs the security check, fixes infrastructure code with least privilege, records accepted risks as decisions and hands application changes to dev. It only reads the repository.
- **Bundled security conventions** (`docs/rules/security_conventions.md`): least-privilege IAM, private by default, encryption, secrets and audit trail; Spanish queries such as "permisos IAM" or "cifrado" find them too.

## [3.8.0] - 2026-11-29

### Added

- **Project rule folders** (ADR 5): `hexacore.json` `knowledge` lists folders of markdown rules the project already keeps, e.g. `{ "knowledge": ["docs/skills"] }`. `search_knowledge_base` reads them in place, subfolders included, ranked as project rules next to `.hexagen/rules/`, so nothing is copied and nothing drifts. A folder that is missing or outside the workspace, or an invalid entry, is reported in `configErrors`.

### Changed

- Knowledge documents are named by their path inside their folder (`stacks/go.md`, `sigtqroo-persistence/SKILL.md`), in search results and in MCP resource URIs, so files with the same name in different folders stay distinct.

## [3.7.1] - 2026-11-27

### Fixed

- Cross-process lock on Windows: creating the lock file while another process was deleting its own failed with `EPERM` (instead of `EEXIST`), so a state, lessons or profile update could fail when two agents or watch mode wrote at the same moment. `EPERM`, `EACCES` and `EBUSY` now mean "busy, retry" until the usual timeout, whose message names the last error. 3.7.0 was not published to npm because its pre-publish tests caught this.

## [3.7.0] - 2026-11-27

### Added

- **Your own slice layout for `check_architecture`** (ADR 4): `hexacore.json` `architecture.layout` (path patterns with `{slice}`/`{layer}`), `namespaces` (C# `using` resolution), `layers` (`public`, `dependsOn`), `ignore` and `maxFileLines`. Projects that already use vertical slices with their own convention get audited with their rules. An invalid config is reported in `configErrors` and the default rules apply; the report says which `layout` was used.
- **Watch mode dispatches the qa agent** (ADR 3): `hexacore watch --dispatch qa` hands checks that just broke to the qa role through a handoff and opens `claude --agent hexacore-qa` in a new pane (`--launcher wt|tmux|print` or a command template; detected from the terminal). Guardrails: `--maxAgents` (1), one agent per failing check, nothing while a check stays red, `--cooldown` (10m), a check whose agent timed out waits until it passes once, and at most 5 agents per watch session.

### Fixed

- Reading a project no longer writes to it: `resume_session` (and `hexacore state`) created `.hexagen/state.json` in projects that had none, and rewrote it on every call. It now writes only when the project already has state and its stacks changed.
- Test files by name (`*.spec.ts`, `*Tests.cs`, `_test.go`…) are exempt from the line limit wherever they live.
- `hexacore activity` showed skipped checks with ✗ as if they had failed; they now show –.

## [3.6.0] - 2026-11-24

### Added

- **Agent roles** (new `agents` slice): `export_agents` and `hexacore agents export [roles]` write `hexacore-dev`, `hexacore-qa` and `hexacore-e2e` as Claude Code subagents (`.claude/agents/`, through a checkpoint). Each role has a description Claude Code delegates on, only the tools of its role, and a handoff protocol. Hand-edited files are kept unless `overwrite`; `--server` sets the MCP server name used in tool names.
- **Attribution**: every tool accepts an optional `agent`; `HEXACORE_AGENT` sets it for a whole process. Checkpoints (and rollbacks, now with time and agent), QA runs and handoffs record it.
- **Role handoffs**: `record_handoff` takes `to`; `resume_session` called by an agent lists the handoffs addressed to it since its own last handoff (`handoffsForYou`).
- **`hexacore activity`**: a live feed of writes, rollbacks, QA runs and handoffs with the agent of each (`--once`, `--last`, `--interval`).

### Fixed

- State, lesson and profile writes are now locked across processes (`<file>.lock`, taken over from dead or hung holders). Several agents, or an agent and `hexacore watch`, writing at once could lose updates: a probe with two writers kept 20 of 40, and on Windows some writes failed outright.

## [3.5.1] - 2026-11-23

### Fixed

- Rolling back a checkpoint now also removes the directories that checkpoint created, deepest first and only when they are empty, so undoing a scaffold no longer leaves an empty slice tree behind. Directories that existed before, or that hold anything HexaCore didn't write, are kept. The rollback report lists them in `removedDirs`. Checkpoints written by earlier versions roll back as before.

## [3.5.0] - 2026-11-13

### Added

- **Watch mode** (new `watch` slice, `hexacore watch`):
  - Re-runs `typecheck` and `test` (`--checks`) for every detected stack a moment after the last save (`--debounce`, default 2 s). One run at a time; changes during a run cause exactly one more.
  - Alerts only when a check changes colour (broke, fixed, or red on the first run); a check that stays red is only logged, and a skipped check never changes the known status.
  - Notifiers (`--notify`): terminal, desktop notification (Windows toast, macOS Notification Center, `notify-send`) and voice (Windows System.Speech in the alert's language, `say`, `spd-say`). Alert text is passed in environment variables or argv, never as script code.
  - Alerts in English or Spanish (`--lang`, `HEXACORE_LANG`, or the system locale).
  - Ignores dependencies, build output, dot-directories, logs and the simple entries of the root `.gitignore`.
  - Every run is recorded in the QA history (`source: "watch"`) and observed by the learning loop; `resume_session` names the failures watch mode saw.
- **Voice commands** (new `voice` slice, `hexacore listen`, `hexacore voice setup`):
  - Push-to-talk in the terminal: ffmpeg records the microphone (no native modules) and whisper.cpp transcribes offline; answers are printed and spoken (`--mute` to print only). Typed commands work the same way.
  - Spanish and English commands: where we left off, run checks, is anything broken, list / open prototypes, list checkpoints, undo the last change, help, exit.
  - Undoing is described first and runs only after a spoken yes; anything else cancels. Rollbacks are never forced by voice.
  - `voice setup` lists the microphones, finds whisper.cpp (`HEXACORE_WHISPER`, `~/.hexacore/whisper/`, `PATH`) and downloads the model (`--model tiny|base|small|medium`, default `base`) to `~/.hexacore/models/` through a `.part` file. `HEXACORE_MIC`, `HEXACORE_FFMPEG`, `HEXACORE_WHISPER_MODEL`.
- `scripts/e2e_watch.mjs` (`npm run e2e:watch`, in CI on Ubuntu and Windows): a real file change breaks and fixes a real test run under `hexacore watch`, and `hexacore listen` answers typed commands.
- ADR 0001: watch mode and voice commands.

## [3.4.0] - 2026-11-11

### Added

- **UI prototyping** (new `prototyping` slice):
  - `create_prototype` saves a version of an HTML prototype in `.hexagen/prototypes/<name>/`, from a full page or from `edits` to a chosen version (`basedOn`). Each version is one checkpoint (current files, archive and metadata), so `rollback_changes` undoes it completely.
  - A local preview server (127.0.0.1 only, read-only, Host-checked) serves every prototype and reloads the current version when a new one is saved. Started on first use; `HEXACORE_PREVIEW=off`, `HEXACORE_PREVIEW_PORT`.
  - `list_prototypes`, and `promote_prototype`: copies a version to an `.html` target through a checkpoint and audits it there, or returns tokens, markup and steps to port it into a framework slice.
  - `/prototype_ui` prompt and `docs/rules/ui_conventions.md`, searchable in English and Spanish.
- **`ui` check** in `run_quality_assurance` (new `target` argument: a prototype, an `.html` file or a localhost URL):
  - 14 static rules on the source, always available.
  - With Playwright installed in the project: rendering at phone and desktop width in light and dark mode for overflow, contrast, clipped text, console errors and failed requests, with screenshots.
  - Failures feed the learning loop like failing tests: episodes, lessons, suggestions and credit by diff.
- **Images in tool results**: screenshots are returned as MCP image content next to the JSON, so clients that display images let the model see the page.
- CLI: `prototype`, `prototypes`, `ui`, `promote`, `preview [--port] [--open]`, and `qa --target`.
- `scripts/e2e_ui.mjs` (`npm run e2e:ui`, CI job with Chromium); the MCP smoke test also saves and fetches a prototype over real stdio.

### Changed

- `orchestrate_task` keeps to toolchain checks (`test`, `typecheck`, `lint`, `build`).
- Saving or promoting a prototype counts as a write in the observed habits (rollback rate).
- Playwright is a dev dependency of HexaCore for its own tests; it is not installed with the package.

## [3.3.0] - 2026-11-03

### Added

- **User model** (new `user_profile` slice):
  - `remember_preference` stores what the user says about how they like to work, in `user` scope (`~/.hexacore/profile.json`, every project) or `project` scope (`.hexagen/profile.json`). Credential-like text is refused.
  - Habits are observed from tool calls through a new `ToolRegistry` observer, and shown only with enough evidence: main stacks, usual QA checks, previewing scaffolding, rollback rate.
  - Both open every `resume_session` briefing ("How this user works") and are returned as `profile`.
  - `forget_preference` removes one preference, the habits or everything. `HEXACORE_PROFILE=off` disables the user profile.
- **Lesson maintenance**:
  - Search weight decays for lessons idle more than 60 days, down to 60% at a year; `review_lessons` lists `stale` lessons (180+ days).
  - `review_lessons` lists near-duplicate pairs (`duplicates`), and the briefing mentions them.
  - `merge_lessons` folds duplicates into one lesson, moving their evidence, episodes and pending offers, optionally rewriting it, and retires the others.
- **Architecture config**: `hexacore.json` `architecture.compositionSlices` declares slices that coordinate others; their public-module imports are no longer warnings, and internal imports are still errors.
  - `check_architecture` / `hexacore arch` gain `strict`, which fails on warnings.
  - HexaCore's self-audit is now 0 errors, 0 warnings, and CI runs it with `--strict`.
- **Distribution**:
  - The package is ready for npm (`npx -y hexacore-agent` starts the MCP server) and the MCP registry (`server.json`, `mcpName` `io.github.rbaezc/hexacore-agent`).
  - `prepublishOnly` cleans, builds, tests and smoke-tests.
  - `scripts/pack_smoke.mjs` (`npm run e2e:pack`, CI on Linux and Windows) installs the packed tarball and runs the MCP smoke test against it.

### Changed

- The design slice records ADRs through a `DecisionIndex` port; `DecisionRecord` moved to the shared kernel.
- Test and e2e scripts use a temporary `HEXACORE_HOME`, so they never touch the user's library or profile.
- The package no longer ships source maps.

## [3.2.0] - 2026-11-03

### Added

- **Lesson library across projects**: `share_lessons` (CLI `share-lessons`) copies proven lessons to `~/.hexacore/` (`HEXACORE_HOME`; `HEXACORE_LIBRARY=off` disables it).
  - Other projects with the same stack get them as suggestions after their own lessons (`library:<id>`), and `search_knowledge_base` indexes them too.
  - Outcomes in every project score them, and `rate_lesson` accepts library ids.
  - `resume_session` reports lessons ready to share and the library lessons that apply.
- **Credit by evidence**: the project is snapshotted when a check turns red and diffed when it turns green.
  - Only offered lessons the fix resembles are credited; the others are reported as `unconfirmedLessonIds`.
  - A check that goes green without any change credits nobody (`attribution: no_change`).
  - Without a red snapshot, credit falls back to the previous correlational rule.
- Resolved episodes report `changedFiles`, and `nextActions` mention them so the model knows what the fix touched.
- `scripts/e2e_learning.mjs` (`npm run e2e:learning`) and the CI job `e2e-learning-loop`: the whole loop on a real Go project, across two projects.

### Changed

- `LearningRepository` and `LessonFinder` take their location, so the same classes serve the project and the library. `LearningService` takes its dependencies as an object.
- `RagSearchEngine.workspaceRoots()` exposes the default knowledge roots.

## [3.1.0] - 2026-10-24

### Added

- **Learning loop** (new `learning` slice): HexaCore improves with use, using evidence from real check results.
  - Every QA result is observed. A check that goes from red to green becomes an *episode*, and `run_quality_assurance` asks the model to distill it.
  - `record_lesson` writes a reviewable lesson to `.hexagen/skills/`, linked to its episode. `updateId` rewrites a lesson and keeps its history. Near-duplicates are reported.
  - When a check fails, the relevant lessons come back in the same result. `resume_session` reports the best lessons, failures still to distill and lessons that aren't helping.
  - Offered lessons are credited when the failure resolves and debited if it stays red for 5 runs. `rate_lesson` adds explicit feedback or retires a lesson. Effectiveness ranks lessons in `search_knowledge_base` too.
  - `review_lessons` is the maintenance view, and lesson search.
  - `export_skills` promotes proven lessons to Claude Code skills (`.claude/skills/hexacore-*/SKILL.md`), through a checkpoint.
  - CLI: `lessons [query]`, `export-skills [ids]`.
- `orchestrate_task` results include the learning observation of their QA step.

### Changed

- The text analyzer moved to the shared kernel (`src/shared/domain/text_analyzer.ts`). It is still re-exported by `rag_engine`.
- `RagSearchEngine` accepts a roots function and a per-document `boostProvider`. It also indexes `.hexagen/skills/` as the `lesson` source.

## [3.0.0] - 2026-10-22

### Removed

- **`SmartCodePatcher`**: it "fixed" failing tests by rewriting the assertion text (`expected true to be false` → `true`), i.e. it edited tests to make them pass. Replaced by `LlmCodePatcher` (see below).

### Fixed

- **Circuit breaker opened on red tests**: any non-zero exit counted as a failure, so after three failing test runs (the normal state while fixing code) the fourth was rejected with `exitCode 999` and an empty failure list. The breaker now trips only on infrastructure failures (`spawn_error`, `timeout`), per `stack:check` bucket, and `ProcessExecutionResult.failureKind` distinguishes `exit_code`, `not_found`, `timeout`, `blocked` and `circuit_open`.
- **Scaffolding overwrote existing files silently.** It now refuses (writing nothing) unless `overwrite: true`, supports `dryRun`, and records every write in a checkpoint.
- **Fabricated QA counts**: `totalTests` was `failures + 1` and failures were scraped from lines containing "FAIL"/"Error" (capped at 5). QA now uses each runner's machine-readable output (Vitest/Jest JSON, pytest JUnit, TRX, `go test -json`, Flutter JSON, RSpec JSON, libtest, ExUnit incl. the Elixir 1.20 summary format) and never reports a non-zero exit as passed.
- **Rules and state were resolved against `process.cwd()`**: inside another project the RAG indexed that project's `docs/` and missed HexaCore's rules. Bundled rules now ship with the package; the workspace comes from MCP roots / `HEXACORE_WORKSPACE`.
- Slice names with `-` produced invalid identifiers in most languages; names are now normalized (`user-profile` → `UserProfile`, `user_profile`, Go package `userprofile`), reserved words rejected.
- Generated code hardcoded `App` namespaces/modules; it now follows the host project (.NET RootNamespace and test project, Elixir app, Dart package, JS test runner and module resolution).
- Laravel and Ruby generators used horizontal folders (`app/Actions`, `app/Repositories`…), violating VSA rule 1; they now generate feature folders.
- `npx tsc -p .` was parsed by npx as its own `--package` flag; npx invocations now use `--`.
- Windows: timeouts killed only the `cmd.exe` shim, leaving the runner alive; the whole process tree is now killed.
- Telemetry log rewrote the whole file on every span (O(n²)); it appends.

### Added

- **Structured MCP surface**: zod-validated tool inputs, `isError` on failure, `structuredContent`, progress notifications, stack enums narrowed to the detected stacks, MCP resources (rules, session briefing) and prompts (`design_feature`, `implement_slice`, `fix_failing_checks`).
- **Sampling-based auto-fix** (`LlmCodePatcher`): asks the client's model for search/replace edits; rejects edits to test files, protected directories or ambiguous matches; applies through a checkpoint; the QA loop rolls back a patch that increases failures.
- **`run_quality_assurance` checks**: `test`, `typecheck`, `lint`, `build` per stack, with diagnostics parsed from tsc, MSBuild, rustc, go, mypy, ruff, dart analyze, rubocop, phpstan and mix; missing tools are `skipped` with a reason.
- **`check_architecture`**: workspace audit for cross-slice coupling, layer dependency direction and the 250-line limit across all 11 stacks. HexaCore passes its own audit (enforced in CI).
- **Checkpoints**: `list_checkpoints` / `rollback_changes` with all-or-nothing rollback that refuses to clobber later edits unless forced.
- **Persisted, resumable plans**: `orchestrate_task` takes a multi-slice decomposition, persists every step and returns `nextActions`; `resume_plan` continues from the first unfinished step.
- **Design tools**: `record_decision` (ADRs in `docs/adr/`, indexed by the RAG) and `define_contract` (OpenAPI 3.1 per slice).
- **Session memory**: `resume_session` returns a briefing (unfinished plans, last QA per check, ADRs, handoff, checkpoints); `record_handoff`.
- **Generators**: one file per stack; every slice has a repository port in domain, an in-memory adapter, a composition root and tests; idempotent registrations (Rust `mod.rs`, Python `__init__.py`).
- **Monorepo stack detection** (two levels deep); an empty workspace no longer pretends to be `node`.
- **Bilingual RAG** (accent folding, EN/ES stop words, stemming, synonyms) over bundled rules, `.hexagen/rules/` and ADRs; expanded knowledge base with per-stack rules, testing and design conventions.
- **Verification**: real MCP client integration tests, `scripts/mcp_smoke.mjs` (built server over stdio) and `scripts/e2e_stack.mjs`, which compiles and tests generated slices with each stack's real toolchain (CI matrix of 11 stacks).
- README, `bin` entries (`hexacore`, `hexacore-mcp`), shared composition root for CLI and MCP.

### Changed

- CLI commands route through the same validated tools as MCP, print JSON to stdout (banner on stderr) and exit `2` when checks are not green.
- `IProcessRunner.runCommand(command, args, options)` takes an options object (`cwd`, `bucketKey`, `onOutput`).

## [2.0.1] - 2026-08-19

### Security

- Resolved all 8 `npm audit` findings (4 moderate, 3 high, 1 critical), all in transitive dev/tooling dependencies (`nanoid`, `fast-uri`, `hono` via non-breaking updates; `esbuild`/`vite` via a `vitest` 2.x → 4.x major bump). `npm audit` now reports 0 vulnerabilities. Full test suite (17 files, 35 tests) verified green on `vitest@4.1.11`.

## [2.0.0] - 2026-08-18

### Security

- **Command injection fix**: `run_quality_assurance`'s `scope` parameter used to be concatenated into a shell command string. Process execution now goes through `cross-spawn` with an argv array and no shell, so shell metacharacters in `scope` are inert.
- **Allowlist enforcement**: `SecuritySandboxGuard.validateInvocation` now rejects any base executable not on a fixed allowlist (`mix`, `dotnet`, `npx`, `npm`, `php`, `cargo`, `pytest`, `go`, `flutter`, `bundle`, `node`), in addition to the existing pattern blacklist.
- **Path traversal fix**: `SecuritySandboxGuard.validatePath` had a string-prefix bug that let a sibling directory sharing the root as a prefix pass validation (e.g. `hexacore_agent-evil` against root `hexacore_agent`). It's now boundary-checked correctly, and is actually wired into `ScaffoldingService` (previously unused dead code) to stop a crafted `sliceName` from writing outside the target directory.
- **Sandbox now applies to the MCP server path**: `mcp_launcher.ts` (the entry point used by Claude/Cursor/Antigravity) previously ran commands through a bare, unprotected process runner. It now goes through the same `ResilientProcessRunner` (sandbox + circuit breaker) as the local CLI.

### Added

- **Real timeout on spawned processes**: `NodeProcessRunner` now enforces a configurable timeout (120s default) and kills hung processes, closing a gap where a stuck test runner could hang forever.
- **Per-bucket circuit breaker**: `ResilientProcessRunner` now tracks failure/open state per bucket key (keyed by stack), so a failing `mix test` no longer blocks unrelated `cargo test` calls.
- **Auto-healing wired into `orchestrate_task`**: the orchestrator now runs QA through `QAAutonomousLoop` + `SmartCodePatcher` instead of a single one-shot check, matching the "Auto-Healing" pipeline step the docs already described.
- **250-line policy actually enforced**: `SlicePolicyLinter.lintGeneratedFiles` now runs against every generated file before it's written; scaffolding is blocked (not silently allowed) on a violation.
- **Full 4-layer Vertical Slice scaffolding**: `execute_scaffolding` now generates domain, application, infrastructure, and presentation layers for all 11 stacks, wired together with real dependency injection (handler → repository, presentation → handler) instead of one-line stubs. A new `layer` parameter lets callers request a single layer instead of the full slice.
- **Telemetry is now live**: `TelemetryService` is wired into the orchestrator (a span per pipeline step), and a new `TelemetryLogWriter` persists completed spans as JSONL to `.hexagen/telemetry.log`.
- **State-write locking**: `StateRepository.addFact` / `updateLedgerStep` are now serialized through an in-process async lock, closing a lost-update race when concurrent writes land close together.
- **Corpus-wide BM25 IDF**: the RAG engine's IDF term used to be approximated from term occurrences within a single section. It's now computed from real document frequency across the whole `/docs` corpus, matching the BM25 formula the docs describe.
- CI workflow (`.github/workflows/ci.yml`) running build + full test suite on Ubuntu and Windows.
- `LICENSE` (MIT) at the repo root, matching `package.json`.
- CLI banner and the MCP server's advertised handshake version now read from `package.json` instead of a hardcoded `1.0.0`.

### Fixed

- **`StateRepository` wasn't actually testable**: `saveState` called a hardcoded `AtomicFileWriter` that used `node:fs/promises` directly, bypassing the injected `IFileSystem` entirely. Every existing unit test using a mock filesystem was silently touching the real filesystem instead. Atomic write-via-temp-file-then-rename is now `IFileSystem.writeFileAtomic`, implemented for real by `NodeFileSystem` and properly mockable in tests.

### Changed

- `IProcessRunner.runCommand` signature changed from `(command: string, cwd?)` to `(command: string, args?: string[], cwd?: string, bucketKey?: string)`.
- `IFileSystem` gained a required `writeFileAtomic` method.
- `HexaCoreOrchestrator`'s constructor now takes a `QAAutonomousLoop` (+ optional `CodePatcher`, optional `TelemetryService`) instead of a raw `QARunnerService`.

### Docs

- Corrected "12 stacks" to the actual 11 across the docs site, user manual, and architecture blueprint.
- Updated the scaffolding description and per-stack scaffold-path table to reflect the real 4-layer output.
