/**
 * hexacore.json `knowledge`: extra folders of markdown rules the project already keeps
 * (e.g. "docs/skills"), searched next to .hexagen/rules/ without copying them.
 */
export interface KnowledgeConfig {
  /** Workspace-relative folders, as written. */
  dirs: string[];
  errors: string[];
}

export function parseKnowledgeConfig(knowledge: unknown): KnowledgeConfig {
  if (knowledge === undefined) return { dirs: [], errors: [] };
  const list = typeof knowledge === 'string' ? [knowledge] : knowledge;
  if (!Array.isArray(list)) return { dirs: [], errors: ['knowledge must be a list of folders, e.g. ["docs/skills"]'] };
  const dirs: string[] = [];
  const errors: string[] = [];
  for (const entry of list) {
    if (typeof entry !== 'string' || !entry.trim()) errors.push(`knowledge entry ${JSON.stringify(entry)} must be a folder path`);
    else if (!dirs.includes(entry.trim())) dirs.push(entry.trim());
  }
  return { dirs, errors };
}
