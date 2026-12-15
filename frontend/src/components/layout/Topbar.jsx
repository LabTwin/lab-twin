import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../../context/AuthContext.jsx";
import { initials } from "../../utils/format.js";

export default function Topbar({ onMenuClick, title, subtitle }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [query, setQuery] = useState("");

  function search(e) {
    e.preventDefault();
    const q = query.trim();
    navigate(q ? `/workstations?q=${encodeURIComponent(q)}` : "/workstations");
  }

  return (
    <header className="sticky top-0 z-20 bg-cream/85 backdrop-blur border-b border-forest/5">
      <div className="flex items-center justify-between gap-4 px-5 lg:px-8 py-4">
        <div className="flex items-center gap-3">
          <button
            onClick={onMenuClick}
            className="lg:hidden w-9 h-9 rounded-full bg-cream-soft border border-forest/10 flex items-center justify-center"
            aria-label="Open menu"
          >
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="#1A312C" strokeWidth="2" strokeLinecap="round">
              <path d="M4 7h16M4 12h16M4 17h16" />
            </svg>
          </button>
          <div>
            <h1 className="font-display text-xl font-semibold text-forest">{title}</h1>
            {subtitle && <p className="text-sm text-forest/50 mt-0.5">{subtitle}</p>}
          </div>
        </div>

        <div className="flex items-center gap-3">
          <form
            onSubmit={search}
            className="hidden md:flex items-center gap-2 bg-cream-soft border border-forest/10 rounded-full px-4 py-2 w-64"
            role="search"
          >
            <svg
              viewBox="0 0 24 24"
              width="15"
              height="15"
              fill="none"
              stroke="#1A312C"
              strokeOpacity="0.4"
              strokeWidth="2"
              aria-hidden="true"
            >
              <circle cx="11" cy="11" r="7" />
              <path d="m21 21-4.3-4.3" />
            </svg>
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label="Search workstations"
              placeholder="Search a workstation"
              className="bg-transparent text-sm outline-none placeholder:text-forest/35 w-full"
            />
          </form>
          <div
            className="w-9 h-9 rounded-full bg-mint flex items-center justify-center font-display text-sm font-semibold text-forest"
            title={user?.name}
          >
            {user ? initials(user.name) : "?"}
          </div>
        </div>
      </div>
    </header>
  );
}
