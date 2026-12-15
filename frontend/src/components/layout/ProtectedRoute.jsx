import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../../context/AuthContext.jsx";
import { roleAtLeast } from "../../utils/format.js";

export default function ProtectedRoute({ children, minimumRole = "viewer" }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="min-h-screen bg-cream flex items-center justify-center">
        <p className="text-sm text-forest/50">Loading LabTwin…</p>
      </div>
    );
  }
  if (!user) return <Navigate to="/login" state={{ from: location }} replace />;
  if (user.mustChangePassword && location.pathname !== "/settings") return <Navigate to="/settings" replace />;
  if (!roleAtLeast(user.role, minimumRole)) return <Navigate to="/" replace />;
  return children;
}
