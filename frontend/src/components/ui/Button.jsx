export default function Button({ children, variant = "primary", className = "", ...props }) {
  const base =
    "inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full text-sm font-medium transition-all duration-200 focus-visible:outline-none";

  const variants = {
    primary: "bg-forest text-cream hover:bg-forest-light shadow-card",
    accent: "bg-mint text-forest hover:bg-mint-dark shadow-card",
    ghost: "bg-transparent text-forest hover:bg-forest/5 border border-forest/15",
    soft: "bg-cream-dim text-forest hover:bg-mint-light/60"
  };

  return (
    <button className={`${base} ${variants[variant]} ${className}`} {...props}>
      {children}
    </button>
  );
}
