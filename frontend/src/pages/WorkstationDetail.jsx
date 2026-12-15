import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import Card from "../components/ui/Card.jsx";
import { ErrorNotice } from "../components/ui/Notice.jsx";
import WorkstationHeader from "../components/workstation/WorkstationHeader.jsx";
import LiveMetrics from "../components/workstation/LiveMetrics.jsx";
import HistoryCharts from "../components/workstation/HistoryCharts.jsx";
import AlertsPanel from "../components/workstation/AlertsPanel.jsx";
import MaintenancePanel from "../components/workstation/MaintenancePanel.jsx";
import { HardwarePanel, PartitionPanel, SmartPanel } from "../components/workstation/Panels.jsx";
import { useWorkstation, useTelemetry, useAlerts, useMaintenance } from "../hooks/useApi.js";

export default function WorkstationDetail() {
  const { id } = useParams();
  const { data: workstation, error, refetch } = useWorkstation(id);
  const [range, setRange] = useState("24h");
  const telemetry = useTelemetry(id, range);
  const alerts = useAlerts({ workstationId: id, limit: 50 });
  const maintenance = useMaintenance({ workstationId: id });

  if (error && !workstation) {
    return (
      <div className="space-y-4">
        <ErrorNotice error={error} />
        <Link to="/workstations" className="text-sm text-teal-dark font-medium hover:underline">
          ← Back to workstations
        </Link>
      </div>
    );
  }
  if (!workstation) return <p className="text-sm text-forest/50">Loading…</p>;

  const latest = workstation.latest;
  const reload = () => {
    alerts.refetch();
    refetch();
  };

  return (
    <div className="space-y-6">
      <Link to="/workstations" className="text-sm text-forest/55 hover:text-forest">
        ← All workstations
      </Link>

      <WorkstationHeader workstation={workstation} onChanged={refetch} />

      {latest ? (
        <>
          <LiveMetrics workstation={workstation} />
          <HistoryCharts points={telemetry.data?.points || []} range={range} onRangeChange={setRange} error={telemetry.error} />
          <div className="grid lg:grid-cols-3 gap-4">
            <HardwarePanel workstation={workstation} />
            <PartitionPanel partitions={latest.disk?.partitions} />
            <SmartPanel smart={workstation.smart} />
          </div>
        </>
      ) : (
        <>
          <Card>
            <p className="text-sm text-forest/55 text-center py-8">
              This computer is registered but has not sent any readings yet. Check that the agent is running on it.
            </p>
          </Card>
          <HardwarePanel workstation={workstation} />
        </>
      )}

      <AlertsPanel alerts={alerts.data} onChanged={reload} />
      <MaintenancePanel workstation={workstation} items={maintenance.data} onChanged={maintenance.refetch} />
    </div>
  );
}
