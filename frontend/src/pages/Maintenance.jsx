import { useState } from "react";
import Card from "../components/ui/Card.jsx";
import Button from "../components/ui/Button.jsx";
import Segmented from "../components/ui/Segmented.jsx";
import EmptyState from "../components/ui/EmptyState.jsx";
import { ErrorNotice } from "../components/ui/Notice.jsx";
import StatPill from "../components/ui/StatPill.jsx";
import MaintenanceRow from "../components/workstation/MaintenanceRow.jsx";
import { ScheduleDialog } from "../components/workstation/MaintenanceDialogs.jsx";
import RoleGate from "../components/layout/RoleGate.jsx";
import { useMaintenance, useWorkstations } from "../hooks/useApi.js";

const TABS = [
  { key: "recommended", label: "Recommendations" },
  { key: "scheduled", label: "Scheduled" },
  { key: "completed", label: "Completed" },
  { key: "all", label: "Full history" }
];

const EMPTY = {
  recommended: "No recommendations. They appear automatically when a rule-based alert suggests an action.",
  scheduled: "Nothing is scheduled.",
  completed: "No maintenance has been completed yet.",
  all: "No maintenance records yet."
};

export default function Maintenance() {
  const [tab, setTab] = useState("recommended");
  const [creating, setCreating] = useState(false);
  const { data: items, error, refetch } = useMaintenance({ limit: 500 });
  const { data: workstations } = useWorkstations();

  const count = (...s) => items.filter((m) => s.includes(m.status)).length;
  const visible = items.filter((m) => {
    if (tab === "recommended") return m.status === "recommended";
    if (tab === "scheduled") return ["scheduled", "in_progress"].includes(m.status);
    if (tab === "completed") return m.status === "completed";
    return true;
  });
  const sorted = [...visible].sort((a, b) => (tab === "scheduled" ? new Date(a.scheduledFor) - new Date(b.scheduledFor) : 0));

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-3 gap-4">
        <StatPill
          label="Recommended"
          value={count("recommended")}
          tone={count("recommended") ? "warn" : "default"}
          hint="from rule-based alerts"
        />
        <StatPill label="Scheduled" value={count("scheduled", "in_progress")} />
        <StatPill label="Completed" value={count("completed")} tone="mint" />
      </div>
      <div className="flex flex-col sm:flex-row gap-3 sm:items-center sm:justify-between">
        <Segmented options={TABS} value={tab} onChange={setTab} />
        <RoleGate minimumRole="technician">
          <Button variant="accent" onClick={() => setCreating(true)} disabled={workstations.length === 0}>
            New task
          </Button>
        </RoleGate>
      </div>
      <ErrorNotice error={error} />
      <Card>
        {sorted.length === 0 ? (
          <EmptyState title="Nothing here">{EMPTY[tab]}</EmptyState>
        ) : (
          <div className="divide-y divide-forest/5">
            {sorted.map((m) => (
              <MaintenanceRow key={m.id} item={m} onChanged={refetch} />
            ))}
          </div>
        )}
      </Card>
      {creating && (
        <ScheduleDialog
          workstations={workstations}
          onClose={() => setCreating(false)}
          onSaved={() => {
            setCreating(false);
            refetch();
          }}
        />
      )}
    </div>
  );
}
