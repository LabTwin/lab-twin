import { useEffect } from "react";
import Notice, { ErrorNotice } from "../components/ui/Notice.jsx";
import RoleGate from "../components/layout/RoleGate.jsx";
import AccountPanel from "../components/account/AccountPanel.jsx";
import Section from "../components/settings/Section.jsx";
import Thresholds from "../components/settings/Thresholds.jsx";
import Notifications from "../components/settings/Notifications.jsx";
import { THRESHOLD_FIELDS } from "../components/settings/thresholdFields.js";
import { useAuth } from "../context/AuthContext.jsx";
import { useSettings } from "../hooks/useApi.js";
import { useLocalPref } from "../hooks/useLocalPref.js";
import { roleAtLeast } from "../utils/format.js";

function ReadOnlyThresholds({ thresholds }) {
  return (
    <ul className="text-sm text-forest/70 grid sm:grid-cols-2 gap-x-8 gap-y-1.5">
      {THRESHOLD_FIELDS.map(([group, key, label, unit]) => (
        <li key={`${group}.${key}`} className="flex justify-between">
          <span>{label}</span>
          <span className="font-data">
            {thresholds[group][key]} {unit}
          </span>
        </li>
      ))}
    </ul>
  );
}

function ServerSettings({ settings, isAdmin, onSaved }) {
  const thresholdNote = isAdmin
    ? "Alerts need a reading to stay past the limit for the sustained time, so short spikes are ignored. Unavailable sensors never raise alerts."
    : "Read-only. Ask an administrator to change thresholds.";

  return (
    <>
      <Section title="Alert thresholds" note={thresholdNote}>
        {isAdmin ? <Thresholds settings={settings} onSaved={onSaved} /> : <ReadOnlyThresholds thresholds={settings.thresholds} />}
      </Section>

      <RoleGate minimumRole="admin">
        <Section title="E-mail notifications">
          <Notifications key={JSON.stringify([settings.notifyEmails, settings.emailEnabled])} settings={settings} onSaved={onSaved} />
        </Section>
      </RoleGate>

      <Section title="Data retention">
        <p className="text-sm text-forest/70">
          Telemetry is kept for <b>{settings.retention.telemetryDays} days</b> and resolved alerts for{" "}
          <b>{settings.retention.alertDays} days</b>; older records are deleted by MongoDB automatically (set in the server's .env).
        </p>
      </Section>

      <Section title="Predictive maintenance">
        <Notice tone="info">{settings.ml.reason}</Notice>
        <ul className="text-sm text-forest/70 mt-3 space-y-1">
          <li>
            <b>Rule-based alerts:</b> {settings.ml.kinds.rule}
          </li>
          <li>
            <b>Anomaly detection:</b> {settings.ml.kinds.anomaly}
          </li>
          <li>
            <b>Validated ML predictions:</b> {settings.ml.kinds.ml}
          </li>
        </ul>
      </Section>
    </>
  );
}

export default function Settings() {
  const { user } = useAuth();
  const { data: settings, error, refetch } = useSettings();
  const [showDemo, setShowDemo] = useLocalPref("labtwin_show_demo", false);
  const isAdmin = roleAtLeast(user.role, "admin");

  useEffect(() => {
    document.title = "Settings · LabTwin";
  }, []);

  return (
    <div className="space-y-6 max-w-5xl">
      {user.mustChangePassword ? (
        <Notice tone="warn">An administrator reset your password. Choose a new one below to continue.</Notice>
      ) : (
        <ErrorNotice error={error} />
      )}

      <Section title="Your account">
        <AccountPanel />
      </Section>

      <Section
        title="Display"
        note="Demo examples are two clearly labelled sample computers that an administrator can add for demonstrations. They are never counted on the dashboard."
      >
        <label className="flex items-center gap-2 text-sm text-forest">
          <input type="checkbox" checked={showDemo} onChange={(e) => setShowDemo(e.target.checked)} /> Show DEMO examples on the Digital
          Twin and Workstations pages
        </label>
      </Section>

      {settings && !user.mustChangePassword && <ServerSettings settings={settings} isAdmin={isAdmin} onSaved={refetch} />}
    </div>
  );
}
