import Card from "../ui/Card.jsx";
import SensorChart from "./SensorChart.jsx";

export default function ChartCard({
  title,
  note,
  data,
  series,
  unit,
  range,
  domain,
  formatValue,
  emptyText = "No readings in this period."
}) {
  const hasData = (data || []).some((p) => series.some((s) => p[s.key] !== null && p[s.key] !== undefined));
  return (
    <Card>
      <p className="text-xs uppercase tracking-wide text-forest/50 font-medium">{title}</p>
      {note && <p className="text-xs text-forest/40 mt-0.5">{note}</p>}
      <div className="mt-2">
        {hasData ? (
          <SensorChart data={data} series={series} unit={unit} range={range} domain={domain} formatValue={formatValue} />
        ) : (
          <p className="text-sm text-forest/45 text-center py-14">{emptyText}</p>
        )}
      </div>
    </Card>
  );
}
