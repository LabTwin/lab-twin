import { Link } from "react-router-dom";
import HealthRing from "../ui/HealthRing.jsx";
import SeverityTag from "../ui/SeverityTag.jsx";
import ConnectionBadge from "../ui/ConnectionBadge.jsx";
import DemoBadge from "../ui/DemoBadge.jsx";
import { formatPercent, timeAgo } from "../../utils/format.js";

function Reading({ label, value }) {
  return (
    <div>
      <p className="text-[11px] text-forest/45">{label}</p>
      <p className="text-sm font-medium text-forest font-data">{value}</p>
    </div>
  );
}

export default function WorkstationCard({ workstation: w }) {
  const latest = w.latest;
  const temp = latest?.temperature?.status === "available" ? `${Math.round(latest.temperature.maxC)}°C` : "n/a";
  return (
    <Link
      to={`/workstations/${w.id}`}
      className="bg-cream-soft border border-forest/5 rounded-xl2 p-5 shadow-card hover:shadow-soft hover:-translate-y-0.5 transition-all duration-200 flex flex-col gap-4"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-data text-forest/40">
            {w.id} {w.isDemo && <DemoBadge className="ml-1" />}
          </p>
          <h3 className="font-display font-semibold text-forest mt-1 truncate">{w.name}</h3>
          <p className="text-xs text-forest/50 mt-0.5 truncate">
            {w.hardware.hostname || "—"} · {w.hardware.os || "OS unknown"}
          </p>
        </div>
        <HealthRing score={w.health.score} status={w.health.status} size={56} strokeWidth={5} label="" />
      </div>

      <div className="flex items-center gap-2 flex-wrap">
        {w.health.status && <SeverityTag level={w.health.status} />}
        <ConnectionBadge state={w.connection.state} />
      </div>

      {latest ? (
        <div className="grid grid-cols-4 gap-2">
          <Reading label="CPU" value={formatPercent(latest.cpu?.percent)} />
          <Reading label="RAM" value={formatPercent(latest.ram?.percent)} />
          <Reading label="Disk" value={formatPercent(latest.disk?.percent)} />
          <Reading label="Temp" value={temp} />
        </div>
      ) : (
        <p className="text-xs text-forest/45">Waiting for the first report from this computer.</p>
      )}

      <span className="text-xs text-forest/45 -mt-2">Last sync {w.isDemo ? "—" : timeAgo(w.connection.lastSyncAt)}</span>
    </Link>
  );
}
