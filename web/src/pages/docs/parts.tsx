// Building blocks for documentation articles.
import type { ReactNode } from 'react';

export function InternalBanner() {
  return (
    <div className="internal-banner" role="note">
      <span className="lock" aria-hidden="true">
        🔒
      </span>
      <div>
        <strong>Internal documentation.</strong> For the team building and running the claims
        platform, not for members or providers. Access isn't enforced yet; that comes with login.
      </div>
    </div>
  );
}

export function Callout({
  tone = 'info',
  title,
  children,
}: {
  tone?: 'info' | 'warn' | 'tip';
  title: string;
  children: ReactNode;
}) {
  return (
    <aside className={`callout callout-${tone}`}>
      <strong>{title}</strong>
      <div>{children}</div>
    </aside>
  );
}

export type SpanKind = 'agent' | 'workflow' | 'task' | 'llm' | 'tool' | 'embedding' | 'retrieval';

export function Kind({ kind }: { kind: SpanKind }) {
  return <span className={`kind kind-${kind}`}>{kind === 'llm' ? 'LLM' : kind}</span>;
}

/** A horizontal step-by-step flow, e.g. the RAG pipeline. */
export function Flow({ steps }: { steps: { title: string; detail: string; kind?: SpanKind }[] }) {
  return (
    <ol className="flow">
      {steps.map((s) => (
        <li key={s.title}>
          {s.kind && <Kind kind={s.kind} />}
          <strong>{s.title}</strong>
          <span>{s.detail}</span>
        </li>
      ))}
    </ol>
  );
}

export interface TraceSpan {
  name: string;
  kind: SpanKind;
  depth: number;
  start: number; // seconds from trace start
  duration: number; // seconds
  note?: string;
}

/** A trace drawn as a waterfall: nesting on the left, timing bars on the right. */
export function TraceWaterfall({ spans, caption }: { spans: TraceSpan[]; caption: string }) {
  const total = Math.max(...spans.map((s) => s.start + s.duration));
  return (
    <figure className="waterfall">
      <div className="waterfall-rows" role="table" aria-label={caption}>
        <div className="waterfall-row waterfall-head" role="row">
          <span role="columnheader">Span</span>
          <span role="columnheader">Timeline (0 – {total.toFixed(1)}s)</span>
          <span role="columnheader" className="num">
            Duration
          </span>
        </div>
        {spans.map((s, i) => (
          <div className="waterfall-row" role="row" key={i}>
            <span
              role="cell"
              className="waterfall-name"
              style={{ paddingLeft: `${s.depth * 1.1}rem` }}
            >
              <Kind kind={s.kind} /> <span className="mono">{s.name}</span>
              {s.note && <span className="sub"> {s.note}</span>}
            </span>
            <span role="cell" className="waterfall-track">
              <span
                className={`waterfall-bar kind-${s.kind}`}
                style={{
                  left: `${(s.start / total) * 100}%`,
                  width: `max(3px, ${(s.duration / total) * 100}%)`,
                }}
              />
            </span>
            <span role="cell" className="num sub">
              {s.duration < 0.1
                ? `${Math.round(s.duration * 1000)}ms`
                : `${s.duration.toFixed(1)}s`}
            </span>
          </div>
        ))}
      </div>
      <figcaption>{caption}</figcaption>
    </figure>
  );
}
