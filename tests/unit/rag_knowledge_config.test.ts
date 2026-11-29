import * as path from 'node:path';
import { describe, it, expect } from 'vitest';
import { RagSearchEngine, parseKnowledgeConfig } from '../../src/features/rag_engine/index.js';
import { WorkspaceContext } from '../../src/shared/infrastructure/workspace.js';
import { InMemoryFileSystem } from '../helpers/in_memory_fs.js';

const ROOT = path.resolve('/ws');
const at = (rel: string) => path.join(ROOT, ...rel.split('/'));

const skill = (name: string, rule: string) => `---\nname: ${name}\n---\n\n# ${name}\n\n## Hard Rules\n\n- ${rule}\n`;

function engine(config: unknown, files: Record<string, string> = {}) {
  const fs = new InMemoryFileSystem({
    ...(config === undefined ? {} : { [at('hexacore.json')]: typeof config === 'string' ? config : JSON.stringify(config) }),
    ...Object.fromEntries(Object.entries(files).map(([k, v]) => [at(k), v])),
  });
  return new RagSearchEngine(fs, new WorkspaceContext(ROOT));
}

const skills = {
  'docs/skills/sigtqroo-persistence/SKILL.md': skill('sigtqroo-persistence', 'One DbContext per module, on its own schema, with its own migrations.'),
  'docs/skills/sigtqroo-persistence/references/persistence.md': '# Persistence\n\n## Expand and contract\n\nMake migrations backward compatible: expand, deploy, then contract.\n',
  'docs/skills/sigtqroo-geospatial/SKILL.md': skill('sigtqroo-geospatial', 'Never compute area, length or distance in EPSG:3857.'),
};

describe('hexacore.json knowledge folders', () => {
  it('searches the folders the project lists, nested files included, as project rules', async () => {
    const rag = engine({ knowledge: ['docs/skills'] }, skills);
    const result = await rag.searchRules('migrations backward compatible schema DbContext', 5);
    if (!result.isSuccess) throw result.error;
    const own = result.value.snippets.filter((s) => s.sourceDoc.includes(path.join('docs', 'skills')));
    expect(own.map((s) => s.docName).sort()).toEqual(['sigtqroo-persistence/SKILL.md', 'sigtqroo-persistence/references/persistence.md']);
    expect(own.every((s) => s.source === 'project')).toBe(true);
    expect(result.value.injectedContext).toContain('[sigtqroo-persistence/SKILL.md > sigtqroo-persistence › Hard Rules] (project)');
    expect(result.value.configErrors).toBeUndefined();
  });

  it('keeps same-named files apart and reads each folder once', async () => {
    const rag = engine({ knowledge: ['docs/skills', 'docs/skills', '.hexagen/rules'] }, { ...skills, '.hexagen/rules/team.md': '# Team\n\nReview every migration.\n' });
    const names = (await rag.loadKnowledgeBase()).filter((d) => d.source === 'project').map((d) => d.name);
    expect(names.sort()).toEqual(['sigtqroo-geospatial/SKILL.md', 'sigtqroo-persistence/SKILL.md', 'sigtqroo-persistence/references/persistence.md', 'team.md']);
  });

  it('says which folders it could not read instead of skipping them silently', async () => {
    const rag = engine({ knowledge: ['docs/skils', '../other-repo/rules', 42] }, skills);
    const result = await rag.searchRules('DbContext');
    if (!result.isSuccess) throw result.error;
    expect(result.value.configErrors).toEqual(['knowledge entry 42 must be a folder path', "knowledge folder 'docs/skils' does not exist", "knowledge folder '../other-repo/rules' is outside the workspace"]);

    const broken = await engine('{ "knowledge": [', skills).searchRules('DbContext');
    expect(broken.isSuccess && broken.value.configErrors?.[0]).toMatch(/hexacore.json is not valid JSON/);
  });

  it('changes nothing without the option', async () => {
    const result = await engine(undefined, skills).searchRules('DbContext schema migrations', 10);
    if (!result.isSuccess) throw result.error;
    expect(result.value.snippets.some((s) => s.sourceDoc.includes(path.join('docs', 'skills')))).toBe(false);
    expect(result.value.configErrors).toBeUndefined();
  });

  it('parses the option', () => {
    expect(parseKnowledgeConfig('docs/skills')).toEqual({ dirs: ['docs/skills'], errors: [] });
    expect(parseKnowledgeConfig({ dir: 'x' }).errors).toEqual(['knowledge must be a list of folders, e.g. ["docs/skills"]']);
  });
});
