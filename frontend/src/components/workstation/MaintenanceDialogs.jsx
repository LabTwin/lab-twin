import { useState } from "react";
import { api } from "../../services/api.js";
import { useResource } from "../../hooks/useResource.js";
import Modal from "../ui/Modal.jsx";
import Button from "../ui/Button.jsx";
import { Field, SelectField, TextArea } from "../ui/Field.jsx";
import { ErrorNotice } from "../ui/Notice.jsx";

const toLocalInput = (d) => (d ? new Date(new Date(d).getTime() - new Date(d).getTimezoneOffset() * 60000).toISOString().slice(0, 16) : "");

export function ScheduleDialog({ item, workstations = [], defaultWorkstationId, onClose, onSaved }) {
  const technicians = useResource(() => api.listTechnicians(), [], { initial: [] });
  const [workstationId, setWorkstationId] = useState(item?.workstationId || defaultWorkstationId || workstations[0]?.id || "");
  const [title, setTitle] = useState(item?.title || "");
  const [description, setDescription] = useState(item?.description || "");
  const [when, setWhen] = useState(toLocalInput(item?.scheduledFor));
  const [technicianId, setTechnicianId] = useState(item?.technician?.id || "");
  const [priority, setPriority] = useState(item?.priority || "normal");
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const scheduledFor = when ? new Date(when).toISOString() : undefined;
      if (item) {
        await api.updateMaintenance(item.id, {
          scheduledFor,
          technicianId: technicianId || null,
          priority,
          ...(item.status === "recommended" && scheduledFor ? { status: "scheduled" } : {})
        });
      } else {
        await api.createMaintenance({ workstationId, title, description, scheduledFor, technicianId: technicianId || undefined, priority });
      }
      onSaved();
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      wide
      title={item ? "Schedule maintenance" : "New maintenance task"}
      subtitle={item ? `${item.title} — ${item.workstationName}` : undefined}
      onClose={onClose}
    >
      <form onSubmit={submit} className="space-y-4">
        {!item && (
          <>
            <SelectField label="Computer" value={workstationId} onChange={setWorkstationId}>
              {workstations.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name} ({w.id})
                </option>
              ))}
            </SelectField>
            <Field label="Task" value={title} onChange={setTitle} placeholder="e.g. Clean fans and heatsink" minLength={3} />
            <TextArea label="Details" value={description} onChange={setDescription} />
          </>
        )}
        <div className="grid grid-cols-2 gap-3">
          <Field label="Date and time" type="datetime-local" required={Boolean(item)} value={when} onChange={setWhen} />
          <SelectField label="Priority" value={priority} onChange={setPriority}>
            <option value="low">Low</option>
            <option value="normal">Normal</option>
            <option value="high">High</option>
          </SelectField>
        </div>
        <SelectField label="Technician" value={technicianId} onChange={setTechnicianId}>
          <option value="">Unassigned</option>
          {technicians.data.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name} ({t.role})
            </option>
          ))}
        </SelectField>
        <ErrorNotice error={error} />
        <div className="flex gap-3 pt-1">
          <Button type="button" variant="ghost" className="flex-1" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" className="flex-1" disabled={busy}>
            {busy ? "Saving…" : item ? "Save schedule" : "Create task"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

export function CompleteDialog({ item, onClose, onSaved }) {
  const [notes, setNotes] = useState("");
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api.updateMaintenance(item.id, { status: "completed", completionNotes: notes || undefined });
      onSaved();
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title="Mark as completed" subtitle={`${item.title} — ${item.workstationName}`} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <TextArea label="What was done?" value={notes} onChange={setNotes} placeholder="e.g. Replaced the drive and restored the image" />
        <ErrorNotice error={error} />
        <div className="flex gap-3">
          <Button type="button" variant="ghost" className="flex-1" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" className="flex-1" disabled={busy}>
            {busy ? "Saving…" : "Complete"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
