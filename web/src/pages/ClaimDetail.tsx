import { useState } from 'react';
import { api, useGet } from '../api.ts';
import { ErrorBox, Loading, NetworkBadge, PageHeader, Stat, StatusBadge } from '../components.tsx';
import { date, dateTime, label, money } from '../format.ts';
import { Link } from '../router.tsx';
import type { ClaimDetail, ClaimEvent, ClaimStatus } from '../types.ts';

type Action = 'review' | 'adjudicate' | 'deny' | 'pay';

// Which actions each status allows; mirrors src/domain/claimStatus.ts.
const ACTIONS: Record<ClaimStatus, Action[]> = {
  SUBMITTED: ['review', 'deny'],
  IN_REVIEW: ['adjudicate', 'deny'],
  APPROVED: ['pay'],
  DENIED: [],
  PAID: [],
};

const ACTION_LABEL: Record<Action, string> = {
  review: 'Start review',
  adjudicate: 'Adjudicate',
  deny: 'Deny',
  pay: 'Mark paid',
};

export function ClaimDetailPage({ id, actor }: { id: string; actor: string }) {
  const claim = useGet<ClaimDetail>(`/claims/${id}`);
  const events = useGet<ClaimEvent[]>(`/claims/${id}/events`);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState<Action>();
  const [actionError, setActionError] = useState<Error>();

  async function run(action: Action) {
    if (action === 'deny' && !window.confirm('Deny this claim? This cannot be undone.')) return;
    setBusy(action);
    setActionError(undefined);
    try {
      const updated = await api.post<ClaimDetail>(`/claims/${id}/${action}`, {
        actor,
        note: note.trim() || undefined,
      });
      claim.setData(updated);
      setNote('');
    } catch (e) {
      setActionError(e as Error);
      claim.reload(); // someone else may have moved it; show the current status
    } finally {
      setBusy(undefined);
      events.reload();
    }
  }

  const c = claim.data;
  if (claim.error) return <ErrorBox error={claim.error} />;
  if (!c) return <Loading when />;

  const actions = ACTIONS[c.status];
  const adjudicated = c.totalAllowedCents !== null;

  return (
    <>
      <div className="crumbs">
        <Link to="/">Claims</Link> / <span className="mono">{c.claimNumber}</span>
      </div>
      <PageHeader
        title={
          <>
            <span className="mono">{c.claimNumber}</span> <StatusBadge status={c.status} />
          </>
        }
      />

      <div className="grid-2">
        <section className="card">
          <dl className="facts">
            <dt>Member</dt>
            <dd>
              <Link to={`/members/${c.member.id}`}>
                {c.member.firstName} {c.member.lastName}
              </Link>{' '}
              <span className="mono sub">{c.member.memberNumber}</span>
            </dd>
            <dt>Provider</dt>
            <dd>
              {c.provider.name} <NetworkBadge inNetwork={c.provider.inNetwork} />
              <div className="sub mono">NPI {c.provider.npi}</div>
            </dd>
            <dt>Service date</dt>
            <dd>{date(c.serviceDate)}</dd>
            <dt>Submitted</dt>
            <dd>{dateTime(c.submittedAt)}</dd>
            {c.denialReason && (
              <>
                <dt>Denial reason</dt>
                <dd className="text-denied">{label(c.denialReason)}</dd>
              </>
            )}
          </dl>
        </section>

        <section className="card">
          <h2>Actions</h2>
          {actions.length === 0 ? (
            <p className="muted">
              This claim is {label(c.status).toLowerCase()}. No further actions are possible.
            </p>
          ) : (
            <>
              <label className="field">
                <span>Note (optional, saved to the audit trail)</span>
                <textarea
                  rows={2}
                  maxLength={1000}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                />
              </label>
              <div className="button-row">
                {actions.map((a) => (
                  <button
                    key={a}
                    className={a === 'deny' ? 'danger' : undefined}
                    disabled={busy !== undefined}
                    onClick={() => void run(a)}
                  >
                    {busy === a ? 'Working…' : ACTION_LABEL[a]}
                  </button>
                ))}
              </div>
              <p className="sub">
                Acting as <strong>{actor}</strong>
              </p>
            </>
          )}
          <ErrorBox error={actionError} />
        </section>
      </div>

      <div className="stats">
        <Stat label="Billed" value={money(c.totalBilledCents)} />
        <Stat label="Allowed" value={money(c.totalAllowedCents)} />
        <Stat label="Plan pays" value={money(c.totalPlanPaysCents)} tone="good" />
        <Stat label="Member owes" value={money(c.totalMemberOwesCents)} />
      </div>

      <section className="card">
        <h2>Lines</h2>
        {!adjudicated && (
          <p className="muted">The breakdown is filled in when the claim is adjudicated.</p>
        )}
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>#</th>
                <th>Procedure</th>
                <th>Diagnoses</th>
                <th className="num">Units</th>
                <th className="num">Billed</th>
                <th className="num">Allowed</th>
                <th className="num">Deductible</th>
                <th className="num">Coinsurance</th>
                <th className="num">Plan pays</th>
                <th className="num">Member owes</th>
              </tr>
            </thead>
            <tbody>
              {c.lines.map((l) => (
                <tr key={l.id} className={l.denialReason ? 'row-denied' : undefined}>
                  <td>{l.lineNumber}</td>
                  <td>
                    <span className="mono">{l.procedureCode}</span>
                    {l.denialReason && (
                      <div className="sub text-denied">{label(l.denialReason)}</div>
                    )}
                  </td>
                  <td className="mono">{l.diagnosisCodes.join(', ')}</td>
                  <td className="num">{l.units}</td>
                  <td className="num">{money(l.billedCents)}</td>
                  <td className="num">{money(l.allowedCents)}</td>
                  <td className="num">{money(l.deductibleCents)}</td>
                  <td className="num">{money(l.coinsuranceCents)}</td>
                  <td className="num">{money(l.planPaysCents)}</td>
                  <td className="num">{money(l.memberOwesCents)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card">
        <h2>Audit trail</h2>
        <ErrorBox error={events.error} />
        <ol className="timeline">
          {events.data?.map((e) => (
            <li key={e.id}>
              <div>
                {e.fromStatus ? (
                  <>
                    <StatusBadge status={e.fromStatus} /> → <StatusBadge status={e.toStatus} />
                  </>
                ) : (
                  <StatusBadge status={e.toStatus} />
                )}{' '}
                by <strong>{e.actor}</strong>
              </div>
              <div className="sub">{dateTime(e.createdAt)}</div>
              {e.note && <blockquote>{e.note}</blockquote>}
            </li>
          ))}
        </ol>
      </section>
    </>
  );
}
