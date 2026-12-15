// Only the unbroken run of breaching samples ending at the newest one counts.
export function sustained(window, pred, minSec) {
  let count = 0;
  let startTs = null;
  for (let i = window.length - 1; i >= 0; i--) {
    if (!pred(window[i])) break;
    count++;
    startTs = window[i].ts;
  }
  if (count === 0) return false;
  if (minSec <= 0) return true;
  return count >= 2 && window[window.length - 1].ts - startTs >= minSec * 1000;
}

export const RULES = {
  cpu_high: 'High CPU usage',
  ram_high: 'Memory pressure',
  disk_space: 'Low disk space',
  temp_high: 'Overheating',
  smart_failing: 'Disk health failing',
  smart_sectors: 'Disk sector errors',
  nvme_wear: 'NVMe wear',
  battery_wear: 'Battery wear',
  long_uptime: 'Restart recommended',
  disconnected: 'Workstation disconnected',
  agent_error: 'Monitoring agent error'
};

const alert = (rule, severity, title, message, extra = {}) => ({ rule, kind: 'rule', severity, title, message, ...extra });
const fmt = (n) => (Number.isFinite(n) ? n.toFixed(0) : '?');

export function worstPartition(sample) {
  const parts = (sample.disk.partitions || []).filter((p) => Number.isFinite(p.percent));
  if (parts.length) return parts.reduce((a, b) => (b.percent > a.percent ? b : a));
  return sample.disk.percent === null ? null : { mount: 'system disk', percent: sample.disk.percent };
}

export function evaluateSamples(window, t, options = {}) {
  const out = [];
  if (!window.length) return out;
  const latest = window[window.length - 1];

  if (sustained(window, (s) => s.cpu.percent >= t.cpu.critPercent, t.cpu.critSustainSec)) {
    out.push(
      alert(
        'cpu_high',
        'critical',
        'CPU saturated',
        `CPU has stayed at or above ${t.cpu.critPercent}% for ${Math.round(t.cpu.critSustainSec / 60)}+ minutes (now ${fmt(latest.cpu.percent)}%).`,
        { metric: 'cpu.percent', value: latest.cpu.percent }
      )
    );
  } else if (sustained(window, (s) => s.cpu.percent >= t.cpu.warnPercent, t.cpu.warnSustainSec)) {
    out.push(
      alert(
        'cpu_high',
        'warning',
        'Sustained high CPU usage',
        `CPU has stayed at or above ${t.cpu.warnPercent}% for ${Math.round(t.cpu.warnSustainSec / 60)}+ minutes (now ${fmt(latest.cpu.percent)}%).`,
        { metric: 'cpu.percent', value: latest.cpu.percent }
      )
    );
  }

  if (sustained(window, (s) => s.ram.percent >= t.ram.critPercent, t.ram.sustainSec)) {
    out.push(
      alert(
        'ram_high',
        'critical',
        'Critical memory pressure',
        `Memory use is ${fmt(latest.ram.percent)}% (critical from ${t.ram.critPercent}%).`,
        { metric: 'ram.percent', value: latest.ram.percent }
      )
    );
  } else if (sustained(window, (s) => s.ram.percent >= t.ram.warnPercent, t.ram.sustainSec)) {
    out.push(
      alert(
        'ram_high',
        'warning',
        'Memory nearly full',
        `Memory use is ${fmt(latest.ram.percent)}% (warning from ${t.ram.warnPercent}%).`,
        { metric: 'ram.percent', value: latest.ram.percent }
      )
    );
  }

  const worst = worstPartition(latest);
  if (worst) {
    if (worst.percent >= t.disk.critPercent) {
      out.push(
        alert(
          'disk_space',
          'critical',
          'Disk space critically low',
          `${worst.mount} is ${fmt(worst.percent)}% full (critical from ${t.disk.critPercent}%).`,
          { metric: 'disk.percent', value: worst.percent }
        )
      );
    } else if (worst.percent >= t.disk.warnPercent) {
      out.push(
        alert(
          'disk_space',
          'warning',
          'Disk space running low',
          `${worst.mount} is ${fmt(worst.percent)}% full (warning from ${t.disk.warnPercent}%).`,
          { metric: 'disk.percent', value: worst.percent }
        )
      );
    }
  }

  const hot = (limit) => (s) => s.temperature.status === 'available' && s.temperature.maxC >= limit;
  if (sustained(window, hot(t.temp.critC), t.temp.critSustainSec)) {
    out.push(
      alert(
        'temp_high',
        'critical',
        'Overheating',
        `Temperature is ${fmt(latest.temperature.maxC)} °C (critical from ${t.temp.critC} °C).`,
        { metric: 'temperature.maxC', value: latest.temperature.maxC }
      )
    );
  } else if (sustained(window, hot(t.temp.warnC), t.temp.warnSustainSec)) {
    out.push(
      alert('temp_high', 'warning', 'Running hot', `Temperature is ${fmt(latest.temperature.maxC)} °C (warning from ${t.temp.warnC} °C).`, {
        metric: 'temperature.maxC',
        value: latest.temperature.maxC
      })
    );
  }

  const sm =
    options.smart !== undefined
      ? options.smart
      : [...window]
          .reverse()
          .map((s) => s.smart)
          .find(Boolean);
  if (sm && sm.status === 'available') {
    const sc = t.smart;
    if (sm.passed === false) {
      out.push(
        alert(
          'smart_failing',
          'critical',
          'Drive reports SMART failure',
          "The drive's own health check is failing. Back up data and plan a replacement.",
          { metric: 'smart.passed', value: 0 }
        )
      );
    }
    const realloc = sm.reallocated || 0,
      pending = sm.pending || 0,
      unc = sm.uncorrectable || 0;
    if (unc > 0 || pending >= sc.pendingCrit || realloc >= sc.reallocatedCrit) {
      out.push(
        alert('smart_sectors', 'critical', 'Disk sectors failing', `Reallocated ${realloc}, pending ${pending}, uncorrectable ${unc}.`, {
          metric: 'smart.sectors',
          value: realloc + pending + unc
        })
      );
    } else if (pending >= sc.pendingWarn || realloc >= sc.reallocatedWarn) {
      out.push(
        alert('smart_sectors', 'warning', 'Disk sector errors', `Reallocated ${realloc}, pending ${pending}. Keep an eye on this drive.`, {
          metric: 'smart.sectors',
          value: realloc + pending
        })
      );
    }
    const used = sm.nvmePercentUsed,
      spare = sm.nvmeAvailableSpare,
      crit = sm.nvmeCriticalWarning || 0;
    if (
      crit > 0 ||
      (used !== null && used !== undefined && used >= sc.nvmeWearCrit) ||
      (spare !== null && spare !== undefined && spare < sc.nvmeSpareCrit)
    ) {
      out.push(
        alert('nvme_wear', 'critical', 'NVMe drive near end of life', 'Wear or spare capacity reached a critical level.', {
          metric: 'smart.nvme',
          value: used ?? null
        })
      );
    } else if (used !== null && used !== undefined && used >= sc.nvmeWearWarn) {
      out.push(
        alert('nvme_wear', 'warning', 'NVMe drive wearing out', `${fmt(used)}% of rated endurance used.`, {
          metric: 'smart.nvmePercentUsed',
          value: used
        })
      );
    }
  }

  const bat = latest.battery;
  if (bat.status === 'available' && bat.healthPercent !== null) {
    if (bat.healthPercent < t.battery.critHealthPercent) {
      out.push(
        alert('battery_wear', 'critical', 'Battery worn out', `Battery holds ${fmt(bat.healthPercent)}% of its design capacity.`, {
          metric: 'battery.healthPercent',
          value: bat.healthPercent
        })
      );
    } else if (bat.healthPercent < t.battery.warnHealthPercent) {
      out.push(
        alert('battery_wear', 'warning', 'Battery degraded', `Battery holds ${fmt(bat.healthPercent)}% of its design capacity.`, {
          metric: 'battery.healthPercent',
          value: bat.healthPercent
        })
      );
    }
  }

  const days = latest.uptimeSec / 86400;
  if (days >= t.uptime.infoDays) {
    out.push(
      alert('long_uptime', 'info', 'Restart recommended', `Up for ${fmt(days)} days without a restart.`, {
        metric: 'uptimeSec',
        value: latest.uptimeSec
      })
    );
  }
  return out;
}

export function disconnectedAlert(workstationName, lastSyncAt, now = Date.now()) {
  const mins = Math.max(1, Math.round((now - new Date(lastSyncAt).getTime()) / 60000));
  return alert(
    'disconnected',
    'warning',
    'Workstation disconnected',
    `${workstationName} stopped reporting about ${mins} min ago without a shutdown notice. The cause is unknown (network, power, crash or the agent stopped).`,
    { metric: 'connection', value: mins }
  );
}

export function agentErrorAlert(code, message) {
  return alert('agent_error', 'warning', 'Monitoring agent error', `${code || 'error'}: ${String(message || '').slice(0, 200)}`, {
    metric: 'agent',
    value: null
  });
}
