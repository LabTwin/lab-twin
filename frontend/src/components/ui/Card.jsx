export default function Card({ children, className = "", padded = true }) {
  return (
    <div className={`bg-cream-soft border border-forest/5 rounded-xl2 shadow-card ${padded ? "p-5" : ""} ${className}`}>{children}</div>
  );
}
