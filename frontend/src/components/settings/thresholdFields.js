export const THRESHOLD_FIELDS = [
  ["cpu", "warnPercent", "CPU warning at", "%"],
  ["cpu", "warnSustainSec", "…if sustained for", "sec"],
  ["cpu", "critPercent", "CPU critical at", "%"],
  ["cpu", "critSustainSec", "…if sustained for", "sec"],
  ["ram", "warnPercent", "Memory warning at", "%"],
  ["ram", "critPercent", "Memory critical at", "%"],
  ["ram", "sustainSec", "…if sustained for", "sec"],
  ["disk", "warnPercent", "Disk space warning at", "% full"],
  ["disk", "critPercent", "Disk space critical at", "% full"],
  ["temp", "warnC", "Temperature warning at", "°C"],
  ["temp", "warnSustainSec", "…if sustained for", "sec"],
  ["temp", "critC", "Temperature critical at", "°C"],
  ["temp", "critSustainSec", "…if sustained for", "sec"],
  ["battery", "warnHealthPercent", "Battery wear warning below", "% health"],
  ["battery", "critHealthPercent", "Battery wear critical below", "% health"],
  ["uptime", "infoDays", "Suggest restart after", "days"],
  ["connection", "graceMultiplier", "Lost contact after", "× interval"],
  ["connection", "minGraceSec", "…but never sooner than", "sec"],
  ["agentError", "clearAfterSec", "Clear agent-error alert after", "sec"]
];

export const MAX_SUSTAIN_SEC = 1200;
