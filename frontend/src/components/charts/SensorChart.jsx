import { useId } from "react";
import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip, CartesianGrid, Legend } from "recharts";
import { tickLabel } from "../../utils/format.js";

export default function SensorChart({ data, series, unit = "", range = "24h", domain, height = 180, formatValue }) {
  const fmt = formatValue || ((v) => `${v}${unit}`);
  const uid = useId().replace(/:/g, "");
  return (
    <ResponsiveContainer width="100%" height={height}>
      <AreaChart data={data} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
        <defs>
          {series.map((s) => (
            <linearGradient key={s.key} id={`fill-${uid}-${s.key}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={s.color} stopOpacity={0.35} />
              <stop offset="100%" stopColor={s.color} stopOpacity={0} />
            </linearGradient>
          ))}
        </defs>
        <CartesianGrid stroke="#1A312C" strokeOpacity={0.06} vertical={false} />
        <XAxis
          dataKey="ts"
          type="number"
          scale="time"
          domain={["dataMin", "dataMax"]}
          tickFormatter={(ts) => tickLabel(ts, range)}
          tick={{ fontSize: 11, fill: "#1A312C99" }}
          axisLine={false}
          tickLine={false}
          minTickGap={36}
        />
        <YAxis
          tick={{ fontSize: 11, fill: "#1A312C99" }}
          axisLine={false}
          tickLine={false}
          width={40}
          domain={domain || ["auto", "auto"]}
        />
        <Tooltip
          contentStyle={{ borderRadius: 12, border: "1px solid #42847522", fontSize: 12, fontFamily: "Inter, sans-serif" }}
          labelFormatter={(ts) => new Date(ts).toLocaleString()}
          formatter={(value, name) => [value === null || value === undefined ? "no reading" : fmt(value), name]}
          labelStyle={{ color: "#1A312C" }}
        />
        {series.length > 1 && <Legend wrapperStyle={{ fontSize: 12 }} />}
        {series.map((s) => (
          <Area
            key={s.key}
            type="monotone"
            dataKey={s.key}
            name={s.name}
            stroke={s.color}
            strokeWidth={2}
            fill={`url(#fill-${uid}-${s.key})`}
            connectNulls={false}
            isAnimationActive={false}
          />
        ))}
      </AreaChart>
    </ResponsiveContainer>
  );
}
