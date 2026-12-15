import { Link } from "react-router-dom";
import Card from "../components/ui/Card.jsx";
import StatPill from "../components/ui/StatPill.jsx";
import HealthRing from "../components/ui/HealthRing.jsx";
import EmptyState from "../components/ui/EmptyState.jsx";
import { ErrorNotice } from "../components/ui/Notice.jsx";
import ConnectionBadge from "../components/ui/ConnectionBadge.jsx";
import LabMap from "../components/twin/LabMap.jsx";
import AlertItem from "../components/alerts/AlertItem.jsx";
import RoleGate from "../components/layout/RoleGate.jsx";
import { useDashboard, useWorkstations } from "../hooks/useApi.js";
import { formatDateTime, formatPercent, timeAgo } from "../utils/format.js";
import { statusFromScoreKey } from "../utils/health.js";

export default function Dashboard() {
  const { data, loading, error } = useDashboard();
  const { data: workstations } = useWorkstations();
  const t = data?.totals;
  const v = (n) => (loading && !data ? "…" : (n ?? 0));

  return (
    <div className="space-y-6">
      <ErrorNotice error={error} />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatPill label="Registered" value={v(t?.registered)} hint="computers enrolled" />
        <StatPill
          label="Online"
          value={v(t?.online)}
          hint={t ? `${t.offline} offline · ${t.disconnected} disconnected${t.waiting ? ` · ${t.waiting} waiting` : ""}` : ""}
          tone="mint"
        />
        <StatPill
          label="Need attention"
          value={v(t?.needAttention)}
          hint="warning or critical health"
          tone={t?.needAttention ? "warn" : "default"}
        />
        <StatPill
          label="Critical alerts"
          value={v(t?.criticalAlerts)}
          hint={t ? `${t.openAlerts} open in total` : ""}
          tone={t?.criticalAlerts ? "warn" : "default"}
        />
      </div>

      <div className="grid lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-2" padded={false}>
          <div className="p-5 pb-0 flex items-center justify-between">
            <div>
              <h2 className="font-display font-semibold text-forest">Live lab twin</h2>
              <p className="text-sm text-forest/50">One icon per real computer, coloured by its reported health</p>
            </div>
            <Link to="/twin" className="text-sm text-teal-dark font-medium hover:underline shrink-0">
              Open full map
            </Link>
          </div>
          <div className="p-5">
            <LabMap workstations={workstations} compact />
          </div>
        </Card>

        <Card className="flex flex-col items-center justify-center text-center">
          <h2 className="font-display font-semibold text-forest mb-1">Overall lab health</h2>
          <p className="text-sm text-forest/50 mb-4">Average of the reporting computers</p>
          <HealthRing score={data?.labHealth ?? null} status={statusFromScoreKey(data?.labHealth)} size={120} strokeWidth={10} label="" />
          {data && data.labHealth === null && <p className="text-xs text-forest/45 mt-3">No computer has reported yet.</p>}
        </Card>
      </div>

      {data && t.registered === 0 && (
        <Card>
          <EmptyState
            title="No computers are being monitored yet"
            action={
              <RoleGate
                minimumRole="admin"
                fallback={<p className="text-sm text-forest/50">Ask an administrator to enroll the first computer.</p>}
              >
                <Link
                  to="/workstations?add=1"
                  className="inline-flex px-4 py-2.5 rounded-full text-sm font-medium bg-mint text-forest hover:bg-mint-dark"
                >
                  Add a computer
                </Link>
              </RoleGate>
            }
          >
            Install the LabTwin agent on a lab computer and it appears here with its real CPU, memory, disk and temperature readings.
          </EmptyState>
        </Card>
      )}

      <div className="grid lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-2" padded={false}>
          <div className="p-5 pb-3 flex items-center justify-between">
            <h2 className="font-display font-semibold text-forest">Latest system readings</h2>
            <Link to="/workstations" className="text-sm text-teal-dark font-medium hover:underline">
              See all
            </Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs uppercase tracking-wide text-forest/45">
                  <th className="px-5 py-2 font-medium">Computer</th>
                  <th className="px-3 py-2 font-medium">State</th>
                  <th className="px-3 py-2 font-medium">CPU</th>
                  <th className="px-3 py-2 font-medium">RAM</th>
                  <th className="px-3 py-2 font-medium">Disk</th>
                  <th className="px-3 py-2 font-medium">Temp</th>
                  <th className="px-5 py-2 font-medium">Reading</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-forest/5">
                {(data?.latestReadings || []).map((r) => (
                  <tr key={r.id}>
                    <td className="px-5 py-2.5">
                      <Link to={`/workstations/${r.id}`} className="font-medium text-forest hover:text-teal-dark">
                        {r.name}
                      </Link>
                    </td>
                    <td className="px-3 py-2.5">
                      <ConnectionBadge state={r.state} />
                    </td>
                    <td className="px-3 py-2.5 font-data text-forest/70">{formatPercent(r.cpu)}</td>
                    <td className="px-3 py-2.5 font-data text-forest/70">{formatPercent(r.ram)}</td>
                    <td className="px-3 py-2.5 font-data text-forest/70">{formatPercent(r.disk)}</td>
                    <td className="px-3 py-2.5 font-data text-forest/70">{r.tempC === null ? "n/a" : `${Math.round(r.tempC)}°C`}</td>
                    <td className="px-5 py-2.5 text-forest/45">{timeAgo(r.at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {data && data.latestReadings.length === 0 && (
              <p className="text-sm text-forest/50 py-8 text-center">No readings have been received yet.</p>
            )}
          </div>
        </Card>

        <Card padded={false}>
          <div className="p-5 pb-0 flex items-center justify-between">
            <h2 className="font-display font-semibold text-forest">Recent alerts</h2>
            <Link to="/alerts" className="text-sm text-teal-dark font-medium hover:underline">
              See all
            </Link>
          </div>
          <div className="px-5 divide-y divide-forest/5">
            {(data?.recentAlerts || []).length > 0 ? (
              data.recentAlerts.map((a) => <AlertItem key={a.id} alert={a} />)
            ) : (
              <p className="text-sm text-forest/50 py-6 text-center">Nothing needs attention right now.</p>
            )}
          </div>
        </Card>
      </div>

      <Card>
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="font-display font-semibold text-forest">Recent maintenance</h2>
            <p className="text-sm text-forest/50">{t ? `${t.scheduledMaintenance} visit(s) scheduled` : ""}</p>
          </div>
          <Link to="/maintenance" className="text-sm text-teal-dark font-medium hover:underline">
            Open maintenance
          </Link>
        </div>
        {(data?.recentMaintenance || []).length > 0 ? (
          <ul className="divide-y divide-forest/5">
            {data.recentMaintenance.map((m) => (
              <li key={m.id} className="py-3 flex justify-between gap-4 text-sm">
                <span>
                  <Link to={`/workstations/${m.workstationId}`} className="font-medium text-forest hover:text-teal-dark">
                    {m.workstationName}
                  </Link>{" "}
                  <span className="text-forest/55">— {m.title}</span>
                </span>
                <span className="text-forest/45 shrink-0">{formatDateTime(m.completedAt)}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-forest/50">No maintenance has been completed yet.</p>
        )}
      </Card>
    </div>
  );
}
