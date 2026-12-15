export default function Segmented({ options, value, onChange, className = "" }) {
  return (
    <div className={`flex flex-wrap gap-2 ${className}`} role="group">
      {options.map((o) => (
        <button
          key={o.key}
          type="button"
          aria-pressed={value === o.key}
          onClick={() => onChange(o.key)}
          className={`px-3.5 py-1.5 rounded-full text-sm font-medium transition-colors ${
            value === o.key ? "bg-forest text-cream" : "bg-cream-soft text-forest/60 border border-forest/10 hover:text-forest"
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
