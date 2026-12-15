import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import WorkstationCard from "../components/workstation/WorkstationCard.jsx";
import AddComputerModal from "../components/workstation/AddComputerModal.jsx";
import Button from "../components/ui/Button.jsx";
import Card from "../components/ui/Card.jsx";
import EmptyState from "../components/ui/EmptyState.jsx";
import { ErrorNotice } from "../components/ui/Notice.jsx";
import RoleGate from "../components/layout/RoleGate.jsx";
import { useWorkstations } from "../hooks/useApi.js";
import { useLocalPref } from "../hooks/useLocalPref.js";

const FILTERS = [
  { key: "all", label: "All" },
  { key: "online", label: "Online" },
  { key: "offline", label: "Offline" },
  { key: "disconnected", label: "Disconnected" },
  { key: "waiting", label: "Waiting" },
  { key: "attention", label: "Needs attention" }
];

export default function Workstations() {
  const [params, setParams] = useSearchParams();
  const [showDemo] = useLocalPref("labtwin_show_demo", false);
  const { data: workstations, error, loading } = useWorkstations(showDemo ? "include" : undefined);
  const [filter, setFilter] = useState("all");
  const [query, setQuery] = useState(params.get("q") || "");
  const [showAdd, setShowAdd] = useState(params.get("add") === "1");

  useEffect(() => {
    setQuery(params.get("q") || "");
  }, [params]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return workstations.filter((w) => {
      const matchesFilter =
        filter === "all" || (filter === "attention" ? ["warning", "critical"].includes(w.health.status) : w.connection.state === filter);
      const hay = `${w.name} ${w.id} ${w.lab} ${w.hardware.hostname || ""} ${w.hardware.os || ""}`.toLowerCase();
      return matchesFilter && (!q || hay.includes(q));
    });
  }, [workstations, filter, query]);

  return (
    <div className="space-y-5">
      <ErrorNotice error={error} />
      <div className="flex flex-col sm:flex-row sm:items-center gap-3 justify-between">
        <div className="flex flex-wrap gap-2">
          {FILTERS.map((f) => (
            <button
              key={f.key}
              onClick={() => setFilter(f.key)}
              aria-pressed={filter === f.key}
              className={`px-3.5 py-1.5 rounded-full text-sm font-medium transition-colors ${filter === f.key ? "bg-forest text-cream" : "bg-cream-soft text-forest/60 border border-forest/10 hover:text-forest"}`}
            >
              {f.label}
            </button>
          ))}
        </div>
        <div className="flex gap-3">
          <input
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setParams(e.target.value ? { q: e.target.value } : {}, { replace: true });
            }}
            aria-label="Search workstations"
            placeholder="Search name, ID, host or OS"
            className="bg-cream-soft border border-forest/10 rounded-full px-4 py-2 text-sm outline-none focus-visible:border-teal w-full sm:w-64"
          />
          <RoleGate minimumRole="admin">
            <Button variant="accent" onClick={() => setShowAdd(true)} className="shrink-0">
              Add a computer
            </Button>
          </RoleGate>
        </div>
      </div>

      <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
        {filtered.map((w) => (
          <WorkstationCard key={w.id} workstation={w} />
        ))}
      </div>

      {!loading && workstations.length === 0 && !error && (
        <Card>
          <EmptyState title="No computers registered yet">
            Computers appear here after the LabTwin agent is installed on them and enrolled with a code. Nothing is simulated.
          </EmptyState>
        </Card>
      )}
      {workstations.length > 0 && filtered.length === 0 && (
        <p className="text-center text-forest/50 py-16">No workstations match this search or filter.</p>
      )}

      {showAdd && (
        <AddComputerModal
          onClose={() => {
            setShowAdd(false);
            if (params.get("add")) setParams({}, { replace: true });
          }}
        />
      )}
    </div>
  );
}
