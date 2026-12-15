import { Link } from "react-router-dom";
import SeverityTag from "../ui/SeverityTag.jsx";
import { formatDateTime } from "../../utils/format.js";
import { ALERT_KIND_LABEL } from "../../utils/status.js";

const STATUS_STYLE = {
  active: "bg-red-50 text-red-700",
  acknowledged: "bg-amber-50 text-amber-800",
  resolved: "bg-mint-light/60 text-teal-dark"
};

export default function AlertItem({ alert, showWorkstation = true }) {
  return (
    <div className="flex items-start gap-4 py-4">
      <SeverityTag kind="alert" level={alert.severity} className="mt-0.5 shrink-0" />
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium text-forest">{alert.title}</p>
        <p className="text-sm text-forest/70 mt-0.5">{alert.message}</p>
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 mt-1.5 text-xs text-forest/45">
          {showWorkstation && (
            <>
              <Link to={`/workstations/${alert.workstationId}`} className="hover:text-teal-dark font-medium">
                {alert.workstationName || alert.workstationId}
              </Link>
              <span aria-hidden="true">·</span>
            </>
          )}
          <span>Raised {formatDateTime(alert.raisedAt)}</span>
          <span className={`px-2 py-0.5 rounded-full font-medium ${STATUS_STYLE[alert.status]}`}>{alert.status}</span>
          <span className="px-2 py-0.5 rounded-full bg-cream-dim text-forest/60">{ALERT_KIND_LABEL[alert.kind] || alert.kind}</span>
          {alert.acknowledgedBy && alert.status === "acknowledged" && <span>acknowledged by {alert.acknowledgedBy}</span>}
          {alert.status === "resolved" && (
            <span>
              {alert.autoResolved ? "resolved automatically" : `resolved by ${alert.resolvedBy || "a user"}`}{" "}
              {formatDateTime(alert.resolvedAt)}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
