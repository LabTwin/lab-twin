import Card from "./Card.jsx";
import { SENSOR_STATUS_LABEL } from "../../utils/status.js";

export default function Metric({ label, value, hint, sensorStatus, sensorDetail, children }) {
  const missing = sensorStatus && sensorStatus !== "available";
  return (
    <Card className="!p-4">
      <p className="text-xs uppercase tracking-wide text-forest/50 font-medium">{label}</p>
      {missing ? (
        <>
          <p className="font-display text-lg font-semibold text-forest/45 mt-2">{SENSOR_STATUS_LABEL[sensorStatus] || sensorStatus}</p>
          {sensorDetail && <p className="text-xs text-forest/45 mt-1 leading-snug">{sensorDetail}</p>}
        </>
      ) : (
        <>
          <p className="font-display text-2xl font-semibold text-forest mt-2">{value}</p>
          {hint && <p className="text-xs text-forest/50 mt-1">{hint}</p>}
        </>
      )}
      {children && <div className="mt-3">{children}</div>}
    </Card>
  );
}
