import { validateSample } from '../../backend/src/utils/sampleValidator.js';

export function wireSample(overrides = {}, tsSec = Date.now() / 1000) {
  return {
    ts: tsSec,
    cpu: { percent: 10, freqMhz: 2400 },
    ram: { percent: 40, usedBytes: 4e9, availableBytes: 6e9 },
    swap: { percent: null, usedBytes: 0, totalBytes: 0 },
    disk: {
      percent: 50,
      readBps: 1000,
      writeBps: 2000,
      partitions: [{ mount: '/', fstype: 'ext4', totalBytes: 1e11, usedBytes: 5e10, freeBytes: 5e10, percent: 50 }]
    },
    net: { sentBps: 100, recvBps: 200 },
    temperature: { status: 'available', maxC: 50, sensors: [{ label: 'cpu', c: 50 }] },
    fan: { status: 'not_supported', detail: 'fan sensors are not exposed' },
    battery: { status: 'not_supported' },
    uptimeSec: 3600,
    bootTime: tsSec - 3600,
    ...overrides
  };
}

export function windowOf(count, stepSec, mutate = () => ({})) {
  const end = Date.now();
  return Array.from({ length: count }, (_, i) => {
    const ts = end - (count - 1 - i) * stepSec * 1000;
    return validateSample(wireSample(mutate(i), ts / 1000), { now: end });
  });
}
