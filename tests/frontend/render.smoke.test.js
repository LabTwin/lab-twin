import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL, fileURLToPath } from 'node:url';

const frontend = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../frontend');
const require = createRequire(path.join(frontend, 'package.json'));
let esbuild = null;
try {
  esbuild = require('esbuild');
} catch {
  esbuild = null;
}
const skip = esbuild ? false : 'run npm install in frontend/ first (esbuild comes with Vite)';

const entry = `
import React from 'react';
import { renderToString } from 'react-dom/server';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { AuthContext } from '${frontend}/src/context/AuthContext.jsx';
import Dashboard from '${frontend}/src/pages/Dashboard.jsx';
import DigitalTwin from '${frontend}/src/pages/DigitalTwin.jsx';
import Workstations from '${frontend}/src/pages/Workstations.jsx';
import WorkstationDetail from '${frontend}/src/pages/WorkstationDetail.jsx';
import Alerts from '${frontend}/src/pages/Alerts.jsx';
import Analytics from '${frontend}/src/pages/Analytics.jsx';
import Maintenance from '${frontend}/src/pages/Maintenance.jsx';
import Users from '${frontend}/src/pages/Users.jsx';
import Settings from '${frontend}/src/pages/Settings.jsx';
import Login from '${frontend}/src/pages/Login.jsx';
import Register from '${frontend}/src/pages/Register.jsx';
import AccountPanel from '${frontend}/src/components/account/AccountPanel.jsx';
import ProtectedRoute from '${frontend}/src/components/layout/ProtectedRoute.jsx';
import ErrorBoundary from '${frontend}/src/components/layout/ErrorBoundary.jsx';
import Modal from '${frontend}/src/components/ui/Modal.jsx';
import LabMap from '${frontend}/src/components/twin/LabMap.jsx';
import SensorChart from '${frontend}/src/components/charts/SensorChart.jsx';

const noop = async () => {};
const person = (over = {}) => ({ id: 'u1', name: 'Asha Verma', email: 'asha@lab.edu', role: 'admin', active: true, mustChangePassword: false, ...over });
const auth = (user) => ({ user, loading: false, login: noop, register: noop, logout: noop, logoutEverywhere: noop, changePassword: noop });

export function page(element, { user = person(), path = '/' } = {}) {
  return renderToString(
    <MemoryRouter initialEntries={[path]}>
      <AuthContext.Provider value={auth(user)}>{element}</AuthContext.Provider>
    </MemoryRouter>
  );
}

const station = (id, state, status) => ({
  id, name: 'Lab PC ' + id, lab: 'Room 1', notes: '', isDemo: false, hardware: { hostname: id }, reportingIntervalSec: 60,
  connection: { state, lastSyncAt: new Date().toISOString() }, health: { score: 90, status, reasons: [] }, latest: null
});

export const cases = {
  dashboard: () => page(<Dashboard />),
  twin: () => page(<DigitalTwin />),
  workstations: () => page(<Workstations />),
  detail: () => page(<Routes><Route path="/workstations/:id" element={<WorkstationDetail />} /></Routes>, { path: '/workstations/WS-1' }),
  alerts: () => page(<Alerts />),
  analytics: () => page(<Analytics />),
  maintenance: () => page(<Maintenance />),
  users: () => page(<Users />),
  settingsAdmin: () => page(<Settings />),
  settingsViewer: () => page(<Settings />, { user: person({ role: 'viewer' }) }),
  settingsMustChange: () => page(<Settings />, { user: person({ mustChangePassword: true }) }),
  login: () => page(<Login />, { user: null }),
  register: () => page(<Register />, { user: null }),
  account: () => page(<AccountPanel />),
  modal: () => page(<Modal title="Example" onClose={noop}><button>Ok</button></Modal>),
  map: () => page(<LabMap workstations={[station('WS-1', 'online', 'healthy'), station('WS-2', 'disconnected', 'critical'), station('WS-3', 'waiting', null)]} />),
  chart: () => page(<SensorChart data={[{ ts: 1, cpu: 10 }, { ts: 2, cpu: null }, { ts: 3, cpu: 30 }]} series={[{ key: 'cpu', name: 'CPU', color: '#428475' }]} />),
  boundary: () => page(<ErrorBoundary><p>fine</p></ErrorBoundary>),
  guardAnonymous: () => page(<ProtectedRoute><p>secret</p></ProtectedRoute>, { user: null }),
  guardMustChange: () => page(<Routes><Route path="/" element={<ProtectedRoute><p>secret</p></ProtectedRoute>} /><Route path="/settings" element={<p>change-first</p>} /></Routes>, { user: person({ mustChangePassword: true }) })
};
`;

test('every page and the new account components render with real React', { skip }, async () => {
  const bundle = await esbuild.build({
    stdin: { contents: entry, resolveDir: frontend, loader: 'jsx' },
    bundle: true,
    platform: 'node',
    format: 'esm',
    jsx: 'automatic',
    write: false,
    define: { 'import.meta.env.VITE_API_URL': 'undefined' },
    banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" },
    nodePaths: [path.join(frontend, 'node_modules')],
    logLevel: 'silent'
  });
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'labtwin-smoke-')), 'bundle.mjs');
  fs.writeFileSync(file, bundle.outputFiles[0].text);
  const { cases } = await import(pathToFileURL(file).href);

  const html = Object.fromEntries(Object.entries(cases).map(([name, run]) => [name, run()]));
  for (const [name, out] of Object.entries(html)) {
    if (!name.startsWith('guard')) assert.ok(out.length > 0, `${name} rendered something`);
  }

  assert.match(html.login, /Sign in/);
  assert.match(html.login, />Show</, 'password toggle is present');
  assert.doesNotMatch(html.login, /ADMIN_PASSWORD|\.env/, 'no server internals on the sign-in page');
  assert.match(html.register, /Create an account/);
  assert.match(html.account, /Change password/);
  assert.match(html.account, /Sign out everywhere/);
  assert.match(html.settingsAdmin, /Your account/);
  assert.match(html.settingsViewer, /Change password/);
  assert.match(html.settingsMustChange, /administrator reset your password/i);
  assert.doesNotMatch(html.settingsMustChange, /Alert thresholds/, 'only the password form is offered until it is changed');
  assert.match(html.users, /Reset password|Users|Name/);
  assert.match(html.modal, /role="dialog"/);
  assert.match(html.map, /Map of monitored workstations/);
  assert.match(html.boundary, /fine/);
  assert.doesNotMatch(html.guardAnonymous, /secret/);
  assert.doesNotMatch(html.guardMustChange, /secret/);
});
