import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../../services/api.js";
import Button from "../ui/Button.jsx";
import { Field, SelectField } from "../ui/Field.jsx";
import { ErrorNotice } from "../ui/Notice.jsx";

const INTERVALS = [
  [10, "10 seconds"],
  [30, "30 seconds"],
  [60, "1 minute"],
  [120, "2 minutes"],
  [300, "5 minutes"],
  [900, "15 minutes"]
];

export default function AdminPanel({ workstation: w, onChanged }) {
  const navigate = useNavigate();
  const [name, setName] = useState(w.name);
  const [lab, setLab] = useState(w.lab || "");
  const [interval, setIntervalValue] = useState(String(w.reportingIntervalSec));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [message, setMessage] = useState("");

  async function run(fn, done) {
    setBusy(true);
    setError(null);
    setMessage("");
    try {
      await fn();
      setMessage(done);
      onChanged?.();
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  const save = (e) => {
    e.preventDefault();
    run(
      () => api.updateWorkstation(w.id, { name, lab, ...(w.isDemo ? {} : { reportingIntervalSec: Number(interval) }) }),
      "Saved. The agent picks up a new interval on its next report."
    );
  };

  const revoke = () => {
    if (!window.confirm("Revoke this computer's credential? Its agent stops being accepted until it is enrolled again with a new code."))
      return;
    run(() => api.revokeAgent(w.id), "Credential revoked.");
  };

  const remove = async () => {
    if (!window.confirm(`Delete ${w.name} and its history? This cannot be undone. Uninstall the agent on the computer too.`)) return;
    setBusy(true);
    setError(null);
    try {
      await api.deleteWorkstation(w.id);
      navigate("/workstations");
    } catch (err) {
      setError(err);
      setBusy(false);
    }
  };

  return (
    <div className="bg-cream-dim rounded-xl p-4">
      <p className="text-sm font-medium text-forest">Manage this computer</p>
      <form onSubmit={save} className="mt-3 grid md:grid-cols-3 gap-3 items-end">
        <Field label="Display name" value={name} onChange={setName} />
        <Field label="Lab or room" required={false} value={lab} onChange={setLab} />
        {!w.isDemo && (
          <SelectField label="Report every" value={interval} onChange={setIntervalValue}>
            {INTERVALS.map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
            {!INTERVALS.some(([v]) => v === w.reportingIntervalSec) && (
              <option value={w.reportingIntervalSec}>{w.reportingIntervalSec} seconds</option>
            )}
          </SelectField>
        )}
        <div className="md:col-span-3 flex flex-wrap gap-3">
          <Button type="submit" variant="primary" disabled={busy}>
            Save changes
          </Button>
          {!w.isDemo && (
            <Button type="button" variant="ghost" onClick={revoke} disabled={busy}>
              Revoke agent credential
            </Button>
          )}
          <Button type="button" variant="ghost" onClick={remove} disabled={busy} className="!text-red-700 !border-red-200">
            Delete computer
          </Button>
        </div>
      </form>
      {message && <p className="text-xs text-teal-dark mt-3">{message}</p>}
      <ErrorNotice error={error} className="mt-3" />
    </div>
  );
}
