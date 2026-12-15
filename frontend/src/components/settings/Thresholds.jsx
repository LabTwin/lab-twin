import { useEffect, useState } from "react";
import Button from "../ui/Button.jsx";
import Notice, { ErrorNotice } from "../ui/Notice.jsx";
import { Field } from "../ui/Field.jsx";
import { api } from "../../services/api.js";
import { THRESHOLD_FIELDS, MAX_SUSTAIN_SEC } from "./thresholdFields.js";

export default function Thresholds({ settings, onSaved }) {
  const [values, setValues] = useState({});
  const [error, setError] = useState(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    setValues(structuredClone(settings.thresholds));
  }, [settings]);

  function change(group, key, value) {
    setSaved(false);
    setValues((current) => ({ ...current, [group]: { ...current[group], [key]: value } }));
  }

  async function persist(thresholds) {
    setError(null);
    setSaved(false);
    try {
      await api.saveSettings({ thresholds });
      setSaved(true);
      onSaved();
    } catch (err) {
      setError(err);
    }
  }

  function save(event) {
    event.preventDefault();
    const numeric = {};
    for (const [group, key] of THRESHOLD_FIELDS) {
      numeric[group] ??= {};
      numeric[group][key] = Number(values[group][key]);
    }
    persist(numeric);
  }

  return (
    <form onSubmit={save}>
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {THRESHOLD_FIELDS.map(([group, key, label, unit]) => (
          <Field
            key={`${group}.${key}`}
            label={`${label} (${unit})`}
            type="number"
            step="any"
            min={0}
            max={key.toLowerCase().includes("sustain") ? MAX_SUSTAIN_SEC : undefined}
            value={values[group]?.[key] ?? ""}
            onChange={(value) => change(group, key, value)}
          />
        ))}
      </div>
      <ErrorNotice error={error} className="mt-4" />
      {error?.details && (
        <ul className="text-xs text-red-700 mt-2 list-disc pl-5">
          {error.details.map((detail) => (
            <li key={detail}>{detail}</li>
          ))}
        </ul>
      )}
      {saved && (
        <Notice tone="ok" className="mt-4">
          Thresholds saved. They apply to the next readings.
        </Notice>
      )}
      <div className="flex gap-3 mt-5">
        <Button type="submit" variant="primary">
          Save thresholds
        </Button>
        <Button type="button" variant="ghost" onClick={() => persist(settings.defaults)}>
          Restore defaults
        </Button>
      </div>
    </form>
  );
}
