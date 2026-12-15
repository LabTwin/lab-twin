import { useState } from "react";
import Card from "../components/ui/Card.jsx";
import Modal from "../components/ui/Modal.jsx";
import Button from "../components/ui/Button.jsx";
import { ErrorNotice } from "../components/ui/Notice.jsx";
import { useResource } from "../hooks/useResource.js";
import { useAuth } from "../context/AuthContext.jsx";
import { api } from "../services/api.js";
import { formatDateTime } from "../utils/format.js";

const ROLES = [
  ["viewer", "Viewer"],
  ["technician", "Technician"],
  ["admin", "Admin"]
];
const HELP = {
  viewer: "Can view every page. Cannot change anything.",
  technician: "Viewer rights, plus acknowledge/resolve alerts and manage maintenance.",
  admin: "Everything, plus workstations, enrollment codes, settings and users."
};

export default function Users() {
  const { user: me } = useAuth();
  const { data: users, error, refetch } = useResource(() => api.listUsers(), [], { initial: [] });
  const [actionError, setActionError] = useState(null);
  const [reset, setReset] = useState(null);
  const [copied, setCopied] = useState(false);

  async function change(id, body) {
    setActionError(null);
    try {
      await api.updateUser(id, body);
      refetch();
    } catch (err) {
      setActionError(err);
    }
  }

  async function resetPassword(person) {
    if (
      !window.confirm(
        `Reset the password for ${person.name}? They will be signed out and must choose a new password at their next sign-in.`
      )
    )
      return;
    setActionError(null);
    try {
      const { temporaryPassword } = await api.resetUserPassword(person.id);
      setCopied(false);
      setReset({ name: person.name, temporaryPassword });
    } catch (err) {
      setActionError(err);
    }
  }

  async function copyTemporary() {
    try {
      await navigator.clipboard.writeText(reset.temporaryPassword);
      setCopied(true);
    } catch {
      // Clipboard access can be denied; the password stays on screen to copy by hand.
    }
  }

  return (
    <div className="space-y-5">
      <Card>
        <p className="text-sm text-forest/60">
          New sign-ups start as <b>Viewer</b>. Promote people here. Role changes apply immediately and sign the person out so the new role
          takes effect. If someone forgets their password, use Reset password.
        </p>
        <ul className="mt-3 text-xs text-forest/50 space-y-1">
          {ROLES.map(([k, l]) => (
            <li key={k}>
              <b>{l}:</b> {HELP[k]}
            </li>
          ))}
        </ul>
      </Card>
      <ErrorNotice error={error || actionError} />
      <Card padded={false}>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs uppercase tracking-wide text-forest/45">
                <th className="px-5 py-3 font-medium">Name</th>
                <th className="px-3 py-3 font-medium">Email</th>
                <th className="px-3 py-3 font-medium">Role</th>
                <th className="px-3 py-3 font-medium">Last sign-in</th>
                <th className="px-5 py-3 font-medium">Account</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-forest/5">
              {users.map((u) => {
                const self = u.id === me.id;
                return (
                  <tr key={u.id} className={u.active ? "" : "opacity-55"}>
                    <td className="px-5 py-3 font-medium text-forest">
                      {u.name}
                      {self && <span className="text-forest/40 font-normal"> (you)</span>}
                    </td>
                    <td className="px-3 py-3 text-forest/65">{u.email}</td>
                    <td className="px-3 py-3">
                      <select
                        aria-label={`Role for ${u.name}`}
                        value={u.role}
                        disabled={self}
                        onChange={(e) => change(u.id, { role: e.target.value })}
                        className="bg-cream-dim border border-forest/10 rounded-lg px-2.5 py-1.5 text-sm"
                      >
                        {ROLES.map(([k, l]) => (
                          <option key={k} value={k}>
                            {l}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-3 py-3 text-forest/55">{formatDateTime(u.lastLoginAt)}</td>
                    <td className="px-5 py-3 whitespace-nowrap">
                      <button
                        disabled={self}
                        onClick={() => change(u.id, { active: !u.active })}
                        className="text-xs font-medium text-teal-dark hover:underline disabled:text-forest/30 disabled:no-underline"
                      >
                        {u.active ? "Deactivate" : "Reactivate"}
                      </button>
                      <button
                        disabled={self}
                        onClick={() => resetPassword(u)}
                        aria-label={`Reset password for ${u.name}`}
                        className="ml-4 text-xs font-medium text-teal-dark hover:underline disabled:text-forest/30 disabled:no-underline"
                      >
                        Reset password
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>
      {reset && (
        <Modal title="Temporary password" subtitle={`For ${reset.name}. It is shown only once.`} onClose={() => setReset(null)}>
          <p className="font-data text-lg text-center tracking-wider bg-cream-dim rounded-xl py-3 select-all">{reset.temporaryPassword}</p>
          <p className="text-xs text-forest/55 mt-3">
            Give it to them in person or by a trusted channel. They are signed out everywhere and must choose their own password when they
            sign in with it.
          </p>
          <div className="flex gap-3 mt-5">
            <Button type="button" variant="ghost" className="flex-1" onClick={copyTemporary}>
              {copied ? "Copied" : "Copy"}
            </Button>
            <Button type="button" variant="primary" className="flex-1" onClick={() => setReset(null)}>
              Done
            </Button>
          </div>
        </Modal>
      )}
    </div>
  );
}
