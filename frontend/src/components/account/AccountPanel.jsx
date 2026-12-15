import { useState } from "react";
import { useAuth } from "../../context/AuthContext.jsx";
import Button from "../ui/Button.jsx";
import Notice from "../ui/Notice.jsx";
import { PasswordField } from "../ui/Field.jsx";

export default function AccountPanel() {
  const { user, changePassword, logoutEverywhere } = useAuth();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [changed, setChanged] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setError("");
    setChanged(false);
    if (next !== confirm) {
      setError("The two new passwords do not match.");
      return;
    }
    setBusy(true);
    try {
      await changePassword(current, next);
      setCurrent("");
      setNext("");
      setConfirm("");
      setChanged(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function signOutEverywhere() {
    if (!window.confirm("Sign out of LabTwin on every device, including this one?")) return;
    try {
      await logoutEverywhere();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="space-y-6">
      <dl className="text-sm grid grid-cols-[6rem_1fr] gap-y-2">
        <dt className="text-forest/50">Name</dt>
        <dd>{user.name}</dd>
        <dt className="text-forest/50">Email</dt>
        <dd className="break-all">{user.email}</dd>
        <dt className="text-forest/50">Role</dt>
        <dd className="capitalize">{user.role}</dd>
      </dl>

      <form onSubmit={submit} className="max-w-md space-y-4" aria-labelledby="password-heading">
        <h3 id="password-heading" className="text-xs uppercase tracking-wide text-forest/50 font-medium">
          Change password
        </h3>
        <PasswordField label="Current password" value={current} onChange={setCurrent} autoComplete="current-password" />
        <PasswordField
          label="New password"
          value={next}
          onChange={setNext}
          autoComplete="new-password"
          minLength={8}
          hint="8 to 128 characters. Avoid common passwords and your email address."
        />
        <PasswordField label="Repeat new password" value={confirm} onChange={setConfirm} autoComplete="new-password" minLength={8} />
        {error && <Notice tone="error">{error}</Notice>}
        {changed && <Notice tone="ok">Password changed. Other devices were signed out; this one stays signed in.</Notice>}
        <Button type="submit" variant="primary" disabled={busy}>
          {busy ? "Saving…" : "Change password"}
        </Button>
      </form>

      <div className="border-t border-forest/10 pt-4">
        <p className="text-sm text-forest/60">
          Used a shared computer, or lost a device? Sign out everywhere to end every session on your account.
        </p>
        <Button type="button" variant="ghost" className="mt-3" onClick={signOutEverywhere}>
          Sign out everywhere
        </Button>
      </div>
    </div>
  );
}
