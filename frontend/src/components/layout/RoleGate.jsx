import { useAuth } from "../../context/AuthContext.jsx";
import { roleAtLeast } from "../../utils/format.js";

export default function RoleGate({ minimumRole = "technician", children, fallback = null }) {
  const { user } = useAuth();
  if (!user || !roleAtLeast(user.role, minimumRole)) return fallback;
  return children;
}
