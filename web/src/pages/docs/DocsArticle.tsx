import { useEffect, type MouseEvent, type ReactNode } from 'react';
import { date } from '../../format.ts';
import { Link } from '../../router.tsx';
import { AiObservabilityArticle, SECTIONS as AI_SECTIONS } from './AiObservability.tsx';
import { ARTICLES, metaLine } from './articles.ts';
import { InternalBanner } from './parts.tsx';
import { WorkshopPage } from './Workshop.tsx';

const BODIES: Record<string, { body: ReactNode; sections: { id: string; title: string }[] }> = {
  'ai-observability-and-agents': { body: <AiObservabilityArticle />, sections: AI_SECTIONS },
};

export function DocsArticlePage({ slug }: { slug: string }) {
  const meta = ARTICLES.find((a) => a.slug === slug);
  const content = BODIES[slug];

  // Links like /docs/<slug>#rag (from the workshop) land on that section.
  useEffect(() => {
    const id = decodeURIComponent(window.location.hash.slice(1));
    if (id) document.getElementById(id)?.scrollIntoView({ block: 'start' });
  }, []);

  if (meta?.kind === 'workshop') return <WorkshopPage />;
  if (!meta || !content) {
    return (
      <div className="empty">
        <h1>Article not found</h1>
        <Link to="/docs">Back to documentation</Link>
      </div>
    );
  }

  const jump = (id: string) => (e: MouseEvent) => {
    e.preventDefault();
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <>
      <div className="crumbs">
        <Link to="/docs">Documentation</Link> / {meta.title}
      </div>
      <InternalBanner />
      <div className="doc-layout">
        <nav className="toc" aria-label="On this page">
          <div className="toc-title">On this page</div>
          {content.sections.map((s) => (
            <a key={s.id} href={`#${s.id}`} onClick={jump(s.id)}>
              {s.title}
            </a>
          ))}
        </nav>
        <article className="doc">
          <header className="doc-header">
            <div className="doc-tags">
              {meta.tags.map((t) => (
                <span key={t} className="badge">
                  {t}
                </span>
              ))}
            </div>
            <h1>{meta.title}</h1>
            <div className="sub">
              Updated {date(`${meta.updated}T00:00:00Z`)} · {metaLine(meta)}
            </div>
          </header>
          {content.body}
        </article>
      </div>
    </>
  );
}
