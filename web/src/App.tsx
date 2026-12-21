import { useActor } from './actor.ts';
import { Link, match, usePath } from './router.tsx';
import { ClaimDetailPage } from './pages/ClaimDetail.tsx';
import { ClaimsPage } from './pages/Claims.tsx';
import { DocsArticlePage } from './pages/docs/DocsArticle.tsx';
import { DocsIndexPage } from './pages/docs/DocsIndex.tsx';
import { MemberDetailPage } from './pages/MemberDetail.tsx';
import { MembersPage } from './pages/Members.tsx';
import { NewClaimPage } from './pages/NewClaim.tsx';
import { ReferencePage } from './pages/Reference.tsx';

const NAV = [
  { to: '/', label: 'Claims', section: '/claims' },
  { to: '/members', label: 'Members', section: '/members' },
  { to: '/reference', label: 'Plans & providers', section: '/reference' },
];

function route(path: string, actor: string) {
  let p;
  if (path === '/' || path === '/claims') return <ClaimsPage />;
  if (match('/claims/new', path)) return <NewClaimPage actor={actor} />;
  if ((p = match('/claims/:id', path)))
    return <ClaimDetailPage key={p.id} id={p.id!} actor={actor} />;
  if (match('/members', path)) return <MembersPage />;
  if ((p = match('/members/:id', path))) return <MemberDetailPage key={p.id} id={p.id!} />;
  if (match('/reference', path)) return <ReferencePage />;
  if (match('/docs', path)) return <DocsIndexPage />;
  if ((p = match('/docs/:slug', path))) return <DocsArticlePage key={p.slug} slug={p.slug!} />;
  return (
    <div className="empty">
      <h1>Page not found</h1>
      <Link to="/">Back to claims</Link>
    </div>
  );
}

export function App() {
  const path = usePath();
  const [actor, setActor] = useActor();
  const section = path === '/' ? '/claims' : '/' + (path.split('/')[1] ?? '');

  return (
    <div className="shell">
      <header className="topbar">
        <Link to="/" className="brand">
          Claims console
        </Link>
        <nav>
          {NAV.map((n) => (
            <Link key={n.to} to={n.to} className={section === n.section ? 'active' : undefined}>
              {n.label}
            </Link>
          ))}
          <span className="nav-sep" aria-hidden="true" />
          <Link to="/docs" className={section === '/docs' ? 'active' : undefined}>
            Documentation <span className="internal-tag">Internal</span>
          </Link>
        </nav>
        <label className="actor">
          <span>Acting as</span>
          <input
            value={actor}
            onChange={(e) => setActor(e.target.value)}
            onBlur={(e) => e.target.value.trim() || setActor('adjuster')}
            maxLength={100}
            spellCheck={false}
          />
        </label>
      </header>
      <main>{route(path, actor.trim() || 'adjuster')}</main>
      <footer className="footer">Synthetic data only. Never enter real patient information.</footer>
    </div>
  );
}
