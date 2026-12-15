import { useState } from "react";
import Segmented from "../components/ui/Segmented.jsx";
import Notice, { ErrorNotice } from "../components/ui/Notice.jsx";
import { SelectField } from "../components/ui/Field.jsx";
import ChartCard from "../components/charts/ChartCard.jsx";
import { useFleetHistory, useTelemetry, useWorkstations } from "../hooks/useApi.js";
import { formatRate } from "../utils/format.js";

const RANGES = [
  { key: "1h", label: "1 hour" },
  { key: "6h", label: "6 hours" },
  { key: "24h", label: "24 hours" },
  { key: "7d", label: "7 days" },
  { key: "30d", label: "30 days" }
];

function Charts({ points, range }) {
  return (
    <div className="grid lg:grid-cols-2 gap-4">
      <ChartCard
        title="CPU usage"
        data={points}
        range={range}
        unit="%"
        domain={[0, 100]}
        series={[{ key: "cpu", name: "CPU %", color: "#428475" }]}
      />
      <ChartCard
        title="RAM usage"
        data={points}
        range={range}
        unit="%"
        domain={[0, 100]}
        series={[{ key: "ram", name: "RAM %", color: "#5BAE97" }]}
      />
      <ChartCard
        title="Temperature trend"
        note="Only computers whose sensor reports a value are included"
        data={points}
        range={range}
        unit=" °C"
        series={[{ key: "temp", name: "Temperature", color: "#d97a3a" }]}
        emptyText="No temperature readings in this period."
      />
      <ChartCard
        title="Disk usage trend"
        data={points}
        range={range}
        unit="%"
        domain={[0, 100]}
        series={[{ key: "disk", name: "Disk %", color: "#1A312C" }]}
      />
      <ChartCard
        title="Network activity"
        data={points}
        range={range}
        formatValue={formatRate}
        series={[
          { key: "netRecv", name: "Download", color: "#428475" },
          { key: "netSent", name: "Upload", color: "#d3a13a" }
        ]}
      />
      <ChartCard
        title="Workstation health trend (rule-based)"
        data={points}
        range={range}
        domain={[0, 100]}
        series={[{ key: "health", name: "Health score", color: "#5BAE97" }]}
      />
    </div>
  );
}

function Fleet({ range }) {
  const { data, error } = useFleetHistory(range);
  return (
    <>
      <ErrorNotice error={error} />
      <Charts points={data?.points || []} range={range} />
    </>
  );
}

function One({ id, range }) {
  const { data, error } = useTelemetry(id, range);
  return (
    <>
      <ErrorNotice error={error} />
      <Charts points={data?.points || []} range={range} />
    </>
  );
}

export default function Analytics() {
  const [range, setRange] = useState("24h");
  const [scope, setScope] = useState("fleet");
  const { data: workstations } = useWorkstations();

  return (
    <div className="space-y-5">
      <div className="flex flex-col md:flex-row gap-4 md:items-end md:justify-between">
        <Segmented options={RANGES} value={range} onChange={setRange} />
        <div className="w-full md:w-72">
          <SelectField label="Scope" value={scope} onChange={setScope}>
            <option value="fleet">All workstations (average)</option>
            {workstations.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name}
              </option>
            ))}
          </SelectField>
        </div>
      </div>
      <Notice>Averages of real agent readings. Periods with no reading stay empty rather than being filled in.</Notice>
      {scope === "fleet" ? <Fleet range={range} /> : <One id={scope} range={range} />}
    </div>
  );
}
