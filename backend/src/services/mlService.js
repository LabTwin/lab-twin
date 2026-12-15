import { config } from '../config/env.js';

export function mlStatus() {
  if (!config.ml.enabled) {
    return {
      enabled: false,
      reason:
        'Predictive maintenance is disabled. A model must be trained on real telemetry with labelled failures and independently validated before predictions are shown.',
      kinds: { rule: 'active', anomaly: 'not implemented', ml: 'disabled' }
    };
  }
  return {
    enabled: false,
    reason: 'ML_ENABLED is set, but no validated model is installed. Train one with ml/training and mark it validated (see ml/README.md).',
    kinds: { rule: 'active', anomaly: 'not implemented', ml: 'no validated model' }
  };
}

export async function predictFailureRisk() {
  return null;
}
