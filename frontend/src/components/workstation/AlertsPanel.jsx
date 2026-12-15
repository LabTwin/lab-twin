import { useState } from "react";
import Card from "../ui/Card.jsx";
import Button from "../ui/Button.jsx";
import { ErrorNotice } from "../ui/Notice.jsx";
import AlertItem from "../alerts/AlertItem.jsx";
import RoleGate from "../layout/RoleGate.jsx";
import { api } from "../../services/api.js";

export default function AlertsPanel({ alerts, onChanged }) {
  const [actionError, setActionError] = useState(null);
  const open = alerts.filter((a) => a.status !== "resolved");
  const resolved = alerts.filter((a) => a.status === "resolved");

  async function run(action) {
    setActionError(null);
    try {
      await action();
      onChanged();
    } catch (err) {
      setActionError(err);
    }
  }

  return (
    <Card>
      <h3 className="font-display font-semibold text-forest">Active alerts</h3>
      <ErrorNotice error={actionError} className="mt-3" />
      <div className="divide-y divide-forest/5 mt-2">
        {open.length ? (
          open.map((alert) => (
            <div key={alert.id}>
              <AlertItem alert={alert} showWorkstation={false} />
              <RoleGate minimumRole="technician">
                <div className="flex gap-2 pb-3">
                  {alert.status === "active" && (
                    <Button variant="ghost" className="text-xs py-1.5 px-3" onClick={() => run(() => api.acknowledgeAlert(alert.id))}>
                      Acknowledge
                    </Button>
                  )}
                  <Button variant="soft" className="text-xs py-1.5 px-3" onClick={() => run(() => api.resolveAlert(alert.id))}>
                    Mark resolved
                  </Button>
                </div>
              </RoleGate>
            </div>
          ))
        ) : (
          <p className="text-sm text-forest/50 py-4">No active alerts.</p>
        )}
      </div>
      {resolved.length > 0 && (
        <details className="mt-3">
          <summary className="text-sm text-teal-dark cursor-pointer font-medium">Resolved alerts ({resolved.length})</summary>
          <div className="divide-y divide-forest/5">
            {resolved.map((alert) => (
              <AlertItem key={alert.id} alert={alert} showWorkstation={false} />
            ))}
          </div>
        </details>
      )}
    </Card>
  );
}
