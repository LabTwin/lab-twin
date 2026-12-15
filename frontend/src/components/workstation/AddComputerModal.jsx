import { useState } from "react";
import { api } from "../../services/api.js";
import { useResource } from "../../hooks/useResource.js";
import Modal from "../ui/Modal.jsx";
import Button from "../ui/Button.jsx";
import { Field } from "../ui/Field.jsx";
import { ErrorNotice } from "../ui/Notice.jsx";
import { formatDateTime } from "../../utils/format.js";

function defaultServer() {
  const { protocol, hostname, port } = window.location;
  return port === "5173" ? `${protocol}//${hostname}:5000` : window.location.origin;
}

function Command({ label, text }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {}
  }
  return (
    <div className="mt-3">
      <p className="text-xs text-forest/55 mb-1">{label}</p>
      <div className="bg-forest text-cream font-data text-xs rounded-lg px-3 py-2.5 overflow-x-auto whitespace-nowrap">{text}</div>
      <button type="button" onClick={copy} className="text-xs text-teal-dark font-medium hover:underline mt-1.5">
        {copied ? "Copied" : "Copy command"}
      </button>
    </div>
  );
}

export default function AddComputerModal({ onClose }) {
  const [lab, setLab] = useState("");
  const [note, setNote] = useState("");
  const [uses, setUses] = useState("1");
  const [hours, setHours] = useState("24");
  const [server, setServer] = useState(defaultServer());
  const [created, setCreated] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const codes = useResource(() => api.listEnrollments(), [created?.id], { initial: [] });

  async function submit(e) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      setCreated(
        await api.createEnrollment({ lab: lab || undefined, note: note || undefined, maxUses: Number(uses), ttlHours: Number(hours) })
      );
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  async function revoke(id) {
    try {
      await api.revokeEnrollment(id);
      codes.refetch();
    } catch (err) {
      setError(err);
    }
  }

  return (
    <Modal
      wide
      title="Add a computer"
      subtitle="Computers join by running the LabTwin agent. Create a one-time enrollment code, then install the agent on that computer."
      onClose={onClose}
    >
      {!created ? (
        <form onSubmit={submit} className="space-y-4">
          <Field label="Lab or room" required={false} value={lab} onChange={setLab} placeholder="e.g. Networks Lab" />
          <Field label="Note" required={false} value={note} onChange={setNote} placeholder="e.g. Row 3 desktops" />
          <div className="grid grid-cols-2 gap-3">
            <Field label="Computers that may use it" type="number" min="1" max="500" value={uses} onChange={setUses} />
            <Field label="Valid for (hours)" type="number" min="1" max="720" value={hours} onChange={setHours} />
          </div>
          <ErrorNotice error={error} />
          <div className="flex gap-3 pt-1">
            <Button type="button" variant="ghost" className="flex-1" onClick={onClose}>
              Close
            </Button>
            <Button type="submit" variant="primary" className="flex-1" disabled={busy}>
              {busy ? "Creating…" : "Create code"}
            </Button>
          </div>
        </form>
      ) : (
        <div>
          <div className="bg-mint-light/60 rounded-xl p-4 text-center">
            <p className="text-xs text-forest/55">Enrollment code (shown once)</p>
            <p className="font-data text-2xl font-semibold text-forest tracking-widest mt-1">{created.code}</p>
            <p className="text-xs text-forest/55 mt-1">
              Valid until {formatDateTime(created.expiresAt)} · {created.maxUses} use(s)
            </p>
          </div>
          <div className="mt-4">
            <Field
              label="Server address the computers will use"
              value={server}
              onChange={setServer}
              hint="Use the LAN address or HTTPS URL of this LabTwin server, not localhost, for other computers."
            />
          </div>
          <Command
            label="Windows (administrator PowerShell, in the extracted agent folder)"
            text={`.\\install.ps1 -Server ${server} -Code ${created.code}`}
          />
          <Command label="Linux (root)" text={`sudo ./install.sh --server ${server} --code ${created.code}`} />
          <div className="flex gap-3 pt-5">
            <Button type="button" variant="ghost" className="flex-1" onClick={() => setCreated(null)}>
              Create another
            </Button>
            <Button type="button" variant="primary" className="flex-1" onClick={onClose}>
              Done
            </Button>
          </div>
        </div>
      )}

      {codes.data.length > 0 && (
        <div className="mt-6 border-t border-forest/10 pt-4">
          <p className="text-xs uppercase tracking-wide text-forest/50 font-medium mb-2">Existing codes</p>
          <ul className="divide-y divide-forest/5">
            {codes.data.slice(0, 6).map((c) => (
              <li key={c.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                <span className="min-w-0">
                  <span className="text-forest">{c.note || c.lab}</span>
                  <span className="block text-xs text-forest/45">
                    {c.uses}/{c.maxUses} used ·{" "}
                    {c.active ? `expires ${formatDateTime(c.expiresAt)}` : c.revoked ? "revoked" : "expired or used up"}
                  </span>
                </span>
                {c.active && (
                  <button type="button" onClick={() => revoke(c.id)} className="text-xs text-red-600 hover:underline shrink-0">
                    Revoke
                  </button>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </Modal>
  );
}
