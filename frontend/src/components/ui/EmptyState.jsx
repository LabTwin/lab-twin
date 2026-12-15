export default function EmptyState({ title, children, action }) {
  return (
    <div className="text-center py-12 px-4">
      <p className="font-display font-semibold text-forest">{title}</p>
      {children && <p className="text-sm text-forest/55 mt-1.5 max-w-md mx-auto">{children}</p>}
      {action && <div className="mt-4 flex justify-center">{action}</div>}
    </div>
  );
}
