import { useEffect, useRef } from "react";
import { useBodyScrollLock } from "../../hooks/useBodyScrollLock.js";

const FOCUSABLE = 'input, select, textarea, button, a[href], [tabindex]:not([tabindex="-1"])';

export default function Modal({ title, subtitle, onClose, children, wide = false }) {
  const dialog = useRef(null);
  useBodyScrollLock(true);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  useEffect(() => {
    const previous = document.activeElement;
    (dialog.current.querySelector(FOCUSABLE) || dialog.current).focus();
    return () => {
      if (previous instanceof HTMLElement) previous.focus();
    };
  }, []);

  function keepFocusInside(e) {
    if (e.key !== "Tab") return;
    const items = [...dialog.current.querySelectorAll(FOCUSABLE)].filter((el) => !el.disabled);
    if (!items.length) return;
    const first = items[0];
    const last = items[items.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  }

  return (
    // mousedown, not click: releasing a text selection outside the dialog must not close it.
    <div
      className="fixed inset-0 z-50 flex items-center justify-center px-5 bg-forest/40 backdrop-blur-sm"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialog}
        tabIndex={-1}
        onKeyDown={keepFocusInside}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`bg-cream-soft rounded-xl2 shadow-soft w-full ${wide ? "max-w-xl" : "max-w-sm"} p-6 max-h-[90vh] overflow-y-auto`}
      >
        <h2 className="font-display text-lg font-semibold text-forest">{title}</h2>
        {subtitle && <p className="text-sm text-forest/50 mt-1">{subtitle}</p>}
        <div className="mt-5">{children}</div>
      </div>
    </div>
  );
}
