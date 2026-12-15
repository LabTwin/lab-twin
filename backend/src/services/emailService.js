import nodemailer from 'nodemailer';
import { config, smtpConfigured } from '../config/env.js';
import { EMAILABLE_RULES } from '../config/defaults.js';
import { Notification } from '../models/index.js';
import { getSettings } from './settingsService.js';
import { logger } from '../utils/logger.js';

const SEVERITY_RANK = { info: 0, warning: 1, critical: 2 };
let transport = null;

function getTransport() {
  if (!smtpConfigured()) return null;
  if (!transport) {
    transport = nodemailer.createTransport({
      host: config.smtp.host,
      port: config.smtp.port,
      secure: config.smtp.secure,
      // Alerts are sent while an agent's upload waits, so an unreachable mail server must not hold it for long.
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 20_000,
      auth: config.smtp.user ? { user: config.smtp.user, pass: config.smtp.pass } : undefined
    });
  }
  return transport;
}

async function recipients() {
  const s = await getSettings();
  return { enabled: s.emailEnabled, to: [...new Set([...config.smtp.recipients, ...s.notifyEmails])] };
}

async function deliver({ type, subject, text, workstationId, alertId, rule }) {
  const { enabled, to } = await recipients();
  const record = { type, subject, workstationId, alertId, rule, to };
  if (!enabled) return Notification.create({ ...record, status: 'skipped', error: 'email notifications are switched off in Settings' });
  if (!to.length) return Notification.create({ ...record, status: 'skipped', error: 'no recipients configured' });
  const tx = getTransport();
  if (!tx) return Notification.create({ ...record, status: 'skipped', error: 'SMTP is not configured (set SMTP_HOST and SMTP_FROM)' });
  try {
    await tx.sendMail({ from: config.smtp.from, to, subject, text });
    return Notification.create({ ...record, status: 'sent' });
  } catch (err) {
    logger.error(`Email failed: ${err.message}`);
    return Notification.create({ ...record, status: 'failed', error: String(err.message).slice(0, 300) });
  }
}

export async function shouldNotify(alert) {
  if (alert.kind !== 'rule' || !EMAILABLE_RULES.includes(alert.rule)) return false;
  if (SEVERITY_RANK[alert.severity] < SEVERITY_RANK[config.smtp.minSeverity]) return false;
  const since = new Date(Date.now() - config.smtp.cooldownMinutes * 60000);
  const recent = await Notification.exists({
    workstationId: alert.workstationId,
    rule: alert.rule,
    type: 'alert',
    sentAt: { $gte: since },
    status: { $in: ['sent', 'failed', 'skipped'] }
  });
  return !recent;
}

export async function notifyAlert(alert) {
  if (!(await shouldNotify(alert))) return null;
  const base = config.publicUrl ? `\nOpen: ${config.publicUrl}/workstations/${alert.workstationId}\n` : '';
  return deliver({
    type: 'alert',
    workstationId: alert.workstationId,
    alertId: String(alert._id),
    rule: alert.rule,
    subject: `[LabTwin ${alert.severity.toUpperCase()}] ${alert.workstationName || alert.workstationId}: ${alert.title}`,
    text: `${alert.title}\nWorkstation: ${alert.workstationName || alert.workstationId} (${alert.workstationId})\nSeverity: ${alert.severity}\nRaised: ${new Date(alert.raisedAt).toISOString()}\n\n${alert.message}\n${base}\nThis is a rule-based alert from threshold monitoring. You will not be emailed again about this problem until it is resolved and recurs.`
  });
}

export async function notifyMaintenanceReminder(item) {
  return deliver({
    type: 'maintenance_reminder',
    workstationId: item.workstationId,
    rule: 'maintenance_due',
    subject: `[LabTwin] Maintenance due: ${item.workstationName || item.workstationId}`,
    text: `${item.title}\nWorkstation: ${item.workstationName || item.workstationId}\nScheduled for: ${new Date(item.scheduledFor).toISOString()}\nTechnician: ${item.technician?.name || 'unassigned'}\n\n${item.description || ''}`
  });
}

export async function sendTestEmail() {
  return deliver({ type: 'test', subject: '[LabTwin] Test email', text: 'This is a test email from LabTwin. SMTP is working.' });
}
