import { useState } from "react";
import Card from "../components/ui/Card.jsx";
import Button from "../components/ui/Button.jsx";
import Segmented from "../components/ui/Segmented.jsx";
import EmptyState from "../components/ui/EmptyState.jsx";
import { ErrorNotice } from "../components/ui/Notice.jsx";
import StatPill from "../components/ui/StatPill.jsx";
import AlertItem from "../components/alerts/AlertItem.jsx";
import RoleGate from "../components/layout/RoleGate.jsx";
import { useAlerts, useAlertSummary } from "../hooks/useApi.js";
import { api } from "../services/api.js";

const STATUS = [
  { key: "open", label: "Open" },
  { key: "resolved", label: "Resolved" },
  { key: "all", label: "All" }
];
const SEVERITY = [
  { key: "all", label: "Any severity" },
  { key: "critical", label: "Critical" },
  { key: "warning", label: "Warning" },
  { key: "info", label: "Info" }
];

export default function Alerts() {
  const [status, setStatus] = useState("open");
  const [severity, setSeverity] = useState("all");
  const [actionError, setActionError] = useState(null);
  const params = { status: status === "all" ? undefined : status, severity: severity === "all" ? undefined : severity, limit: 200 };
  const { data: alerts, error, refetch } = useAlerts(params);
  const summary = useAlertSummary();

  async function act(fn) {
    setActionError(null);
    try {
      await fn();
      refetch();
      summary.refetch();
    } catch (err) {
      setActionError(err);
    }
  }

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-3 gap-4">
        <StatPill label="Critical" value={summary.data.critical} tone={summary.data.critical ? "warn" : "default"} />
        <StatPill label="Warning" value={summary.data.warning} />
        <StatPill label="Info" value={summary.data.info} />
      </div>
      <div className="flex flex-col md:flex-row gap-3 md:items-center md:justify-between">
        <Segmented options={STATUS} value={status} onChange={setStatus} />
        <Segmented options={SEVERITY} value={severity} onChange={setSeverity} />
      </div>
      <p className="text-xs text-forest/50">
        These are rule-based threshold alerts with sustained-duration checks. Anomaly detection and ML predictions are not active.
      </p>
      <ErrorNotice error={error || actionError} />

      <Card>
        {alerts.length === 0 ? (
          <EmptyState title={status === "open" ? "No open alerts" : "No alerts match"}>
            When a real reading crosses a threshold for long enough, it shows up here.
          </EmptyState>
        ) : (
          <div className="divide-y divide-forest/5">
            {alerts.map((a) => (
              <div key={a.id}>
                <AlertItem alert={a} />
                {a.status !== "resolved" && (
                  <RoleGate minimumRole="technician">
                    <div className="flex gap-2 pb-4 pl-0 md:pl-[5.5rem]">
                      {a.status === "active" && (
                        <Button variant="ghost" className="text-xs py-1.5 px-3" onClick={() => act(() => api.acknowledgeAlert(a.id))}>
                          Acknowledge
                        </Button>
                      )}
                      <Button variant="soft" className="text-xs py-1.5 px-3" onClick={() => act(() => api.resolveAlert(a.id))}>
                        Mark resolved
                      </Button>
                    </div>
                  </RoleGate>
                )}
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
