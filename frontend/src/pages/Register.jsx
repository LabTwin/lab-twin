import { useEffect, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";
import Button from "../components/ui/Button.jsx";
import { Field, PasswordField } from "../components/ui/Field.jsx";
import { AuthShell } from "./Login.jsx";

export default function Register() {
  const { user, loading, register } = useAuth();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    document.title = "Create account · LabTwin";
  }, []);

  if (!loading && user) return <Navigate to="/" replace />;

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      await register(name, email, password);
    } catch (err) {
      setError(err.details?.length ? `${err.message}: ${err.details.join(", ")}` : err.message);
      setSubmitting(false);
    }
  }

  return (
    <AuthShell>
      <h1 className="font-display text-2xl font-semibold text-forest">Create an account</h1>
      <p className="text-sm text-forest/55 mt-1.5">New accounts can view everything. An administrator can give you more access later.</p>

      <form onSubmit={handleSubmit} className="mt-6 space-y-4">
        <Field label="Full name" value={name} onChange={setName} placeholder="Your name" autoComplete="name" autoFocus />
        <Field label="Email" type="email" value={email} onChange={setEmail} placeholder="you@lab.edu" autoComplete="username" />
        <PasswordField
          label="Password"
          value={password}
          onChange={setPassword}
          autoComplete="new-password"
          minLength={8}
          hint="8 to 128 characters. Avoid common passwords and your email address."
        />
        {error && (
          <p role="alert" className="text-sm text-red-700 bg-red-50 rounded-lg px-3 py-2">
            {error}
          </p>
        )}
        <Button type="submit" variant="primary" className="w-full" disabled={submitting}>
          {submitting ? "Creating account…" : "Create account"}
        </Button>
      </form>

      <p className="text-sm text-forest/55 mt-6 text-center">
        Already have an account?{" "}
        <Link to="/login" className="text-teal-dark font-medium hover:underline">
          Sign in
        </Link>
      </p>
    </AuthShell>
  );
}
