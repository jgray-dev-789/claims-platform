import { describe, expect, it } from 'vitest';
import {
  MODULES,
  QUESTIONS,
  choicesFor,
  isCorrect,
  score,
  scoreByModule,
  withoutMissed,
  type Answers,
} from '../../web/src/pages/docs/workshop.ts';

// Section ids of the AI observability article that questions may link to.
const ARTICLE_SECTIONS = [
  'why',
  'rag',
  'spans',
  'workflow-vs-agent',
  'trace',
  'concepts',
  'plan',
  'glossary',
];

describe('workshop question bank', () => {
  it('has unique question ids', () => {
    const ids = QUESTIONS.map((q) => q.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it.each(QUESTIONS.map((q) => [q.id, q] as const))('%s is well formed', (_id, q) => {
    expect(MODULES.some((m) => m.id === q.module)).toBe(true);
    expect(q.right.length).toBeGreaterThan(0);
    expect(q.wrong.length).toBeGreaterThan(0);
    const all = [...q.right, ...q.wrong];
    expect(new Set(all).size).toBe(all.length);
    if (!q.multi) expect(q.right).toHaveLength(1);
    expect(q.prompt.trim()).not.toBe('');
    expect(q.explain.trim()).not.toBe('');
    if (q.see) expect(ARTICLE_SECTIONS).toContain(q.see);
  });

  it('gives every module at least five questions', () => {
    for (const m of MODULES) {
      expect(QUESTIONS.filter((q) => q.module === m.id).length).toBeGreaterThanOrEqual(5);
    }
  });
});

describe('choicesFor', () => {
  it('returns a stable permutation of all choices', () => {
    for (const q of QUESTIONS) {
      const a = choicesFor(q);
      expect(a).toEqual(choicesFor(q));
      expect([...a].sort()).toEqual([...q.right, ...q.wrong].sort());
    }
  });

  it('does not always put the right answer first', () => {
    const firsts = QUESTIONS.filter((q) => !q.multi).map((q) => choicesFor(q)[0] === q.right[0]);
    const share = firsts.filter(Boolean).length / firsts.length;
    expect(share).toBeLessThan(0.5);
  });
});

describe('grading', () => {
  const single = QUESTIONS.find((q) => !q.multi)!;
  const multi = QUESTIONS.find((q) => q.multi)!;

  it('grades single-answer questions', () => {
    expect(isCorrect(single, single.right)).toBe(true);
    expect(isCorrect(single, [single.wrong[0]!])).toBe(false);
  });

  it('grades select-all questions all-or-nothing, in any order', () => {
    expect(isCorrect(multi, [...multi.right].reverse())).toBe(true);
    expect(isCorrect(multi, multi.right.slice(1))).toBe(false);
    expect(isCorrect(multi, [...multi.right, multi.wrong[0]!])).toBe(false);
  });

  it('scores overall and per module, and drops missed answers', () => {
    const answers: Answers = { [single.id]: single.right, [multi.id]: [multi.wrong[0]!] };
    expect(score(QUESTIONS, answers)).toEqual({
      total: QUESTIONS.length,
      answered: 2,
      correct: 1,
    });
    const byModule = scoreByModule(answers);
    expect(Object.values(byModule).reduce((n, s) => n + s.answered, 0)).toBe(2);
    expect(withoutMissed(answers)).toEqual({ [single.id]: single.right });
  });
});
