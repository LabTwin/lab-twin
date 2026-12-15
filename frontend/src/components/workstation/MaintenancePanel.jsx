import { useState } from "react";
import Card from "../ui/Card.jsx";
import Button from "../ui/Button.jsx";
import RoleGate from "../layout/RoleGate.jsx";
import MaintenanceRow from "./MaintenanceRow.jsx";
import { ScheduleDialog } from "./MaintenanceDialogs.jsx";

export default function MaintenancePanel({ workstation, items, onChanged }) {
  const [scheduling, setScheduling] = useState(false);

  return (
    <Card>
      <div className="flex items-center justify-between">
        <h3 className="font-display font-semibold text-forest">Maintenance history</h3>
        <RoleGate minimumRole="technician">
          <Button variant="accent" className="text-xs py-1.5 px-3" onClick={() => setScheduling(true)}>
            New task
          </Button>
        </RoleGate>
      </div>
      <div className="divide-y divide-forest/5 mt-2">
        {items.length ? (
          items.map((item) => <MaintenanceRow key={item.id} item={item} showWorkstation={false} onChanged={onChanged} />)
        ) : (
          <p className="text-sm text-forest/50 py-4">No maintenance recorded for this computer.</p>
        )}
      </div>
      {scheduling && (
        <ScheduleDialog
          workstations={[{ id: workstation.id, name: workstation.name }]}
          defaultWorkstationId={workstation.id}
          onClose={() => setScheduling(false)}
          onSaved={() => {
            setScheduling(false);
            onChanged();
          }}
        />
      )}
    </Card>
  );
}
