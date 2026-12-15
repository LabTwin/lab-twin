import { useEffect } from "react";
import { NavLink } from "react-router-dom";
import { useAlertSummary, useBodyScrollLock } from "../../hooks/useApi.js";
import { useAuth } from "../../context/AuthContext.jsx";
import { initials, roleAtLeast } from "../../utils/format.js";

const NAV_ITEMS = [
  { to: "/", label: "Dashboard", icon: HomeIcon, end: true },
  { to: "/twin", label: "Digital Twin", icon: TwinIcon },
  { to: "/workstations", label: "Workstations", icon: GridIcon },
  { to: "/alerts", label: "Alerts", icon: BellIcon, badge: true },
  { to: "/analytics", label: "Analytics", icon: BarsIcon },
  { to: "/maintenance", label: "Maintenance", icon: CalendarIcon },
  { to: "/users", label: "Users", icon: UsersIcon, minimumRole: "admin" },
  { to: "/settings", label: "Settings", icon: GearIcon }
];

const ROLE_LABEL = {
  admin: "Admin",
  technician: "Technician",
  viewer: "Viewer"
};

export default function Sidebar({ open, onClose }) {
  const { data: summary } = useAlertSummary();
  const { user, logout } = useAuth();
  const noticeCount = summary.open;

  useBodyScrollLock(open);
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const items = NAV_ITEMS.filter((item) => !item.minimumRole || (user && roleAtLeast(user.role, item.minimumRole)));

  return (
    <>
      {open && (
        <div className="fixed inset-0 bg-forest/50 backdrop-blur-sm z-30 lg:hidden transition-opacity duration-300" onClick={onClose} />
      )}
      <aside
        className={`fixed inset-y-0 left-0 h-screen w-64 bg-forest text-cream flex flex-col z-40 transition-transform duration-300 ${
          open ? "translate-x-0" : "-translate-x-full lg:translate-x-0"
        }`}
      >
        <div className="flex items-center gap-3 px-6 py-6">
          <div className="w-9 h-9 rounded-xl bg-mint flex items-center justify-center">
            <span className="font-display font-bold text-forest text-sm">LT</span>
          </div>
          <div>
            <p className="font-display font-semibold leading-none">LabTwin</p>
            <p className="text-[11px] text-cream/50 mt-1">Health &amp; maintenance</p>
          </div>
        </div>

        <nav className="flex-1 px-3 space-y-1 overflow-y-auto" aria-label="Main">
          {items.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              onClick={onClose}
              className={({ isActive }) =>
                `flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl text-sm transition-colors ${
                  isActive ? "bg-mint text-forest font-medium" : "text-cream/70 hover:bg-cream/10 hover:text-cream"
                }`
              }
            >
              <span className="flex items-center gap-3">
                <item.icon className="w-4 h-4" />
                {item.label}
              </span>
              {item.badge && noticeCount > 0 && (
                <span className="bg-red-400 text-white text-[10px] font-semibold rounded-full min-w-5 h-5 px-1 flex items-center justify-center">
                  {noticeCount}
                </span>
              )}
            </NavLink>
          ))}
        </nav>

        <div className="px-4 py-4 border-t border-cream/10">
          {user && (
            <div className="flex items-center gap-3 px-2 py-2">
              <div className="w-8 h-8 rounded-full bg-mint flex items-center justify-center font-display text-xs font-semibold text-forest shrink-0">
                {initials(user.name)}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm truncate">{user.name}</p>
                <p className="text-[11px] text-cream/45">{ROLE_LABEL[user.role]}</p>
              </div>
              <button
                onClick={() => logout()}
                className="text-cream/50 hover:text-cream text-xs shrink-0"
                aria-label="Sign out"
                title="Sign out"
              >
                <LogoutIcon className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      </aside>
    </>
  );
}

function iconBase(props) {
  return {
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.8,
    strokeLinecap: "round",
    strokeLinejoin: "round",
    ...props
  };
}

function HomeIcon(props) {
  return (
    <svg {...iconBase(props)}>
      <path d="M3 11.5 12 4l9 7.5" />
      <path d="M5 10v9a1 1 0 0 0 1 1h4v-6h4v6h4a1 1 0 0 0 1-1v-9" />
    </svg>
  );
}
function TwinIcon(props) {
  return (
    <svg {...iconBase(props)}>
      <rect x="3" y="3" width="8" height="8" rx="1.5" />
      <rect x="13" y="13" width="8" height="8" rx="1.5" />
      <path d="M11 7h6a2 2 0 0 1 2 2v4M13 17H7a2 2 0 0 1-2-2v-4" />
    </svg>
  );
}
function GridIcon(props) {
  return (
    <svg {...iconBase(props)}>
      <rect x="3" y="3" width="7" height="7" rx="1.2" />
      <rect x="14" y="3" width="7" height="7" rx="1.2" />
      <rect x="3" y="14" width="7" height="7" rx="1.2" />
      <rect x="14" y="14" width="7" height="7" rx="1.2" />
    </svg>
  );
}
function CalendarIcon(props) {
  return (
    <svg {...iconBase(props)}>
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <path d="M3 10h18M8 3v4M16 3v4" />
    </svg>
  );
}
function BellIcon(props) {
  return (
    <svg {...iconBase(props)}>
      <path d="M6 9a6 6 0 0 1 12 0c0 5 2 6 2 6H4s2-1 2-6Z" />
      <path d="M10 20a2 2 0 0 0 4 0" />
    </svg>
  );
}
function BarsIcon(props) {
  return (
    <svg {...iconBase(props)}>
      <path d="M5 20V10M12 20V4M19 20v-7" />
    </svg>
  );
}
function GearIcon(props) {
  return (
    <svg {...iconBase(props)}>
      <circle cx="12" cy="12" r="3.2" />
      <path d="M19.4 13.5a1.7 1.7 0 0 0 .34 1.87l.06.06a2 2 0 1 1-2.87 2.87l-.06-.06a1.7 1.7 0 0 0-1.87-.34 1.7 1.7 0 0 0-1 1.55V19.6a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.11-1.55 1.7 1.7 0 0 0-1.87.34l-.06.06a2 2 0 1 1-2.87-2.87l.06-.06a1.7 1.7 0 0 0 .34-1.87 1.7 1.7 0 0 0-1.55-1H4.4a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.55-1.11 1.7 1.7 0 0 0-.34-1.87l-.06-.06a2 2 0 1 1 2.87-2.87l.06.06a1.7 1.7 0 0 0 1.87.34H10.5a1.7 1.7 0 0 0 1-1.55V4.4a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.55 1.7 1.7 0 0 0 1.87-.34l.06-.06a2 2 0 1 1 2.87 2.87l-.06.06a1.7 1.7 0 0 0-.34 1.87V10.5a1.7 1.7 0 0 0 1.55 1h.1a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.55 1Z" />
    </svg>
  );
}
function LogoutIcon(props) {
  return (
    <svg {...iconBase(props)}>
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
      <path d="M16 17l5-5-5-5" />
      <path d="M21 12H9" />
    </svg>
  );
}

function UsersIcon(props) {
  return (
    <svg {...iconBase(props)}>
      <circle cx="9" cy="8" r="3.2" />
      <path d="M3 20a6 6 0 0 1 12 0" />
      <path d="M16 5.2a3.2 3.2 0 0 1 0 5.6M17.5 14.2A6 6 0 0 1 21 20" />
    </svg>
  );
}
