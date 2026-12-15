export const DEFAULT_THRESHOLDS = {
  cpu: { warnPercent: 90, critPercent: 98, warnSustainSec: 300, critSustainSec: 600 },
  ram: { warnPercent: 90, critPercent: 95, sustainSec: 180 },
  disk: { warnPercent: 85, critPercent: 95 },
  temp: { warnC: 80, critC: 90, warnSustainSec: 120, critSustainSec: 60 },
  battery: { warnHealthPercent: 60, critHealthPercent: 40 },
  smart: {
    reallocatedWarn: 1,
    reallocatedCrit: 50,
    pendingWarn: 1,
    pendingCrit: 8,
    nvmeWearWarn: 80,
    nvmeWearCrit: 95,
    nvmeSpareCrit: 10
  },
  uptime: { infoDays: 30 },
  connection: { graceMultiplier: 3, minGraceSec: 120 },
  agentError: { clearAfterSec: 900 }
};

export const DEFAULT_REPORT_INTERVAL_SEC = 60;
export const MIN_REPORT_INTERVAL_SEC = 10;
export const MAX_REPORT_INTERVAL_SEC = 3600;

export const SENSOR_STATUSES = ['available', 'unavailable', 'permission_denied', 'sensor_error', 'not_supported'];
export const ROLES = ['viewer', 'technician', 'admin'];
export const SEVERITIES = ['info', 'warning', 'critical'];

export const EMAILABLE_RULES = [
  'temp_high',
  'smart_failing',
  'smart_sectors',
  'nvme_wear',
  'cpu_high',
  'ram_high',
  'disk_space',
  'disconnected',
  'agent_error',
  'battery_wear'
];
