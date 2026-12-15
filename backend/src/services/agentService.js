import { Workstation } from '../models/index.js';
import { newAgentToken, sha256, newWorkstationId } from '../utils/security.js';
import { forbidden } from '../utils/errors.js';
import { redeemEnrollment, refundEnrollment } from './enrollmentService.js';
import { reconcileAlerts, refreshHealth } from './alertService.js';
import { agentErrorAlert } from './alertEngine.js';
import { getSettings } from './settingsService.js';

const trimVersion = (value) => String(value || '').slice(0, 20);

async function upsertWorkstation({ deviceUid, hardware, name, agentVersion, lab }, token) {
  const credentials = { tokenHash: sha256(token), tokenIssuedAt: new Date() };
  const existing = await Workstation.findOne({ deviceUid });
  if (existing) {
    Object.assign(existing, credentials, { hardware, agentVersion: trimVersion(agentVersion) });
    return existing.save();
  }
  const settings = await getSettings();
  try {
    return await Workstation.create({
      workstationId: newWorkstationId(),
      deviceUid,
      name,
      lab,
      hardware,
      agentVersion: trimVersion(agentVersion),
      ...credentials,
      reportingIntervalSec: settings.defaultIntervalSec,
      isDemo: false
    });
  } catch (err) {
    if (err.code !== 11000) throw err;
    const raced = await Workstation.findOne({ deviceUid });
    Object.assign(raced, credentials);
    return raced.save();
  }
}

export async function enrollAgent({ code, deviceUid, hardware, name, agentVersion }) {
  const enrollment = await redeemEnrollment(code);
  if (!enrollment) throw forbidden('This enrollment code is invalid, expired or already used up');
  const token = newAgentToken();
  try {
    const workstation = await upsertWorkstation(
      { deviceUid, hardware, name: (name || hardware.hostname).slice(0, 80), agentVersion, lab: enrollment.lab },
      token
    );
    return { workstation, token };
  } catch (err) {
    // Give the one-time code back when enrollment failed on our side.
    await refundEnrollment(enrollment._id).catch(() => {});
    throw err;
  }
}

export async function noteAgentVersion(workstation, version) {
  const clean = trimVersion(version);
  if (clean && clean !== workstation.agentVersion) await Workstation.updateOne({ _id: workstation._id }, { $set: { agentVersion: clean } });
}

export async function recordAgentError(workstation, { code, message }) {
  await Workstation.updateOne({ _id: workstation._id }, { $set: { agentError: { lastAt: new Date(), code, message } } });
  await reconcileAlerts(workstation, [agentErrorAlert(code, message)], ['agent_error']);
  await refreshHealth(workstation.workstationId);
}

export async function recordShutdown(workstation) {
  await Workstation.updateOne(
    { _id: workstation._id },
    { $set: { 'connection.shutdownGraceful': true, 'connection.lastShutdownAt': new Date() } }
  );
  await reconcileAlerts(workstation, [], ['disconnected']);
  await refreshHealth(workstation.workstationId);
}
