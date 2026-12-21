// Registry of internal documentation articles. Add new ones here and in DocsArticle.tsx.

export interface DocMeta {
  slug: string;
  title: string;
  summary: string;
  tags: string[];
  updated: string; // YYYY-MM-DD
  readMinutes: number;
}

export const ARTICLES: DocMeta[] = [
  {
    slug: 'ai-observability-and-agents',
    title: 'AI observability and agents: RAG, spans and the agent loop',
    summary:
      'How retrieval-augmented generation works, the span types an LLM trace is built from, ' +
      'and the agent concepts we need before adding AI features to the claims platform.',
    tags: ['AI', 'Observability', 'Roadmap step 6'],
    updated: '2026-12-21',
    readMinutes: 12,
  },
];
