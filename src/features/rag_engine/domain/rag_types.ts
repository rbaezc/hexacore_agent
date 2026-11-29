/** bundled = ships with HexaCore; project = the workspace's own rules; decision = an ADR; lesson = learned from experience. */
export type KnowledgeSource = 'bundled' | 'project' | 'decision' | 'lesson';

export interface KnowledgeDoc {
  filePath: string;
  /** Path relative to its knowledge root, e.g. 'stacks/go.md' or 'sigtqroo-persistence/SKILL.md'. */
  name: string;
  title: string;
  source: KnowledgeSource;
  content: string;
  sections: { heading: string; content: string }[];
}

export interface RuleSnippet {
  sourceDoc: string;
  docName: string;
  source: KnowledgeSource;
  heading: string;
  content: string;
  score: number;
}

export interface SearchResult {
  query: string;
  snippets: RuleSnippet[];
  injectedContext: string;
  /** hexacore.json `knowledge` mistakes: those folders were not searched. */
  configErrors?: string[];
}
