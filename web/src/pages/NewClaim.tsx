import { useState, type FormEvent } from 'react';
import { api, useGet } from '../api.ts';
import { ErrorBox, Loading, PageHeader } from '../components.tsx';
import { money, parseCodes, parseDollars } from '../format.ts';
import { Link, navigate } from '../router.tsx';
import type { ClaimDetail, Member, Procedure, ProviderRef } from '../types.ts';

interface LineDraft {
  key: number;
  procedureCode: string;
  diagnosisCodes: string;
  units: string;
  billed: string;
}

let nextKey = 1;
const blankLine = (): LineDraft => ({
  key: nextKey++,
  procedureCode: '',
  diagnosisCodes: '',
  units: '1',
  billed: '',
});

export function NewClaimPage({ actor }: { actor: string }) {
  const members = useGet<Member[]>('/members');
  const providers = useGet<ProviderRef[]>('/providers');
  const procedures = useGet<Procedure[]>('/procedures');

  const [memberId, setMemberId] = useState(
    () => new URLSearchParams(window.location.search).get('member') ?? '',
  );
  const [providerId, setProviderId] = useState('');
  const [serviceDate, setServiceDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [lines, setLines] = useState<LineDraft[]>(() => [blankLine()]);
  const [problems, setProblems] = useState<string[]>([]);
  const [error, setError] = useState<Error>();
  const [saving, setSaving] = useState(false);

  const fees = new Map(procedures.data?.map((p) => [p.code, p]));
  const update = (key: number, patch: Partial<LineDraft>) =>
    setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));

  async function submit(e: FormEvent) {
    e.preventDefault();
    const found: string[] = [];
    if (!memberId) found.push('Choose a member.');
    if (!providerId) found.push('Choose a provider.');
    const body = lines.map((l, i) => {
      const billedCents = parseDollars(l.billed);
      const units = Number(l.units);
      if (!l.procedureCode.trim()) found.push(`Line ${i + 1}: enter a procedure code.`);
      if (parseCodes(l.diagnosisCodes).length === 0)
        found.push(`Line ${i + 1}: enter at least one diagnosis code.`);
      if (!Number.isInteger(units) || units < 1)
        found.push(`Line ${i + 1}: units must be 1 or more.`);
      if (billedCents === null) found.push(`Line ${i + 1}: enter the billed amount, e.g. 125.00.`);
      return {
        procedureCode: l.procedureCode.trim().toUpperCase(),
        diagnosisCodes: parseCodes(l.diagnosisCodes),
        units,
        billedCents: billedCents ?? 0,
      };
    });
    setProblems(found);
    setError(undefined);
    if (found.length > 0) return;

    setSaving(true);
    try {
      const claim = await api.post<ClaimDetail>(
        '/claims',
        { memberId, providerId, serviceDate, lines: body },
        actor,
      );
      navigate(`/claims/${claim.id}`);
    } catch (err) {
      setError(err as Error);
      setSaving(false);
    }
  }

  const loading = members.loading || providers.loading || procedures.loading;
  const loadError = members.error ?? providers.error ?? procedures.error;

  return (
    <>
      <div className="crumbs">
        <Link to="/">Claims</Link> / New
      </div>
      <PageHeader title="New claim" />
      <ErrorBox error={loadError} />
      <Loading when={loading}>
        <form className="card form" onSubmit={(e) => void submit(e)} noValidate>
          <div className="grid-3">
            <label className="field">
              <span>Member</span>
              <select value={memberId} onChange={(e) => setMemberId(e.target.value)}>
                <option value="">Choose…</option>
                {members.data?.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.lastName}, {m.firstName} ({m.memberNumber})
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Provider</span>
              <select value={providerId} onChange={(e) => setProviderId(e.target.value)}>
                <option value="">Choose…</option>
                {providers.data?.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.inNetwork ? 'in network' : 'out of network'})
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Service date</span>
              <input
                type="date"
                value={serviceDate}
                onChange={(e) => setServiceDate(e.target.value)}
              />
            </label>
          </div>

          <h2>Lines</h2>
          <datalist id="procedures">
            {procedures.data?.map((p) => (
              <option key={p.code} value={p.code}>
                {p.description}
              </option>
            ))}
          </datalist>
          <div className="table-wrap">
            <table className="lines-editor">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Procedure (CPT)</th>
                  <th>Diagnoses (ICD-10)</th>
                  <th className="num">Units</th>
                  <th className="num">Billed ($)</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {lines.map((l, i) => {
                  const fee = fees.get(l.procedureCode.trim().toUpperCase());
                  return (
                    <tr key={l.key}>
                      <td>{i + 1}</td>
                      <td>
                        <input
                          list="procedures"
                          className="mono"
                          value={l.procedureCode}
                          onChange={(e) => update(l.key, { procedureCode: e.target.value })}
                          placeholder="99213"
                          aria-label={`Line ${i + 1} procedure code`}
                        />
                        <div className="sub">
                          {fee
                            ? `${fee.description} · fee schedule ${money(fee.allowedCents)}/unit`
                            : l.procedureCode.trim()
                              ? 'Not in the fee schedule: this line will be denied'
                              : ''}
                        </div>
                      </td>
                      <td>
                        <input
                          className="mono"
                          value={l.diagnosisCodes}
                          onChange={(e) => update(l.key, { diagnosisCodes: e.target.value })}
                          placeholder="J06.9, R05.9"
                          aria-label={`Line ${i + 1} diagnosis codes`}
                        />
                      </td>
                      <td className="num">
                        <input
                          type="number"
                          min={1}
                          max={999}
                          className="narrow"
                          value={l.units}
                          onChange={(e) => update(l.key, { units: e.target.value })}
                          aria-label={`Line ${i + 1} units`}
                        />
                      </td>
                      <td className="num">
                        <input
                          inputMode="decimal"
                          className="narrow num"
                          value={l.billed}
                          onChange={(e) => update(l.key, { billed: e.target.value })}
                          placeholder="0.00"
                          aria-label={`Line ${i + 1} billed amount`}
                        />
                      </td>
                      <td>
                        {lines.length > 1 && (
                          <button
                            type="button"
                            className="link"
                            onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))}
                          >
                            Remove
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <button
            type="button"
            className="secondary"
            onClick={() => setLines((ls) => [...ls, blankLine()])}
          >
            Add line
          </button>

          {problems.length > 0 && (
            <div className="error" role="alert">
              <ul>
                {problems.map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ul>
            </div>
          )}
          <ErrorBox error={error} />

          <div className="button-row end">
            <Link to="/" className="button secondary">
              Cancel
            </Link>
            <button type="submit" disabled={saving}>
              {saving ? 'Submitting…' : 'Submit claim'}
            </button>
          </div>
        </form>
      </Loading>
    </>
  );
}
