import { useState } from 'react';
import { useGet } from '../api.ts';
import { ErrorBox, Loading, PageHeader } from '../components.tsx';
import { date } from '../format.ts';
import { Link, navigate } from '../router.tsx';
import type { Member } from '../types.ts';

export function MembersPage() {
  const members = useGet<Member[]>('/members');
  const [q, setQ] = useState('');
  const needle = q.trim().toLowerCase();
  const shown = members.data?.filter((m) =>
    `${m.firstName} ${m.lastName} ${m.memberNumber}`.toLowerCase().includes(needle),
  );

  return (
    <>
      <PageHeader title="Members">
        <input
          type="search"
          placeholder="Filter by name or number"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          aria-label="Filter members"
        />
      </PageHeader>
      <ErrorBox error={members.error} />
      <Loading when={members.loading}>
        <div className="table-wrap">
          <table className="clickable">
            <thead>
              <tr>
                <th>Member number</th>
                <th>Name</th>
                <th>Date of birth</th>
              </tr>
            </thead>
            <tbody>
              {shown?.map((m) => (
                <tr key={m.id} onClick={() => navigate(`/members/${m.id}`)}>
                  <td>
                    <Link
                      to={`/members/${m.id}`}
                      className="mono"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {m.memberNumber}
                    </Link>
                  </td>
                  <td>
                    {m.lastName}, {m.firstName}
                  </td>
                  <td>{date(m.dateOfBirth)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {shown?.length === 0 && <p className="muted">No members match.</p>}
      </Loading>
    </>
  );
}
