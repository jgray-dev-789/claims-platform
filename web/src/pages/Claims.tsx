import { useState } from 'react';
import { useGet } from '../api.ts';
import { ErrorBox, Loading, NetworkBadge, PageHeader, StatusBadge } from '../components.tsx';
import { date, dateTime, label, money } from '../format.ts';
import { Link, navigate } from '../router.tsx';
import { STATUSES, type Claim, type ClaimStatus } from '../types.ts';

const TABS = ['ALL', ...STATUSES] as const;

export function ClaimsPage() {
  const [tab, setTab] = useState<ClaimStatus | 'ALL'>(
    () => (sessionStorage.getItem('claims-console.tab') as ClaimStatus | 'ALL' | null) ?? 'ALL',
  );
  const choose = (t: ClaimStatus | 'ALL') => {
    sessionStorage.setItem('claims-console.tab', t);
    setTab(t);
  };
  const query = tab === 'ALL' ? '' : `&status=${tab}`;
  const claims = useGet<Claim[]>(`/claims?limit=100${query}`);

  return (
    <>
      <PageHeader title="Claims">
        <button className="secondary" onClick={claims.reload} disabled={claims.loading}>
          Refresh
        </button>
        <Link to="/claims/new" className="button">
          New claim
        </Link>
      </PageHeader>

      <div className="tabs" role="tablist">
        {TABS.map((t) => (
          <button
            key={t}
            role="tab"
            aria-selected={tab === t}
            className={tab === t ? 'tab active' : 'tab'}
            onClick={() => choose(t)}
          >
            {t === 'ALL' ? 'All' : label(t)}
          </button>
        ))}
      </div>

      <ErrorBox error={claims.error} />
      <Loading when={claims.loading && !claims.data}>
        {claims.data?.length === 0 ? (
          <div className="empty">
            <p>No {tab === 'ALL' ? '' : label(tab).toLowerCase() + ' '}claims.</p>
            {tab === 'ALL' && <Link to="/claims/new">Submit the first one</Link>}
          </div>
        ) : (
          <div className="table-wrap">
            <table className="clickable">
              <thead>
                <tr>
                  <th>Claim</th>
                  <th>Member</th>
                  <th>Provider</th>
                  <th>Service date</th>
                  <th className="num">Billed</th>
                  <th className="num">Plan pays</th>
                  <th>Status</th>
                  <th>Submitted</th>
                </tr>
              </thead>
              <tbody>
                {claims.data?.map((c) => (
                  <tr key={c.id} onClick={() => navigate(`/claims/${c.id}`)}>
                    <td>
                      <Link
                        to={`/claims/${c.id}`}
                        className="mono"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {c.claimNumber}
                      </Link>
                    </td>
                    <td>
                      {c.member.firstName} {c.member.lastName}
                      <div className="sub mono">{c.member.memberNumber}</div>
                    </td>
                    <td>
                      {c.provider.name}
                      <div className="sub">
                        <NetworkBadge inNetwork={c.provider.inNetwork} />
                      </div>
                    </td>
                    <td>{date(c.serviceDate)}</td>
                    <td className="num">{money(c.totalBilledCents)}</td>
                    <td className="num">{money(c.totalPlanPaysCents)}</td>
                    <td>
                      <StatusBadge status={c.status} />
                    </td>
                    <td className="sub">{dateTime(c.submittedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Loading>
      {claims.data?.length === 100 && <p className="muted">Showing the 100 most recent.</p>}
    </>
  );
}
