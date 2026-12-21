import { PageHeader } from '../../components.tsx';
import { date } from '../../format.ts';
import { Link } from '../../router.tsx';
import { ARTICLES } from './articles.ts';
import { InternalBanner } from './parts.tsx';

export function DocsIndexPage() {
  return (
    <>
      <PageHeader title="Documentation" />
      <InternalBanner />
      <div className="doc-list">
        {ARTICLES.map((a) => (
          <Link key={a.slug} to={`/docs/${a.slug}`} className="doc-card">
            <div className="doc-tags">
              {a.tags.map((t) => (
                <span key={t} className="badge">
                  {t}
                </span>
              ))}
            </div>
            <h2>{a.title}</h2>
            <p>{a.summary}</p>
            <div className="sub">
              Updated {date(`${a.updated}T00:00:00Z`)} · {a.readMinutes} min read
            </div>
          </Link>
        ))}
      </div>
    </>
  );
}
