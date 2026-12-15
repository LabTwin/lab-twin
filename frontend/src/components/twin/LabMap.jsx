import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { STATUS, NO_STATUS } from "../../utils/status.js";
import { layoutNodes } from "../../utils/layout.js";
import { timeAgo } from "../../utils/format.js";
import { usePrefersReducedMotion } from "../../hooks/usePrefersReducedMotion.js";

function colorFor(w) {
  const state = w.connection.state;
  if (state === "disconnected") return "#c3503f";
  if (state === "waiting" || state === "offline") return NO_STATUS.ring;
  return (STATUS[w.health.status] || NO_STATUS).ring;
}

function PcGlyph({ cx, cy, color, scale, pulsing, dim }) {
  const w = 7.4 * scale,
    h = 5.2 * scale;
  const x = cx - w / 2,
    y = cy - h / 2 - 0.5;
  return (
    <g opacity={dim ? 0.7 : 1}>
      <rect x={x} y={y} width={w} height={h} rx={0.6} fill="#1A312C" />
      <rect x={x + 0.55} y={y + 0.55} width={w - 1.1} height={h - 1.5} rx={0.4} fill={color} fillOpacity={0.9}>
        {pulsing && <animate attributeName="fill-opacity" values="0.9;0.4;0.9" dur="1.6s" repeatCount="indefinite" />}
      </rect>
      <rect x={cx - 0.9 * scale} y={y + h} width={1.8 * scale} height={0.8 * scale} fill="#1A312C" />
      <rect x={cx - 2.1 * scale} y={y + h + 0.75 * scale} width={4.2 * scale} height={0.55 * scale} rx={0.25} fill="#1A312C" />
    </g>
  );
}

export default function LabMap({ workstations, compact = false }) {
  const [hovered, setHovered] = useState(null);
  const navigate = useNavigate();
  const reduced = usePrefersReducedMotion();
  const hub = { x: 50, y: 50 };
  const nodes = layoutNodes(workstations.map((w) => w.id));
  const pos = (id) => nodes[id];
  const hoveredWs = workstations.find((w) => w.id === hovered);

  const legend = [
    ...Object.values(STATUS).map((s) => ({ key: s.key, label: s.label, color: s.ring })),
    { key: "disc", label: "Disconnected", color: "#c3503f" },
    { key: "none", label: "Offline / waiting", color: NO_STATUS.ring }
  ];

  return (
    <div className="relative w-full">
      <svg
        viewBox="0 0 100 100"
        className={`w-full ${compact ? "h-[280px]" : "h-[440px]"} rounded-xl2`}
        role="img"
        aria-label="Map of monitored workstations"
      >
        <rect x="0" y="0" width="100" height="100" fill="#FFFAF1" />
        {Array.from({ length: 9 }).map((_, i) => (
          <line
            key={`v${i}`}
            x1={(i + 1) * 10}
            y1="0"
            x2={(i + 1) * 10}
            y2="100"
            stroke="#1A312C"
            strokeOpacity="0.035"
            strokeWidth="0.3"
          />
        ))}
        {Array.from({ length: 9 }).map((_, i) => (
          <line
            key={`h${i}`}
            x1="0"
            y1={(i + 1) * 10}
            x2="100"
            y2={(i + 1) * 10}
            stroke="#1A312C"
            strokeOpacity="0.035"
            strokeWidth="0.3"
          />
        ))}

        {workstations.map((w) => (
          <line
            key={`wire-${w.id}`}
            x1={hub.x}
            y1={hub.y}
            x2={pos(w.id).x}
            y2={pos(w.id).y}
            stroke={colorFor(w)}
            strokeOpacity={hovered === w.id ? 0.55 : 0.16}
            strokeWidth={hovered === w.id ? 0.6 : 0.35}
            strokeDasharray={w.connection.state === "disconnected" ? "1.2 1.2" : undefined}
            style={{ transition: "all 0.25s ease" }}
          />
        ))}

        <circle cx={hub.x} cy={hub.y} r="4.6" fill="#1A312C" />
        {!reduced && (
          <circle cx={hub.x} cy={hub.y} r="4.6" fill="none" stroke="#89D7B7" strokeWidth="0.5">
            <animate attributeName="r" values="4.6;8;4.6" dur="2.6s" repeatCount="indefinite" />
            <animate attributeName="opacity" values="0.7;0;0.7" dur="2.6s" repeatCount="indefinite" />
          </circle>
        )}
        <text
          x={hub.x}
          y={hub.y + 1.4}
          textAnchor="middle"
          fontSize="2.6"
          fill="#FFF4E1"
          fontFamily="Space Grotesk, sans-serif"
          fontWeight="600"
        >
          TWIN
        </text>

        {workstations.map((w) => {
          const p = pos(w.id);
          const color = colorFor(w);
          const alarming = w.connection.state === "disconnected" || ["warning", "critical"].includes(w.health.status);
          return (
            <g
              key={w.id}
              tabIndex={0}
              role="link"
              aria-label={`${w.name}: ${w.connection.state}`}
              onMouseEnter={() => setHovered(w.id)}
              onMouseLeave={() => setHovered(null)}
              onFocus={() => setHovered(w.id)}
              onBlur={() => setHovered(null)}
              onClick={() => navigate(`/workstations/${w.id}`)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  navigate(`/workstations/${w.id}`);
                }
              }}
              className="cursor-pointer"
            >
              <circle cx={p.x} cy={p.y} r="6" fill={color} fillOpacity="0.14" />
              <PcGlyph
                cx={p.x}
                cy={p.y}
                color={color}
                scale={hovered === w.id ? 1.35 : 1}
                pulsing={alarming && !reduced}
                dim={["waiting", "offline"].includes(w.connection.state)}
              />
              {alarming && !reduced && (
                <circle cx={p.x} cy={p.y} r="3.6" fill="none" stroke={color} strokeWidth="0.4">
                  <animate attributeName="r" values="3.6;7;3.6" dur="1.8s" repeatCount="indefinite" />
                  <animate attributeName="opacity" values="0.8;0;0.8" dur="1.8s" repeatCount="indefinite" />
                </circle>
              )}
              {!compact && (
                <text
                  x={p.x}
                  y={p.y + 8.4}
                  textAnchor="middle"
                  fontSize="2.3"
                  fill="#1A312C"
                  fillOpacity="0.7"
                  fontFamily="Inter, sans-serif"
                >
                  {w.name.length > 16 ? `${w.name.slice(0, 15)}…` : w.name}
                </text>
              )}
            </g>
          );
        })}
      </svg>

      {workstations.length === 0 && (
        <p className="absolute inset-x-0 top-[62%] text-center text-sm text-forest/50">
          No computers yet. They appear here as soon as an agent enrolls.
        </p>
      )}

      {hoveredWs && (
        <div
          className="absolute bg-forest text-cream text-xs rounded-xl px-3 py-2 shadow-soft pointer-events-none z-10"
          style={{ left: `${pos(hoveredWs.id).x}%`, top: `${pos(hoveredWs.id).y}%`, transform: "translate(-50%, -150%)" }}
        >
          <p className="font-medium">{hoveredWs.name}</p>
          <p className="text-cream/60 mt-0.5">
            {hoveredWs.connection.state === "online" && hoveredWs.health.score !== null
              ? `Health ${hoveredWs.health.score}`
              : `${hoveredWs.connection.state} · synced ${timeAgo(hoveredWs.connection.lastSyncAt)}`}
          </p>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-4 mt-3 px-1">
        {legend.map((s) => (
          <div key={s.key} className="flex items-center gap-1.5 text-xs text-forest/60">
            <span className="w-2 h-2 rounded-full" style={{ background: s.color }} />
            {s.label}
          </div>
        ))}
      </div>
    </div>
  );
}
