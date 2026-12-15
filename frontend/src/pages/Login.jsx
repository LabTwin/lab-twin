import { useEffect, useState } from "react";
import { Link, Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";
import Button from "../components/ui/Button.jsx";
import { Field, PasswordField } from "../components/ui/Field.jsx";

export function AuthShell({ children }) {
  return (
    <main className="min-h-screen bg-cream flex items-center justify-center px-5 py-10">
      <div className="w-full max-w-sm">
        <div className="flex items-center gap-3 justify-center mb-8">
          <div className="w-10 h-10 rounded-xl bg-mint flex items-center justify-center">
            <span className="font-display font-bold text-forest text-sm">LT</span>
          </div>
          <div>
            <p className="font-display font-semibold text-forest leading-none">LabTwin</p>
            <p className="text-[11px] text-forest/45 mt-1">Health &amp; maintenance</p>
          </div>
        </div>
        <div className="bg-cream-soft border border-forest/5 rounded-xl2 shadow-soft p-7">{children}</div>
      </div>
    </main>
  );
}

export default function Login() {
  const { user, loading, login } = useAuth();
  const location = useLocation();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const from = location.state?.from?.pathname || "/";

  useEffect(() => {
    document.title = "Sign in · LabTwin";
  }, []);

  if (!loading && user) return <Navigate to={from} replace />;

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      await login(email, password);
    } catch (err) {
      setError(err.message);
      setSubmitting(false);
    }
  }

  return (
    <AuthShell>
      <h1 className="font-display text-2xl font-semibold text-forest">Sign in</h1>
      <p className="text-sm text-forest/55 mt-1.5">See the live state of the lab and manage its computers.</p>

      <form onSubmit={handleSubmit} className="mt-6 space-y-4">
        <Field label="Email" type="email" value={email} onChange={setEmail} placeholder="you@lab.edu" autoComplete="username" autoFocus />
        <PasswordField label="Password" value={password} onChange={setPassword} autoComplete="current-password" />
        {error && (
          <p role="alert" className="text-sm text-red-700 bg-red-50 rounded-lg px-3 py-2">
            {error}
          </p>
        )}
        <Button type="submit" variant="primary" className="w-full" disabled={submitting}>
          {submitting ? "Signing in…" : "Sign in"}
        </Button>
      </form>

      <p className="text-xs text-forest/50 mt-5 leading-relaxed">Forgot your password? Ask a lab administrator to reset it for you.</p>
      <p className="text-sm text-forest/55 mt-5 text-center">
        New to the lab?{" "}
        <Link to="/register" className="text-teal-dark font-medium hover:underline">
          Create an account
        </Link>
      </p>
    </AuthShell>
  );
}
