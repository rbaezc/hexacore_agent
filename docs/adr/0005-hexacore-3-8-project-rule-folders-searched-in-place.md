# 5. HexaCore 3.8: project rule folders searched in place

- **Status:** accepted
- **Date:** 2026-11-29
- **Tags:** v3.8, rag, search_knowledge_base, knowledge, hexacore.json, rules

## Context

search_knowledge_base reads fixed folders: the bundled rules, `.hexagen/rules/`, `docs/adr/` and the learned lessons. Teams often keep their rules somewhere else already. Example: a government .NET/Angular project keeps ten Claude Code skills in `docs/skills/<skill>/SKILL.md`, each with `references/<topic>.md`, about 1,200 lines that cover module boundaries, persistence, events, geospatial rules, identity, personal data, frontend, containers and delivery. To reach HexaCore those rules had to be copied into `.hexagen/rules/`. Copies drift: when a rule changes in `docs/skills/`, HexaCore keeps returning the old one, and nobody notices. `.hexagen/` is also often git-ignored, so the copy would not even be shared with the team.

## Decision

hexacore.json gains an optional top-level `knowledge`: a list of workspace-relative folders (a single string is accepted), e.g. `["docs/skills"]`.
- **Searched in place:** each folder is read with its subfolders, as `project` knowledge. It ranks like `.hexagen/rules/`, above bundled rules.
- **Read at search time:** a change to hexacore.json or to the rule files applies to the next search, with no restart.
- **No silent skips:** a folder that is missing or outside the workspace, an entry that is not a path, or invalid JSON is reported in the search result's `configErrors`. The other folders are still searched.
- **Searched once:** a folder that is listed twice, or that HexaCore already reads, is not searched again.
- **Distinct names:** a knowledge document is named by its path inside its folder (`sigtqroo-persistence/SKILL.md`, `stacks/go.md`). That name is used in snippets (`docName`, `injectedContext`) and in MCP resource URIs, so same-named files stay distinct.

Without `knowledge`, nothing changes.

## Alternatives Considered

- **Copy the rules into `.hexagen/rules/`:** works today, but leaves two copies that drift, and the copy is often git-ignored.
- **A junction or symlink from `.hexagen/rules` to the folder:** each developer has to create it, it is not in the repo, and it behaves differently per OS.
- **Index all of `docs/`:** this pulls in unrelated documents and generated HTML, which adds noise to the ranking.
- **Read Claude Code skills from `.claude/skills/` automatically:** this only covers one convention. It is better to list folders explicitly, and a project can list `.claude/skills` if it wants.

## Consequences

**Easier:** projects that already maintain rules, whether as skills, `docs/rules` or a wiki export, get them in search_knowledge_base and in orchestrate_task context without copying them, and one edit updates both Claude and HexaCore.

**Harder:** a large folder slows every search, because the knowledge base is read on each query. Users should list rule folders, not the whole repo. Search results and MCP resources now show paths that include subfolders: resource URIs for bundled stack rules change from `.../bundled/go.md` to `.../bundled/stacks%2Fgo.md`.
