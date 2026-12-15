import { useId, useState } from "react";

const BASE =
  "w-full bg-cream-dim border border-forest/10 rounded-xl px-3.5 py-2.5 text-sm text-forest outline-none focus-visible:border-teal placeholder:text-forest/30";
const INPUT = `mt-2 ${BASE}`;
const LABEL = "text-xs uppercase tracking-wide text-forest/50 font-medium";

export function Field({ label, type = "text", value, onChange, placeholder, hint, required = true, ...rest }) {
  return (
    <label className="block">
      <span className={LABEL}>{label}</span>
      <input
        type={type}
        required={required}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className={INPUT}
        {...rest}
      />
      {hint && <span className="text-xs text-forest/40 mt-1 block">{hint}</span>}
    </label>
  );
}

export function PasswordField({ label, value, onChange, placeholder, hint, autoComplete, minLength, ...rest }) {
  const id = useId();
  const [visible, setVisible] = useState(false);
  return (
    <div>
      <label htmlFor={id} className={LABEL}>
        {label}
      </label>
      <div className="relative mt-2">
        <input
          id={id}
          type={visible ? "text" : "password"}
          required
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          autoComplete={autoComplete}
          minLength={minLength}
          aria-describedby={hint ? `${id}-hint` : undefined}
          className={`${BASE} pr-16`}
          {...rest}
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-pressed={visible}
          className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-medium text-teal-dark hover:underline"
        >
          {visible ? "Hide" : "Show"}
        </button>
      </div>
      {hint && (
        <span id={`${id}-hint`} className="text-xs text-forest/40 mt-1 block">
          {hint}
        </span>
      )}
    </div>
  );
}

export function SelectField({ label, value, onChange, children, hint, ...rest }) {
  return (
    <label className="block">
      <span className={LABEL}>{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)} className={INPUT} {...rest}>
        {children}
      </select>
      {hint && <span className="text-xs text-forest/40 mt-1 block">{hint}</span>}
    </label>
  );
}

export function TextArea({ label, value, onChange, placeholder, rows = 3, hint }) {
  return (
    <label className="block">
      <span className={LABEL}>{label}</span>
      <textarea rows={rows} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className={INPUT} />
      {hint && <span className="text-xs text-forest/40 mt-1 block">{hint}</span>}
    </label>
  );
}
