import type { ReactNode } from 'react';
import { ApiError } from './api.ts';
import { label } from './format.ts';
import type { ClaimStatus } from './types.ts';

export function StatusBadge({ status }: { status: ClaimStatus }) {
  return <span className={`badge status-${status.toLowerCase()}`}>{label(status)}</span>;
}

export function NetworkBadge({ inNetwork }: { inNetwork: boolean }) {
  return (
    <span className={`badge ${inNetwork ? 'net-in' : 'net-out'}`}>
      {inNetwork ? 'In network' : 'Out of network'}
    </span>
  );
}

export function ErrorBox({ error }: { error: Error | undefined }) {
  if (!error) return null;
  const details = error instanceof ApiError ? error.details : [];
  const unreachable = error instanceof TypeError; // fetch() failed: the API isn't running
  return (
    <div className="error" role="alert">
      <strong>{unreachable ? 'Cannot reach the API.' : error.message}</strong>
      {unreachable && <span> Is the server running on port 3000?</span>}
      {details.length > 0 && (
        <ul>
          {details.map((d) => (
            <li key={d}>{d}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function Loading({ when, children }: { when: boolean; children?: ReactNode }) {
  return when ? <p className="muted">Loading…</p> : <>{children}</>;
}

export function PageHeader({ title, children }: { title: ReactNode; children?: ReactNode }) {
  return (
    <div className="page-header">
      <h1>{title}</h1>
      <div className="page-actions">{children}</div>
    </div>
  );
}

export function Stat({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return (
    <div className={`stat ${tone ?? ''}`}>
      <div className="stat-label">{label}</div>
      <div className="stat-value">{value}</div>
    </div>
  );
}

/** A labelled progress bar, e.g. deductible met so far against the plan's deductible. */
export function Meter({
  label,
  used,
  max,
  text,
}: {
  label: string;
  used: number;
  max: number;
  text: string;
}) {
  const pct = max > 0 ? Math.min(100, (used / max) * 100) : 0;
  return (
    <div className="meter">
      <div className="meter-head">
        <span>{label}</span>
        <span className="num">{text}</span>
      </div>
      <div
        className="meter-track"
        role="progressbar"
        aria-valuenow={Math.round(pct)}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={label}
      >
        <div className="meter-fill" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}
