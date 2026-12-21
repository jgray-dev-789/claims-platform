import { useGet } from '../api.ts';
import { ErrorBox, Loading, Meter, NetworkBadge, PageHeader, StatusBadge } from '../components.tsx';
import { date, money, percent } from '../format.ts';
import { Link, navigate } from '../router.tsx';
import type { Claim, MemberDetail } from '../types.ts';

export function MemberDetailPage({ id }: { id: string }) {
  const member = useGet<MemberDetail>(`/members/${id}`);
  const claims = useGet<Claim[]>(`/claims?memberId=${id}&limit=100`);

  const m = member.data;
  if (member.error) return <ErrorBox error={member.error} />;
  if (!m) return <Loading when />;

  const year = new Date().getUTCFullYear();
  const today = new Date().toISOString().slice(0, 10);
  const active = m.enrollments.find(
    (e) => e.startDate.slice(0, 10) <= today && (!e.endDate || e.endDate.slice(0, 10) >= today),
  );
  const acc = m.accumulators.find((a) => a.planYear === year);

  return (
    <>
      <div className="crumbs">
        <Link to="/members">Members</Link> / <span className="mono">{m.memberNumber}</span>
      </div>
      <PageHeader title={`${m.firstName} ${m.lastName}`}>
        <Link to={`/claims/new?member=${m.id}`} className="button">
          New claim
        </Link>
      </PageHeader>

      <div className="grid-2">
        <section className="card">
          <dl className="facts">
            <dt>Member number</dt>
            <dd className="mono">{m.memberNumber}</dd>
            <dt>Date of birth</dt>
            <dd>{date(m.dateOfBirth)}</dd>
            <dt>Current plan</dt>
            <dd>
              {active ? active.plan.name : <span className="text-denied">No active coverage</span>}
            </dd>
          </dl>
        </section>
        <section className="card">
          <h2>{year} spending</h2>
          {active ? (
            <>
              <Meter
                label="Deductible"
                used={acc?.deductibleMetCents ?? 0}
                max={active.plan.deductibleCents}
                text={`${money(acc?.deductibleMetCents ?? 0)} of ${money(active.plan.deductibleCents)}`}
              />
              <Meter
                label="Out-of-pocket max"
                used={acc?.outOfPocketMetCents ?? 0}
                max={active.plan.outOfPocketMaxCents}
                text={`${money(acc?.outOfPocketMetCents ?? 0)} of ${money(active.plan.outOfPocketMaxCents)}`}
              />
            </>
          ) : (
            <p className="muted">No active plan to measure against.</p>
          )}
        </section>
      </div>

      <section className="card">
        <h2>Enrollments</h2>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Plan</th>
                <th>From</th>
                <th>To</th>
                <th className="num">Deductible</th>
                <th className="num">Out-of-pocket max</th>
                <th className="num">Coinsurance (in / out)</th>
              </tr>
            </thead>
            <tbody>
              {m.enrollments.map((e) => (
                <tr key={e.id}>
                  <td>{e.plan.name}</td>
                  <td>{date(e.startDate)}</td>
                  <td>{e.endDate ? date(e.endDate) : 'Ongoing'}</td>
                  <td className="num">{money(e.plan.deductibleCents)}</td>
                  <td className="num">{money(e.plan.outOfPocketMaxCents)}</td>
                  <td className="num">
                    {percent(e.plan.inNetworkCoinsuranceBps)} /{' '}
                    {percent(e.plan.outNetworkCoinsuranceBps)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card">
        <h2>Claims</h2>
        <ErrorBox error={claims.error} />
        <Loading when={claims.loading}>
          {claims.data?.length === 0 ? (
            <p className="muted">No claims yet.</p>
          ) : (
            <div className="table-wrap">
              <table className="clickable">
                <thead>
                  <tr>
                    <th>Claim</th>
                    <th>Provider</th>
                    <th>Service date</th>
                    <th className="num">Billed</th>
                    <th className="num">Member owes</th>
                    <th>Status</th>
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
                        {c.provider.name} <NetworkBadge inNetwork={c.provider.inNetwork} />
                      </td>
                      <td>{date(c.serviceDate)}</td>
                      <td className="num">{money(c.totalBilledCents)}</td>
                      <td className="num">{money(c.totalMemberOwesCents)}</td>
                      <td>
                        <StatusBadge status={c.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Loading>
      </section>
    </>
  );
}
