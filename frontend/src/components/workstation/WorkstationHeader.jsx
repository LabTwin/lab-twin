import Card from "../ui/Card.jsx";
import HealthRing from "../ui/HealthRing.jsx";
import SeverityTag from "../ui/SeverityTag.jsx";
import ConnectionBadge from "../ui/ConnectionBadge.jsx";
import DemoBadge from "../ui/DemoBadge.jsx";
import PcIcon from "../ui/PcIcon.jsx";
import Notice from "../ui/Notice.jsx";
import RoleGate from "../layout/RoleGate.jsx";
import AdminPanel from "./AdminPanel.jsx";
import { formatDateTime, timeAgo } from "../../utils/format.js";
import { CONNECTION_HELP } from "../../utils/status.js";

export default function WorkstationHeader({ workstation: w, onChanged }) {
  const state = w.connection.state;
  const needsAttention = ["warning", "critical"].includes(w.health.status);

  return (
    <Card>
      <div className="flex flex-col md:flex-row md:items-center gap-5">
        <PcIcon status={state === "online" ? w.health.status : null} size={84} animated={needsAttention} />
        <div className="flex-1 min-w-0">
          <p className="text-xs font-data text-forest/40">
            {w.id} {w.isDemo && <DemoBadge className="ml-1" />}
          </p>
          <h2 className="font-display text-2xl font-semibold text-forest truncate">{w.name}</h2>
          <p className="text-sm text-forest/55 mt-0.5">
            {w.hardware.hostname} · {w.hardware.os || "OS unknown"}
            {w.lab ? ` · ${w.lab}` : ""}
          </p>
          <div className="flex flex-wrap items-center gap-2 mt-3">
            <ConnectionBadge state={state} />
            {w.health.status && <SeverityTag level={w.health.status} />}
            <span className="text-xs text-forest/50">
              Last sync: {w.isDemo ? "—" : `${timeAgo(w.connection.lastSyncAt)} (${formatDateTime(w.connection.lastSyncAt)})`}
            </span>
          </div>
        </div>
        <HealthRing score={w.health.score} status={w.health.status} size={96} />
      </div>
      {w.health.reasons.length > 0 && (
        <p className="text-sm text-forest/60 mt-4">Why this score: {w.health.reasons.join("; ")}. (Rule-based, from active alerts.)</p>
      )}
      {state !== "online" && (
        <Notice tone={state === "disconnected" ? "warn" : "info"} className="mt-4">
          {CONNECTION_HELP[state]}
        </Notice>
      )}
      {w.agentError && (
        <Notice tone="warn" className="mt-3">
          Agent reported an error {timeAgo(w.agentError.lastAt)}: {w.agentError.code} — {w.agentError.message}
        </Notice>
      )}
      <RoleGate minimumRole="admin">
        <div className="mt-5">
          <AdminPanel workstation={w} onChanged={onChanged} />
        </div>
      </RoleGate>
    </Card>
  );
}
