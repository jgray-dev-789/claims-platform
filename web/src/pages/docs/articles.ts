// Registry of internal documentation articles. Add new ones here and in DocsArticle.tsx.
import { MODULES, QUESTIONS } from './workshop.ts';

export interface DocMeta {
  slug: string;
  title: string;
  summary: string;
  tags: string[];
  updated: string; // YYYY-MM-DD
  readMinutes: number;
  /** Workshops are interactive quizzes rendered by WorkshopPage instead of an article body. */
  kind?: 'workshop';
}

export const WORKSHOP_SLUG = 'workshop-ai-fundamentals';

export const ARTICLES: DocMeta[] = [
  {
    slug: WORKSHOP_SLUG,
    kind: 'workshop',
    title: 'Workshop: test yourself on RAG, spans and AI fundamentals',
    summary:
      `${QUESTIONS.length} multiple-choice questions in ${MODULES.length} modules: LLM basics, RAG, span ` +
      'types, agents, evals and safety, production observability, and claims-platform scenarios. ' +
      'Explanations after every answer; progress is saved in this browser.',
    tags: ['Workshop', 'AI', 'Roadmap step 6'],
    updated: '2026-12-22',
    readMinutes: 30,
  },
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

export function metaLine(a: DocMeta): string {
  return a.kind === 'workshop'
    ? `${QUESTIONS.length} questions · about ${a.readMinutes} min`
    : `${a.readMinutes} min read`;
}
