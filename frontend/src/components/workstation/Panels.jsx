import Card from "../ui/Card.jsx";
import Meter from "../ui/Meter.jsx";
import { formatBytes, formatMhz, formatPercent } from "../../utils/format.js";
import { SENSOR_STATUS_LABEL } from "../../utils/status.js";

function Row({ label, value }) {
  return (
    <div className="flex justify-between gap-4 py-2 text-sm">
      <dt className="text-forest/55">{label}</dt>
      <dd className="text-forest text-right break-words min-w-0">{value || "—"}</dd>
    </div>
  );
}

export function HardwarePanel({ workstation: w }) {
  const h = w.hardware;
  const cores = h.logicalCores ? `${h.physicalCores ?? "?"} physical / ${h.logicalCores} logical` : null;
  return (
    <Card>
      <h3 className="font-display font-semibold text-forest mb-1">Hardware</h3>
      <dl className="divide-y divide-forest/5">
        <Row label="Hostname" value={h.hostname} />
        <Row label="Operating system" value={[h.os, h.arch].filter(Boolean).join(" · ")} />
        <Row label="OS version" value={h.osVersion} />
        <Row label="Processor" value={h.cpuModel} />
        <Row label="Cores" value={cores} />
        <Row label="Max CPU frequency" value={h.cpuMaxMhz ? formatMhz(h.cpuMaxMhz) : null} />
        <Row label="Memory" value={h.ramTotalBytes ? formatBytes(h.ramTotalBytes) : null} />
        <Row label="Manufacturer / model" value={[h.manufacturer, h.model].filter(Boolean).join(" ")} />
        <Row label="Type" value={h.isLaptop ? "Laptop" : "Desktop / server"} />
        <Row label="Drives" value={h.disks?.length ? h.disks.join(", ") : null} />
        <Row label="Agent version" value={w.agentVersion} />
      </dl>
      {h.interfaces?.length > 0 && (
        <div className="mt-3">
          <p className="text-xs uppercase tracking-wide text-forest/50 font-medium mb-1">Network interfaces</p>
          <ul className="text-xs text-forest/65 space-y-1">
            {h.interfaces.map((n) => (
              <li key={n.name} className="flex justify-between gap-3">
                <span>
                  {n.name}
                  {n.mac ? ` · ${n.mac}` : ""}
                </span>
                <span>
                  {n.isUp ? "up" : "down"}
                  {n.speedMbps ? ` · ${n.speedMbps} Mb/s` : ""}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Card>
  );
}

export function PartitionPanel({ partitions }) {
  return (
    <Card>
      <h3 className="font-display font-semibold text-forest mb-3">Disk partitions</h3>
      {partitions?.length ? (
        <div className="space-y-4">
          {partitions.map((p) => (
            <div key={p.mount}>
              <div className="flex justify-between text-sm mb-1.5">
                <span className="text-forest font-medium truncate">
                  {p.mount} <span className="text-forest/40 font-normal">{p.fstype}</span>
                </span>
                <span className="text-forest/60 shrink-0">
                  {formatBytes(p.usedBytes)} of {formatBytes(p.totalBytes)} · {formatPercent(p.percent)}
                </span>
              </div>
              <Meter percent={p.percent} />
            </div>
          ))}
        </div>
      ) : (
        <p className="text-sm text-forest/50">No partition data reported yet.</p>
      )}
    </Card>
  );
}

export function SmartPanel({ smart }) {
  return (
    <Card>
      <h3 className="font-display font-semibold text-forest mb-1">Disk health (SMART)</h3>
      {!smart ? (
        <p className="text-sm text-forest/50">Not reported yet.</p>
      ) : smart.status !== "available" ? (
        <>
          <p className="font-display text-lg font-semibold text-forest/45">{SENSOR_STATUS_LABEL[smart.status] || smart.status}</p>
          {smart.detail && <p className="text-xs text-forest/50 mt-1">{smart.detail}</p>}
        </>
      ) : (
        <dl className="divide-y divide-forest/5">
          <Row label="Drive self-assessment" value={smart.passed === null ? "not reported" : smart.passed ? "Passed" : "FAILED"} />
          <Row label="Reallocated sectors" value={smart.reallocated} />
          <Row label="Pending sectors" value={smart.pending} />
          <Row label="Uncorrectable errors" value={smart.uncorrectable} />
          <Row label="Power-on hours" value={smart.powerOnHours} />
          {smart.nvmePercentUsed !== null && smart.nvmePercentUsed !== undefined && (
            <Row label="NVMe endurance used" value={`${smart.nvmePercentUsed}%`} />
          )}
          <Row label="Drives" value={smart.drives?.join(", ")} />
        </dl>
      )}
    </Card>
  );
}
