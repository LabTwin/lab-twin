import { getSettings, updateSettings } from '../services/settingsService.js';
import { smtpConfigured, config } from '../config/env.js';
import { mlStatus } from '../services/mlService.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { Notification } from '../models/index.js';
import { sendTestEmail } from '../services/emailService.js';
import { DEFAULT_THRESHOLDS, MIN_REPORT_INTERVAL_SEC, MAX_REPORT_INTERVAL_SEC } from '../config/defaults.js';

function view(s, isAdmin) {
  return {
    thresholds: s.thresholds,
    defaults: DEFAULT_THRESHOLDS,
    emailEnabled: s.emailEnabled,
    notifyEmails: isAdmin ? s.notifyEmails : undefined,
    defaultIntervalSec: s.defaultIntervalSec,
    limits: { minIntervalSec: MIN_REPORT_INTERVAL_SEC, maxIntervalSec: MAX_REPORT_INTERVAL_SEC },
    smtp: {
      configured: smtpConfigured(),
      envRecipients: isAdmin ? config.smtp.recipients.length : undefined,
      minSeverity: config.smtp.minSeverity,
      cooldownMinutes: config.smtp.cooldownMinutes
    },
    retention: { telemetryDays: config.telemetryRetentionDays, alertDays: config.alertRetentionDays },
    ml: mlStatus()
  };
}

export const getSettingsHandler = asyncHandler(async (req, res) => {
  res.json({ ok: true, data: view(await getSettings({ fresh: true }), req.user.role === 'admin') });
});

export const putSettingsHandler = asyncHandler(async (req, res) => {
  res.json({ ok: true, data: view(await updateSettings(req.body || {}), true) });
});

export const listNotifications = asyncHandler(async (_req, res) => {
  const rows = await Notification.find().sort({ sentAt: -1 }).limit(100).lean();
  res.json({
    ok: true,
    data: rows.map((n) => ({
      id: String(n._id),
      type: n.type,
      workstationId: n.workstationId || null,
      rule: n.rule || null,
      subject: n.subject,
      to: n.to,
      status: n.status,
      error: n.error || null,
      sentAt: n.sentAt
    }))
  });
});

export const testNotification = asyncHandler(async (_req, res) => {
  const n = await sendTestEmail();
  res.json({ ok: true, data: { status: n.status, error: n.error || null } });
});
