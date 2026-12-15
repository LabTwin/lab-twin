import { useState } from "react";
import Button from "../ui/Button.jsx";
import Notice, { ErrorNotice } from "../ui/Notice.jsx";
import { Field, TextArea } from "../ui/Field.jsx";
import { useResource } from "../../hooks/useResource.js";
import { api } from "../../services/api.js";
import { formatDateTime } from "../../utils/format.js";

function History({ items }) {
  if (items.length === 0) return <p className="text-sm text-forest/50">No e-mails have been attempted yet.</p>;
  return (
    <ul className="divide-y divide-forest/5 text-sm">
      {items.slice(0, 15).map((n) => (
        <li key={n.id} className="py-2.5 flex flex-wrap justify-between gap-2">
          <span className="min-w-0">
            <span className="text-forest">{n.subject}</span>
            {n.error && <span className="block text-xs text-forest/45">{n.error}</span>}
          </span>
          <span className="text-xs text-forest/50 shrink-0">
            {n.status} · {formatDateTime(n.sentAt)}
          </span>
        </li>
      ))}
    </ul>
  );
}

export default function Notifications({ settings, onSaved }) {
  const [emails, setEmails] = useState((settings.notifyEmails || []).join("\n"));
  const [enabled, setEnabled] = useState(settings.emailEnabled);
  const [interval, setIntervalValue] = useState(String(settings.defaultIntervalSec));
  const [message, setMessage] = useState("");
  const [error, setError] = useState(null);
  const history = useResource(() => api.listNotifications(), [], { initial: [] });

  async function save(event) {
    event.preventDefault();
    setError(null);
    setMessage("");
    try {
      await api.saveSettings({
        notifyEmails: emails.split(/[\s,;]+/).filter(Boolean),
        emailEnabled: enabled,
        defaultIntervalSec: Number(interval)
      });
      setMessage("Saved.");
      onSaved();
    } catch (err) {
      setError(err);
    }
  }

  async function sendTest() {
    setError(null);
    setMessage("");
    try {
      const result = await api.testEmail();
      setMessage(result.status === "sent" ? "Test email sent." : `Test email was ${result.status}: ${result.error}`);
      history.refetch();
    } catch (err) {
      setError(err);
    }
  }

  const { smtp, limits } = settings;
  return (
    <>
      <form onSubmit={save} className="space-y-4">
        {!smtp.configured && (
          <Notice tone="warn">
            SMTP is not configured on the server (set <span className="font-data">SMTP_HOST</span> and{" "}
            <span className="font-data">SMTP_FROM</span> in .env). Alerts are still recorded; e-mails are logged as skipped.
          </Notice>
        )}
        <label className="flex items-center gap-2 text-sm text-forest">
          <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} /> Send alert e-mails
        </label>
        <TextArea
          label="Recipients (one per line)"
          rows={3}
          value={emails}
          onChange={setEmails}
          hint={`Also uses ${smtp.envRecipients ?? 0} address(es) from the server's ALERT_RECIPIENTS. Minimum severity: ${smtp.minSeverity}. One e-mail per problem; repeats are held back for ${Math.round(smtp.cooldownMinutes / 60)} h.`}
        />
        <Field
          label="Default reporting interval for new computers (seconds)"
          type="number"
          min={limits.minIntervalSec}
          max={limits.maxIntervalSec}
          value={interval}
          onChange={setIntervalValue}
          hint="Per-computer intervals are set on each workstation page."
        />
        <ErrorNotice error={error} />
        {message && <Notice tone="ok">{message}</Notice>}
        <div className="flex gap-3">
          <Button type="submit" variant="primary">
            Save
          </Button>
          <Button type="button" variant="ghost" onClick={sendTest}>
            Send test e-mail
          </Button>
        </div>
      </form>
      <h3 className="text-xs uppercase tracking-wide text-forest/50 font-medium mt-8 mb-2">Notification history</h3>
      <History items={history.data} />
    </>
  );
}
