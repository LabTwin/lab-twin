export default function DemoBadge({ className = "" }) {
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold tracking-wide bg-amber-100 text-amber-800 ${className}`}
    >
      DEMO
    </span>
  );
}
