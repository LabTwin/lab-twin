export default function StatPill({ label, value, hint, tone = "default" }) {
  const tones = {
    default: "bg-cream-soft",
    mint: "bg-mint-light/50",
    warn: "bg-orange-100/60"
  };

  return (
    <div className={`rounded-xl2 border border-forest/5 p-5 shadow-card ${tones[tone]}`}>
      <p className="text-xs uppercase tracking-wide text-forest/50 font-medium">{label}</p>
      <p className="font-display text-3xl font-semibold text-forest mt-2">{value}</p>
      {hint && <p className="text-xs text-forest/50 mt-1">{hint}</p>}
    </div>
  );
}
