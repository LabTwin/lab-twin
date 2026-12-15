const TONES = {
  warn: "bg-amber-50 border-amber-200 text-amber-800",
  error: "bg-red-50 border-red-200 text-red-700",
  info: "bg-cream-dim border-forest/10 text-forest/70",
  ok: "bg-mint-light/60 border-mint text-teal-dark"
};

export default function Notice({ tone = "info", children, className = "" }) {
  return (
    <div role={tone === "error" ? "alert" : undefined} className={`border text-sm rounded-xl px-4 py-3 ${TONES[tone]} ${className}`}>
      {children}
    </div>
  );
}

export function ErrorNotice({ error, className = "" }) {
  if (!error) return null;
  const db = error.code === "DB_UNAVAILABLE";
  return (
    <Notice tone="error" className={className}>
      {db
        ? "The database (MongoDB) is not reachable, so no data can be shown right now. Start MongoDB and this page will recover by itself."
        : error.message}
    </Notice>
  );
}
