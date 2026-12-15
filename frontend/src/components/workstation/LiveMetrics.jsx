import Metric from "../ui/Metric.jsx";
import Meter from "../ui/Meter.jsx";
import { formatBytes, formatDateTime, formatDuration, formatMhz, formatPercent, formatRate } from "../../utils/format.js";

const isMissing = (value) => value === null || value === undefined;

function BatteryMetric({ workstation: w }) {
  const battery = w.latest?.battery;
  if (!w.hardware.isLaptop && battery?.status !== "available") {
    return <Metric label="Battery" sensorStatus="not_supported" sensorDetail="No battery (desktop computer)." />;
  }
  const level = isMissing(battery?.percent) ? "—" : `${Math.round(battery.percent)}%`;
  const power = battery?.plugged ? "charging / plugged in" : "on battery";
  const health = battery?.healthPercent ? ` · health ${Math.round(battery.healthPercent)}%` : " · health not reported";
  return <Metric label="Battery" value={level} sensorStatus={battery?.status} sensorDetail={battery?.detail} hint={`${power}${health}`} />;
}

export default function LiveMetrics({ workstation: w }) {
  const latest = w.latest;
  const swap = isMissing(latest.swap?.percent) ? "none" : formatPercent(latest.swap.percent);
  const temperature = latest.temperature;
  const fan = latest.fan;

  return (
    <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
      <Metric
        label="CPU"
        value={formatPercent(latest.cpu?.percent)}
        hint={`${w.hardware.logicalCores ?? "?"} threads · ${formatMhz(latest.cpu?.freqMhz)}`}
      >
        <Meter percent={latest.cpu?.percent} warn={90} crit={98} />
      </Metric>
      <Metric
        label="Memory"
        value={formatPercent(latest.ram?.percent)}
        hint={`${formatBytes(latest.ram?.usedBytes)} used of ${formatBytes(w.hardware.ramTotalBytes)} · swap ${swap}`}
      >
        <Meter percent={latest.ram?.percent} warn={90} crit={95} />
      </Metric>
      <Metric
        label="Disk usage"
        value={formatPercent(latest.disk?.percent)}
        hint={`read ${formatRate(latest.disk?.readBps)} · write ${formatRate(latest.disk?.writeBps)}`}
      >
        <Meter percent={latest.disk?.percent} />
      </Metric>
      <Metric
        label="Temperature"
        value={isMissing(temperature?.maxC) ? "—" : `${Math.round(temperature.maxC)} °C`}
        sensorStatus={temperature?.status}
        sensorDetail={temperature?.detail}
        hint={temperature?.sensors?.length ? `${temperature.sensors.length} sensor(s)` : undefined}
      />
      <Metric
        label="Fan speed"
        value={isMissing(fan?.rpmMax) ? "—" : `${fan.rpmMax} RPM`}
        sensorStatus={fan?.status}
        sensorDetail={fan?.detail}
        hint="fastest fan"
      />
      <Metric label="Network" value={`↓ ${formatRate(latest.net?.recvBps)}`} hint={`↑ ${formatRate(latest.net?.sentBps)}`} />
      <Metric label="Uptime" value={formatDuration(latest.uptimeSec)} hint={`Booted ${formatDateTime(w.connection.lastBootAt)}`} />
      <BatteryMetric workstation={w} />
    </div>
  );
}
