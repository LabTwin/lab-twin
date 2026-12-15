import Card from "../ui/Card.jsx";

export default function Section({ title, note, children }) {
  return (
    <Card>
      <h2 className="font-display font-semibold text-forest">{title}</h2>
      {note && <p className="text-sm text-forest/50 mt-1">{note}</p>}
      <div className="mt-4">{children}</div>
    </Card>
  );
}
