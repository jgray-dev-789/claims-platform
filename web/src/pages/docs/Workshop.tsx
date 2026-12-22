// Interactive self-test. Answers are kept in localStorage so progress survives a reload.
import { useEffect, useState, type MouseEvent } from 'react';
import { Link } from '../../router.tsx';
import { InternalBanner } from './parts.tsx';
import {
  ARTICLE_SLUG,
  MODULES,
  QUESTIONS,
  choicesFor,
  isCorrect,
  score,
  scoreByModule,
  withoutMissed,
  type Answers,
  type Question,
  type Score,
} from './workshop.ts';

const STORAGE_KEY = 'claims-console.workshop.v1';
const KNOWN = new Set(QUESTIONS.map((q) => q.id));

function load(): Answers {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') as unknown;
    if (!raw || typeof raw !== 'object') return {};
    // Ignore answers to questions that have since been removed or renamed.
    return Object.fromEntries(
      Object.entries(raw as Record<string, unknown>).filter(
        ([id, v]) => KNOWN.has(id) && Array.isArray(v),
      ),
    ) as Answers;
  } catch {
    return {};
  }
}

const pct = (s: Score) => (s.answered ? Math.round((s.correct / s.answered) * 100) : 0);

type Filter = 'all' | 'unanswered' | 'missed';

export function WorkshopPage() {
  const [answers, setAnswers] = useState<Answers>(load);
  const [filter, setFilter] = useState<Filter>('all');

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(answers));
  }, [answers]);

  const overall = score(QUESTIONS, answers);
  const byModule = scoreByModule(answers);
  const missed = overall.answered - overall.correct;
  const done = overall.answered === overall.total;

  const visible = (q: Question) => {
    const a = answers[q.id];
    if (filter === 'unanswered') return !a;
    if (filter === 'missed') return !!a && !isCorrect(q, a);
    return true;
  };

  const jump = (id: string) => (e: MouseEvent) => {
    e.preventDefault();
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const reset = () => {
    if (window.confirm('Clear all your answers and start over?')) {
      setAnswers({});
      setFilter('all');
    }
  };

  let number = 0;

  return (
    <>
      <div className="crumbs">
        <Link to="/docs">Documentation</Link> / Workshop
      </div>
      <InternalBanner />
      <div className="doc-layout">
        <nav className="toc ws-toc" aria-label="Modules">
          <div className="toc-title">Modules</div>
          {MODULES.map((m) => {
            const s = byModule[m.id]!;
            return (
              <a key={m.id} href={`#ws-${m.id}`} onClick={jump(`ws-${m.id}`)}>
                <span>{m.title}</span>
                <span className={`ws-toc-score${s.answered === s.total ? ' complete' : ''}`}>
                  {s.correct}/{s.total}
                </span>
              </a>
            );
          })}
          <a href="#ws-results" onClick={jump('ws-results')}>
            <span>Results</span>
          </a>
        </nav>

        <article className="doc">
          <header className="doc-header">
            <div className="doc-tags">
              <span className="badge">Workshop</span>
              <span className="badge">AI</span>
              <span className="badge">Roadmap step 6</span>
            </div>
            <h1>Workshop: test yourself on RAG, spans and AI fundamentals</h1>
            <p className="lede">
              {QUESTIONS.length} questions across {MODULES.length} modules. Pick an answer, press{' '}
              <strong>Check</strong>, and read the explanation. Questions marked{' '}
              <em>select all that apply</em> only count when every right choice and no wrong one is
              picked. Stuck? Each explanation links to the part of the{' '}
              <Link to={`/docs/${ARTICLE_SLUG}`}>AI observability article</Link> that covers it.
            </p>
          </header>

          <div className="ws-bar card">
            <div className="ws-bar-stats">
              <div>
                <div className="ws-big">
                  {overall.correct}
                  <span className="sub"> / {overall.total}</span>
                </div>
                <div className="sub">correct</div>
              </div>
              <div>
                <div className="ws-big">{overall.answered}</div>
                <div className="sub">answered</div>
              </div>
              <div>
                <div className="ws-big">{pct(overall)}%</div>
                <div className="sub">of answered</div>
              </div>
            </div>
            <div
              className="ws-progress"
              role="progressbar"
              aria-label="Questions answered"
              aria-valuemin={0}
              aria-valuemax={overall.total}
              aria-valuenow={overall.answered}
            >
              <span
                className="ws-progress-right"
                style={{ width: `${(overall.correct / overall.total) * 100}%` }}
              />
              <span
                className="ws-progress-wrong"
                style={{ width: `${(missed / overall.total) * 100}%` }}
              />
            </div>
            <div className="ws-bar-actions">
              <div className="ws-filter" role="group" aria-label="Show questions">
                {(
                  [
                    ['all', 'All'],
                    ['unanswered', `Unanswered (${overall.total - overall.answered})`],
                    ['missed', `Missed (${missed})`],
                  ] as const
                ).map(([f, label]) => (
                  <button
                    key={f}
                    type="button"
                    className={filter === f ? undefined : 'secondary'}
                    aria-pressed={filter === f}
                    onClick={() => setFilter(f)}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className="button-row">
                <button
                  type="button"
                  className="secondary"
                  disabled={missed === 0}
                  onClick={() => {
                    setAnswers(withoutMissed(answers));
                    setFilter('unanswered');
                  }}
                >
                  Retry missed
                </button>
                <button
                  type="button"
                  className="secondary"
                  disabled={overall.answered === 0}
                  onClick={reset}
                >
                  Start over
                </button>
              </div>
            </div>
          </div>

          {MODULES.map((m) => {
            const qs = QUESTIONS.filter((q) => q.module === m.id);
            const shown = qs.filter(visible);
            const s = byModule[m.id]!;
            return (
              <section key={m.id} id={`ws-${m.id}`}>
                <div className="ws-module-head">
                  <h2>{m.title}</h2>
                  <span className="sub">
                    {s.correct}/{s.total} correct
                  </span>
                </div>
                <p className="sub">{m.blurb}</p>
                {qs.map((q) => {
                  number++;
                  if (!visible(q)) return null;
                  return (
                    <QuestionCard
                      key={q.id}
                      q={q}
                      n={number}
                      answer={answers[q.id]}
                      onCheck={(sel) => setAnswers((a) => ({ ...a, [q.id]: sel }))}
                      onRetry={() =>
                        setAnswers((a) => {
                          const next = { ...a };
                          delete next[q.id];
                          return next;
                        })
                      }
                    />
                  );
                })}
                {shown.length === 0 && (
                  <p className="sub ws-none">
                    {filter === 'missed' ? 'Nothing missed here.' : 'All answered here.'}
                  </p>
                )}
              </section>
            );
          })}

          <section id="ws-results">
            <h2>Results</h2>
            {!done && (
              <p className="sub">
                {overall.total - overall.answered} question
                {overall.total - overall.answered === 1 ? '' : 's'} left. The breakdown so far:
              </p>
            )}
            {done && (
              <p className="lede">
                You scored <strong>{overall.correct}</strong> of {overall.total} ({pct(overall)}%).{' '}
                {verdict(pct(overall))}
              </p>
            )}
            <table className="ws-results">
              <thead>
                <tr>
                  <th>Module</th>
                  <th className="num">Correct</th>
                  <th className="num">Answered</th>
                  <th>Score</th>
                </tr>
              </thead>
              <tbody>
                {MODULES.map((m) => {
                  const s = byModule[m.id]!;
                  const p = Math.round((s.correct / s.total) * 100);
                  return (
                    <tr key={m.id}>
                      <td>
                        <a href={`#ws-${m.id}`} onClick={jump(`ws-${m.id}`)}>
                          {m.title}
                        </a>
                      </td>
                      <td className="num">{s.correct}</td>
                      <td className="num">
                        {s.answered}/{s.total}
                      </td>
                      <td>
                        <div className="ws-mini" aria-label={`${p}% of the module correct`}>
                          <span style={{ width: `${p}%` }} />
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </section>
        </article>
      </div>
    </>
  );
}

function verdict(p: number): string {
  if (p >= 90) return 'Excellent: you’re ready to build the step 6 features.';
  if (p >= 70) return 'Solid. Use "Retry missed" to close the gaps.';
  if (p >= 50)
    return 'A good start. Re-read the article sections linked from the questions you missed.';
  return 'Worth a second pass through the article, then try again.';
}

function QuestionCard({
  q,
  n,
  answer,
  onCheck,
  onRetry,
}: {
  q: Question;
  n: number;
  answer: string[] | undefined;
  onCheck: (selected: string[]) => void;
  onRetry: () => void;
}) {
  const [picked, setPicked] = useState<string[]>([]);
  const checked = answer !== undefined;
  const selection = checked ? answer : picked;
  const ok = checked && isCorrect(q, answer);
  const choices = choicesFor(q);
  const name = `q-${q.id}`;

  const toggle = (c: string) => {
    if (checked) return;
    if (!q.multi) setPicked([c]);
    else setPicked((p) => (p.includes(c) ? p.filter((x) => x !== c) : [...p, c]));
  };

  return (
    <div className={`ws-q${checked ? (ok ? ' ws-q-right' : ' ws-q-wrong') : ''}`}>
      <div className="ws-q-head">
        <span className="ws-q-num">Q{n}</span>
        {q.multi && <span className="badge">Select all that apply</span>}
      </div>
      <fieldset disabled={checked}>
        <legend className="ws-q-prompt">{q.prompt}</legend>
        {q.code && <pre className="ws-code">{q.code}</pre>}
        <div className="ws-choices">
          {choices.map((c) => {
            const isPicked = selection.includes(c);
            const isRight = q.right.includes(c);
            let state = '';
            if (checked) {
              if (isRight) state = isPicked ? ' right' : ' right missed';
              else if (isPicked) state = ' wrong';
            } else if (isPicked) state = ' picked';
            return (
              <label key={c} className={`ws-choice${state}`}>
                <input
                  type={q.multi ? 'checkbox' : 'radio'}
                  name={name}
                  checked={isPicked}
                  onChange={() => toggle(c)}
                />
                <span>{c}</span>
                {checked && isRight && (
                  <span className="ws-mark">
                    {isPicked ? '✓ Correct' : q.multi ? '✓ You missed this' : '✓ Right answer'}
                  </span>
                )}
                {checked && !isRight && isPicked && <span className="ws-mark">✗ Your pick</span>}
              </label>
            );
          })}
        </div>
      </fieldset>
      {!checked && (
        <div className="button-row">
          <button type="button" disabled={picked.length === 0} onClick={() => onCheck(picked)}>
            Check
          </button>
        </div>
      )}
      {checked && (
        <div className="ws-feedback" role="status">
          <strong>{ok ? 'Correct.' : 'Not quite.'}</strong> {q.explain}
          <div className="ws-feedback-actions">
            {q.see && (
              <Link to={`/docs/${ARTICLE_SLUG}#${q.see}`}>Review this in the article →</Link>
            )}
            <button
              type="button"
              className="link"
              onClick={() => {
                setPicked([]);
                onRetry();
              }}
            >
              Try again
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
