import { useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../../services/api.js";
import RoleGate from "../layout/RoleGate.jsx";
import Button from "../ui/Button.jsx";
import { ScheduleDialog, CompleteDialog } from "./MaintenanceDialogs.jsx";
import { formatDateTime } from "../../utils/format.js";

const PRIORITY = { high: "bg-red-100 text-red-700", normal: "bg-cream-dim text-forest/60", low: "bg-mint-light/60 text-teal-dark" };
const STATUS_LABEL = {
  recommended: "Recommended",
  scheduled: "Scheduled",
  in_progress: "In progress",
  completed: "Completed",
  dismissed: "Dismissed",
  cancelled: "Cancelled"
};

export default function MaintenanceRow({ item, onChanged, showWorkstation = true }) {
  const [dialog, setDialog] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function move(status) {
    setBusy(true);
    setError("");
    try {
      await api.updateMaintenance(item.id, { status });
      onChanged();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  const done = () => {
    setDialog(null);
    onChanged();
  };
  const open = ["recommended", "scheduled", "in_progress"].includes(item.status);

  return (
    <div className="py-4 flex flex-col md:flex-row md:items-start gap-3 md:gap-5">
      <div className="flex-1 min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <p className="font-medium text-forest">{item.title}</p>
          <span className={`text-[11px] px-2 py-0.5 rounded-full font-medium ${PRIORITY[item.priority]}`}>{item.priority}</span>
          <span className="text-[11px] px-2 py-0.5 rounded-full bg-cream-dim text-forest/60">{STATUS_LABEL[item.status]}</span>
          {item.source === "rule" && (
            <span className="text-[11px] px-2 py-0.5 rounded-full bg-cream-dim text-forest/60">from a rule-based alert</span>
          )}
        </div>
        {item.description && <p className="text-sm text-forest/55 mt-1">{item.description}</p>}
        <p className="text-xs text-forest/45 mt-1.5">
          {showWorkstation && (
            <>
              <Link to={`/workstations/${item.workstationId}`} className="font-medium hover:text-teal-dark">
                {item.workstationName || item.workstationId}
              </Link>{" "}
              ·{" "}
            </>
          )}
          {item.scheduledFor ? `Scheduled ${formatDateTime(item.scheduledFor)}` : "Not scheduled"}
          {" · "}
          {item.technician ? `Technician: ${item.technician.name}` : "No technician assigned"}
          {item.completedAt && ` · Completed ${formatDateTime(item.completedAt)}`}
        </p>
        {item.completionNotes && <p className="text-xs text-forest/60 mt-1 italic">“{item.completionNotes}”</p>}
        {error && <p className="text-xs text-red-600 mt-1">{error}</p>}
      </div>

      {open && (
        <RoleGate minimumRole="technician">
          <div className="flex flex-wrap gap-2 shrink-0">
            {item.status === "recommended" && (
              <Button variant="accent" className="text-xs py-1.5 px-3" onClick={() => setDialog("schedule")} disabled={busy}>
                Schedule
              </Button>
            )}
            {item.status === "scheduled" && (
              <Button variant="ghost" className="text-xs py-1.5 px-3" onClick={() => setDialog("schedule")} disabled={busy}>
                Reschedule
              </Button>
            )}
            {item.status === "scheduled" && (
              <Button variant="ghost" className="text-xs py-1.5 px-3" onClick={() => move("in_progress")} disabled={busy}>
                Start
              </Button>
            )}
            {["scheduled", "in_progress"].includes(item.status) && (
              <Button variant="primary" className="text-xs py-1.5 px-3" onClick={() => setDialog("complete")} disabled={busy}>
                Complete
              </Button>
            )}
            {item.status === "recommended" && (
              <Button variant="ghost" className="text-xs py-1.5 px-3" onClick={() => move("dismissed")} disabled={busy}>
                Dismiss
              </Button>
            )}
            {["scheduled", "in_progress"].includes(item.status) && (
              <Button variant="ghost" className="text-xs py-1.5 px-3" onClick={() => move("cancelled")} disabled={busy}>
                Cancel
              </Button>
            )}
          </div>
        </RoleGate>
      )}

      {dialog === "schedule" && <ScheduleDialog item={item} onClose={() => setDialog(null)} onSaved={done} />}
      {dialog === "complete" && <CompleteDialog item={item} onClose={() => setDialog(null)} onSaved={done} />}
    </div>
  );
}
