import Segmented from "../ui/Segmented.jsx";
import { ErrorNotice } from "../ui/Notice.jsx";
import ChartCard from "../charts/ChartCard.jsx";
import { formatRate } from "../../utils/format.js";

export const RANGES = [
  { key: "1h", label: "1 hour" },
  { key: "6h", label: "6 hours" },
  { key: "24h", label: "24 hours" },
  { key: "7d", label: "7 days" },
  { key: "30d", label: "30 days" }
];

export default function HistoryCharts({ points, range, onRangeChange, error }) {
  const shared = { data: points, range };
  return (
    <>
      <div className="flex items-center justify-between flex-wrap gap-3">
        <h3 className="font-display font-semibold text-forest">History</h3>
        <Segmented options={RANGES} value={range} onChange={onRangeChange} />
      </div>
      <ErrorNotice error={error} />
      <div className="grid lg:grid-cols-2 gap-4">
        <ChartCard
          {...shared}
          title="CPU utilisation"
          unit="%"
          domain={[0, 100]}
          series={[{ key: "cpu", name: "CPU %", color: "#428475" }]}
        />
        <ChartCard
          {...shared}
          title="Memory utilisation"
          unit="%"
          domain={[0, 100]}
          series={[
            { key: "ram", name: "RAM %", color: "#5BAE97" },
            { key: "swap", name: "Swap %", color: "#d3a13a" }
          ]}
        />
        <ChartCard
          {...shared}
          title="Temperature"
          note="Gaps mean the sensor gave no reading"
          unit=" °C"
          series={[{ key: "temp", name: "Hottest sensor", color: "#d97a3a" }]}
          emptyText="No temperature readings. This computer may not expose a sensor."
        />
        <ChartCard
          {...shared}
          title="Disk usage"
          unit="%"
          domain={[0, 100]}
          series={[{ key: "disk", name: "System disk %", color: "#1A312C" }]}
        />
        <ChartCard
          {...shared}
          title="Disk read / write"
          formatValue={formatRate}
          series={[
            { key: "diskRead", name: "Read", color: "#428475" },
            { key: "diskWrite", name: "Write", color: "#d97a3a" }
          ]}
        />
        <ChartCard
          {...shared}
          title="Network activity"
          formatValue={formatRate}
          series={[
            { key: "netRecv", name: "Download", color: "#428475" },
            { key: "netSent", name: "Upload", color: "#d3a13a" }
          ]}
        />
        <ChartCard
          {...shared}
          title="Health score (rule-based)"
          domain={[0, 100]}
          series={[{ key: "health", name: "Health", color: "#5BAE97" }]}
        />
      </div>
    </>
  );
}
