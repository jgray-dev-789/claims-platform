import { useGet } from '../api.ts';
import { ErrorBox, Loading, NetworkBadge, PageHeader } from '../components.tsx';
import { money, percent } from '../format.ts';
import type { Plan, Procedure, ProviderRef } from '../types.ts';

export function ReferencePage() {
  const plans = useGet<Plan[]>('/plans');
  const providers = useGet<ProviderRef[]>('/providers');
  const procedures = useGet<Procedure[]>('/procedures');

  return (
    <>
      <PageHeader title="Plans & providers" />

      <section className="card">
        <h2>Plans</h2>
        <ErrorBox error={plans.error} />
        <Loading when={plans.loading}>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Code</th>
                  <th>Name</th>
                  <th className="num">Deductible</th>
                  <th className="num">Out-of-pocket max</th>
                  <th className="num">Coinsurance in network</th>
                  <th className="num">Coinsurance out of network</th>
                </tr>
              </thead>
              <tbody>
                {plans.data?.map((p) => (
                  <tr key={p.id}>
                    <td className="mono">{p.code}</td>
                    <td>{p.name}</td>
                    <td className="num">{money(p.deductibleCents)}</td>
                    <td className="num">{money(p.outOfPocketMaxCents)}</td>
                    <td className="num">{percent(p.inNetworkCoinsuranceBps)}</td>
                    <td className="num">{percent(p.outNetworkCoinsuranceBps)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Loading>
      </section>

      <div className="grid-2">
        <section className="card">
          <h2>Providers</h2>
          <ErrorBox error={providers.error} />
          <Loading when={providers.loading}>
            <table>
              <thead>
                <tr>
                  <th>Name</th>
                  <th>NPI</th>
                  <th>Network</th>
                </tr>
              </thead>
              <tbody>
                {providers.data?.map((p) => (
                  <tr key={p.id}>
                    <td>{p.name}</td>
                    <td className="mono">{p.npi}</td>
                    <td>
                      <NetworkBadge inNetwork={p.inNetwork} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Loading>
        </section>

        <section className="card">
          <h2>Fee schedule</h2>
          <p className="sub">Procedure codes not listed here are not covered.</p>
          <ErrorBox error={procedures.error} />
          <Loading when={procedures.loading}>
            <table>
              <thead>
                <tr>
                  <th>CPT</th>
                  <th>Description</th>
                  <th className="num">Allowed / unit</th>
                </tr>
              </thead>
              <tbody>
                {procedures.data?.map((p) => (
                  <tr key={p.code}>
                    <td className="mono">{p.code}</td>
                    <td>{p.description}</td>
                    <td className="num">{money(p.allowedCents)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Loading>
        </section>
      </div>
    </>
  );
}
