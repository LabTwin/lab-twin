import { Link } from "react-router-dom";
import Card from "../components/ui/Card.jsx";
import HealthRing from "../components/ui/HealthRing.jsx";
import ConnectionBadge from "../components/ui/ConnectionBadge.jsx";
import SeverityTag from "../components/ui/SeverityTag.jsx";
import DemoBadge from "../components/ui/DemoBadge.jsx";
import PcIcon from "../components/ui/PcIcon.jsx";
import EmptyState from "../components/ui/EmptyState.jsx";
import { ErrorNotice } from "../components/ui/Notice.jsx";
import LabMap from "../components/twin/LabMap.jsx";
import { useWorkstations } from "../hooks/useApi.js";
import { useLocalPref } from "../hooks/useLocalPref.js";
import { formatPercent, timeAgo } from "../utils/format.js";

function Mini({ label, value }) {
  return (
    <div>
      <p className="text-[11px] text-forest/45">{label}</p>
      <p className="text-sm font-data text-forest">{value}</p>
    </div>
  );
}

export default function DigitalTwin() {
  const [showDemo] = useLocalPref("labtwin_show_demo", false);
  const { data: workstations, error } = useWorkstations(showDemo ? "include" : undefined);

  return (
    <div className="space-y-6">
      <ErrorNotice error={error} />
      <Card padded={false}>
        <div className="p-5 pb-0">
          <h2 className="font-display font-semibold text-forest">Lab floor, live</h2>
          <p className="text-sm text-forest/50">
            Every icon is a real computer reporting through its agent. Hover for a quick read, click to open its full profile.
          </p>
        </div>
        <div className="p-5">
          <LabMap workstations={workstations} />
        </div>
      </Card>

      {workstations.length === 0 ? (
        <Card>
          <EmptyState title="No computers yet">Enroll a computer from the Workstations page and its twin appears here.</EmptyState>
        </Card>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {workstations.map((w) => (
            <Link
              key={w.id}
              to={`/workstations/${w.id}`}
              className="bg-cream-soft border border-forest/5 rounded-xl2 p-5 shadow-card hover:shadow-soft transition-shadow flex gap-4"
            >
              <PcIcon
                status={w.connection.state === "online" ? w.health.status : null}
                size={64}
                animated={["warning", "critical"].includes(w.health.status)}
              />
              <div className="min-w-0 flex-1">
                <p className="text-xs font-data text-forest/40">
                  {w.id} {w.isDemo && <DemoBadge className="ml-1" />}
                </p>
                <p className="font-display font-semibold text-forest truncate">{w.hardware.hostname || w.name}</p>
                <p className="text-xs text-forest/50 truncate">{w.hardware.os || "OS unknown"}</p>
                <div className="flex flex-wrap gap-1.5 mt-2">
                  <ConnectionBadge state={w.connection.state} />
                  {w.health.status && <SeverityTag level={w.health.status} />}
                </div>
                {w.latest ? (
                  <div className="grid grid-cols-4 gap-2 mt-3">
                    <Mini label="CPU" value={formatPercent(w.latest.cpu?.percent)} />
                    <Mini label="RAM" value={formatPercent(w.latest.ram?.percent)} />
                    <Mini label="Disk" value={formatPercent(w.latest.disk?.percent)} />
                    <Mini
                      label="Temp"
                      value={w.latest.temperature?.status === "available" ? `${Math.round(w.latest.temperature.maxC)}°` : "n/a"}
                    />
                  </div>
                ) : (
                  <p className="text-xs text-forest/45 mt-3">Waiting for the first report.</p>
                )}
                <p className="text-[11px] text-forest/40 mt-2">Last sync: {w.isDemo ? "—" : timeAgo(w.connection.lastSyncAt)}</p>
              </div>
              <HealthRing score={w.health.score} status={w.health.status} size={48} strokeWidth={5} label="" />
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
