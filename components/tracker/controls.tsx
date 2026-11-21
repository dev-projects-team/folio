"use client";

import { createContext, useCallback, useContext, useEffect, useId, useMemo, useRef, useState } from "react";

// Themed form controls. Nothing in the tracker uses a browser-default select, date picker, checkbox,
// textarea grip, datalist, confirm() or alert(): these replace them.

// ---------------------------------------------------------------- icons
const PATHS = {
  chevron: <path d="m7 10 5 5 5-5" />,
  check: <path d="m5 12.5 4.5 4.5L19 7.5" />,
  calendar: <><rect x="4" y="5" width="16" height="15" rx="2.5" /><path d="M4 10h16M9 3v4M15 3v4" /></>,
  search: <><circle cx="11" cy="11" r="6.5" /><path d="m20 20-4-4" /></>,
  x: <path d="M17 7 7 17M7 7l10 10" />,
  left: <path d="m14 6-6 6 6 6" />,
  right: <path d="m10 6 6 6-6 6" />,
  file: <><path d="M14 3H7.5A2.5 2.5 0 0 0 5 5.5v13A2.5 2.5 0 0 0 7.5 21h9a2.5 2.5 0 0 0 2.5-2.5V8z" /><path d="M14 3v5h5" /></>,
  alert: <><path d="M12 4 2.5 20h19z" /><path d="M12 10v4.5M12 17.5v.01" /></>,
  info: <><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 8v.01" /></>,
  trash: <path d="M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12" />,
  plus: <path d="M12 5v14M5 12h14" />,
  folder: <path d="M3.5 7.5a2 2 0 0 1 2-2h4l2 2.5h7a2 2 0 0 1 2 2v7.5a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z" />,
} as const;
export type IconName = keyof typeof PATHS;
export function Icon({ name, className = "h-4 w-4" }: { name: IconName; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden className={`shrink-0 ${className}`}>
      {PATHS[name]}
    </svg>
  );
}

// ---------------------------------------------------------------- shared look
// One look for every field: soft fill, ring on hover, dark ring on focus.
export const FIELD =
  "rounded-lg bg-stone-100/70 text-[13.5px] text-stone-800 ring-1 ring-transparent transition-[background-color,box-shadow] duration-150 hover:bg-stone-100 hover:ring-stone-200 focus-within:bg-white focus-within:ring-stone-400";
const POPOVER =
  "absolute z-50 mt-1 min-w-full overflow-hidden rounded-lg bg-white p-1 shadow-[0_8px_30px_rgb(0_0_0/0.12),0_0_0_1px_rgb(0_0_0/0.06)] origin-top animate-[folio-pop_120ms_ease-out] motion-reduce:animate-none";

// Closes a popover on outside click or Esc, and returns focus to the trigger on Esc.
function usePopover() {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const down = (e: PointerEvent) => !root.current?.contains(e.target as Node) && setOpen(false);
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation(); // do not also close a surrounding dialog
      e.preventDefault();
      setOpen(false);
      trigger.current?.focus();
    };
    document.addEventListener("pointerdown", down);
    document.addEventListener("keydown", key, true);
    return () => {
      document.removeEventListener("pointerdown", down);
      document.removeEventListener("keydown", key, true);
    };
  }, [open]);
  return { open, setOpen, root, trigger };
}

// ---------------------------------------------------------------- Select
export type Option = { value: string; label: string; hint?: string; dot?: string };

export function Select({ value, options, onChange, label, placeholder = "Select", disabled, className = "", size = "md" }: {
  value: string;
  options: Option[];
  onChange: (v: string) => void;
  label: string; // accessible name
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  size?: "sm" | "md";
}) {
  const { open, setOpen, root, trigger } = usePopover();
  const [active, setActive] = useState(0);
  const list = useRef<HTMLUListElement>(null);
  const id = useId();
  const current = options.find((o) => o.value === value);

  const show = () => {
    setActive(Math.max(0, options.findIndex((o) => o.value === value)));
    setOpen(true);
  };
  const pick = (o: Option) => {
    onChange(o.value);
    setOpen(false);
    trigger.current?.focus();
  };
  useEffect(() => {
    if (open) list.current?.children[active]?.scrollIntoView({ block: "nearest" });
  }, [open, active]);

  function onKey(e: React.KeyboardEvent) {
    if (!open) {
      if (["ArrowDown", "ArrowUp", "Enter", " "].includes(e.key)) { e.preventDefault(); show(); }
      return;
    }
    if (e.key === "ArrowDown") { e.preventDefault(); setActive((i) => Math.min(options.length - 1, i + 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActive((i) => Math.max(0, i - 1)); }
    else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); if (options[active]) pick(options[active]); }
    else if (e.key === "Tab") setOpen(false);
    else if (e.key.length === 1) {
      const i = options.findIndex((o) => o.label.toLowerCase().startsWith(e.key.toLowerCase()));
      if (i >= 0) setActive(i);
    }
  }

  return (
    <div ref={root} className={`relative ${className}`}>
      <button ref={trigger} type="button" disabled={disabled} onClick={() => (open ? setOpen(false) : show())} onKeyDown={onKey}
        aria-label={label} aria-haspopup="listbox" aria-expanded={open} aria-controls={id}
        className={`${FIELD} flex w-full items-center gap-2 text-left outline-none disabled:cursor-not-allowed disabled:opacity-50 ${size === "sm" ? "h-8 px-2.5" : "h-9 px-3"}`}>
        {current?.dot && <span className={`h-2 w-2 shrink-0 rounded-full ${current.dot}`} />}
        <span className={`min-w-0 flex-1 truncate ${current ? "" : "text-stone-400"}`}>{current?.label ?? placeholder}</span>
        <Icon name="chevron" className={`h-4 w-4 text-stone-400 transition-transform duration-150 ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <ul ref={list} id={id} role="listbox" aria-label={label} className={`${POPOVER} max-h-64 overflow-y-auto`}>
          {options.map((o, i) => (
            <li key={o.value} role="option" aria-selected={o.value === value}
              onPointerEnter={() => setActive(i)} onClick={() => pick(o)}
              className={`flex cursor-pointer items-center gap-2 rounded-md px-2.5 py-1.5 text-[13.5px] ${i === active ? "bg-stone-100 text-stone-900" : "text-stone-700"}`}>
              {o.dot && <span className={`h-2 w-2 shrink-0 rounded-full ${o.dot}`} />}
              <span className="min-w-0 flex-1 truncate">{o.label}{o.hint && <span className="ml-1.5 text-stone-400">{o.hint}</span>}</span>
              {o.value === value && <Icon name="check" className="h-4 w-4 text-stone-700" />}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- DateField
const iso = (d: Date) => d.toLocaleDateString("en-CA");
const parse = (s: string) => new Date(`${s}T12:00:00`);
const WEEK = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];

export function DateField({ value, onChange, label, placeholder = "No date", max, clearable = true, size = "md", tone }: {
  value: string; // YYYY-MM-DD or ""
  onChange: (v: string) => void;
  label: string;
  placeholder?: string;
  max?: string;
  clearable?: boolean;
  size?: "sm" | "md";
  tone?: "danger";
}) {
  const { open, setOpen, root, trigger } = usePopover();
  const [view, setView] = useState(() => parse(value || iso(new Date())));
  const today = iso(new Date());
  const shown = value ? parse(value).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "";

  const year = view.getFullYear(), month = view.getMonth();
  const first = new Date(year, month, 1);
  const lead = (first.getDay() + 6) % 7; // Monday first
  const days = new Date(year, month + 1, 0).getDate();
  const cells = [...Array(lead).fill(null), ...Array.from({ length: days }, (_, i) => iso(new Date(year, month, i + 1)))];
  const pick = (d: string) => { onChange(d); setOpen(false); trigger.current?.focus(); };

  return (
    <div ref={root} className="relative">
      <button ref={trigger} type="button" aria-label={`${label}${shown ? `: ${shown}` : ""}`} aria-haspopup="dialog" aria-expanded={open}
        onClick={() => { setView(parse(value || today)); setOpen(!open); }}
        className={`${FIELD} flex w-full items-center gap-2 text-left outline-none ${size === "sm" ? "h-8 px-2.5" : "h-9 px-3"} ${tone === "danger" && value ? "text-red-600" : ""}`}>
        <Icon name="calendar" className="h-4 w-4 text-stone-400" />
        <span className={`min-w-0 flex-1 truncate tabular-nums ${shown ? "" : "text-stone-400"}`}>{shown || placeholder}</span>
      </button>
      {open && (
        <div role="dialog" aria-label={`Pick ${label.toLowerCase()}`} className={`${POPOVER} right-0 w-64 min-w-0 p-3`}>
          <div className="mb-2 flex items-center justify-between">
            <button type="button" onClick={() => setView(new Date(year, month - 1, 1))} className="grid h-7 w-7 place-items-center rounded-md text-stone-500 hover:bg-stone-100" aria-label="Previous month"><Icon name="left" /></button>
            <span className="text-[13px] font-medium text-stone-800">{view.toLocaleDateString("en-GB", { month: "long", year: "numeric" })}</span>
            <button type="button" onClick={() => setView(new Date(year, month + 1, 1))} className="grid h-7 w-7 place-items-center rounded-md text-stone-500 hover:bg-stone-100" aria-label="Next month"><Icon name="right" /></button>
          </div>
          <div className="grid grid-cols-7 gap-0.5 text-center">
            {WEEK.map((w) => <span key={w} className="pb-1 text-[11px] font-medium text-stone-400">{w}</span>)}
            {cells.map((d, i) => d === null ? <span key={`e${i}`} /> : (
              <button key={d} type="button" disabled={!!max && d > max} onClick={() => pick(d)} aria-pressed={d === value}
                className={`h-8 rounded-md text-[12.5px] tabular-nums transition-colors disabled:cursor-not-allowed disabled:opacity-30
                  ${d === value ? "bg-stone-900 font-medium text-white" : d === today ? "font-semibold text-blue-600 ring-1 ring-inset ring-blue-200 hover:bg-stone-100" : "text-stone-700 hover:bg-stone-100"}`}>
                {Number(d.slice(8))}
              </button>
            ))}
          </div>
          <div className="mt-2 flex justify-between border-t border-stone-100 pt-2">
            <button type="button" onClick={() => pick(today)} disabled={!!max && today > max} className="rounded-md px-2 py-1 text-[12.5px] font-medium text-stone-700 hover:bg-stone-100">Today</button>
            {clearable && value && <button type="button" onClick={() => pick("")} className="rounded-md px-2 py-1 text-[12.5px] text-stone-500 hover:bg-stone-100 hover:text-stone-800">Clear</button>}
          </div>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- text fields
// Grows with its content (no resize grip). Needs Chrome 123+ / Safari 18; older browsers keep min height.
export function TextArea({ value, onChange, label, placeholder, minRows = 3, autoFocus }: {
  value: string; onChange: (v: string) => void; label: string; placeholder?: string; minRows?: number; autoFocus?: boolean;
}) {
  return (
    <textarea value={value} onChange={(e) => onChange(e.target.value)} aria-label={label} placeholder={placeholder} autoFocus={autoFocus}
      style={{ minHeight: `${minRows * 1.5 + 1}rem` }}
      className={`${FIELD} block max-h-80 w-full resize-none px-3 py-2 leading-6 outline-none [field-sizing:content] placeholder:text-stone-400`} />
  );
}

export function TextField({ value, onChange, label, placeholder, icon, clearable, autoFocus, onKeyDown, className = "", size = "md" }: {
  value: string; onChange: (v: string) => void; label: string; placeholder?: string; icon?: IconName; clearable?: boolean;
  autoFocus?: boolean; onKeyDown?: (e: React.KeyboardEvent<HTMLInputElement>) => void; className?: string; size?: "sm" | "md";
}) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <label className={`${FIELD} flex items-center gap-2 ${size === "sm" ? "h-8 px-2.5" : "h-9 px-3"} ${className}`}>
      {icon && <Icon name={icon} className="h-4 w-4 text-stone-400" />}
      <input ref={ref} value={value} onChange={(e) => onChange(e.target.value)} aria-label={label} placeholder={placeholder} autoFocus={autoFocus}
        onKeyDown={(e) => { if (e.key === "Escape" && clearable && value) { e.preventDefault(); e.stopPropagation(); onChange(""); } onKeyDown?.(e); }}
        className="min-w-0 flex-1 bg-transparent outline-none placeholder:text-stone-400" />
      {clearable && value && (
        <button type="button" onClick={() => { onChange(""); ref.current?.focus(); }} aria-label={`Clear ${label.toLowerCase()}`}
          className="grid h-5 w-5 place-items-center rounded text-stone-400 hover:bg-stone-200 hover:text-stone-700"><Icon name="x" className="h-3.5 w-3.5" /></button>
      )}
    </label>
  );
}

// Text field with suggestions (replaces <datalist>). Free text is allowed; suggestions filter as you type.
export function Combobox({ value, onChange, label, placeholder, suggestions, icon = "file" }: {
  value: string; onChange: (v: string) => void; label: string; placeholder?: string; suggestions: string[]; icon?: IconName;
}) {
  const { open, setOpen, root } = usePopover();
  const [active, setActive] = useState(0);
  const id = useId();
  const q = value.trim().toLowerCase();
  const matches = useMemo(() => suggestions.filter((s) => s !== value && s.toLowerCase().includes(q)).slice(0, 8), [suggestions, q, value]);
  const pick = (s: string) => { onChange(s); setOpen(false); };
  return (
    <div ref={root} className="relative">
      <label className={`${FIELD} flex h-9 items-center gap-2 px-3`}>
        <Icon name={icon} className="h-4 w-4 text-stone-400" />
        <input value={value} placeholder={placeholder} aria-label={label} role="combobox" aria-expanded={open && matches.length > 0} aria-controls={id} aria-autocomplete="list"
          onChange={(e) => { onChange(e.target.value); setOpen(true); setActive(0); }} onFocus={() => setOpen(true)}
          onKeyDown={(e) => {
            if (!open || !matches.length) return;
            if (e.key === "ArrowDown") { e.preventDefault(); setActive((i) => Math.min(matches.length - 1, i + 1)); }
            else if (e.key === "ArrowUp") { e.preventDefault(); setActive((i) => Math.max(0, i - 1)); }
            else if (e.key === "Enter") { e.preventDefault(); pick(matches[active]); }
          }}
          className="min-w-0 flex-1 bg-transparent outline-none placeholder:text-stone-400" />
        {value && <button type="button" onClick={() => onChange("")} aria-label={`Clear ${label.toLowerCase()}`}
          className="grid h-5 w-5 place-items-center rounded text-stone-400 hover:bg-stone-200 hover:text-stone-700"><Icon name="x" className="h-3.5 w-3.5" /></button>}
      </label>
      {open && matches.length > 0 && (
        <ul id={id} role="listbox" aria-label={`${label} suggestions`} className={`${POPOVER} max-h-60 overflow-y-auto`}>
          {matches.map((s, i) => (
            <li key={s} role="option" aria-selected={i === active} onPointerEnter={() => setActive(i)} onPointerDown={(e) => e.preventDefault()} onClick={() => pick(s)}
              className={`flex cursor-pointer items-center gap-2 rounded-md px-2.5 py-1.5 text-[13px] ${i === active ? "bg-stone-100 text-stone-900" : "text-stone-700"}`}>
              <Icon name="file" className="h-3.5 w-3.5 text-stone-400" />
              <span className="truncate">{s.replace(/\.md$/, "")}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- Switch (replaces checkbox)
export function Switch({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} onClick={() => onChange(!checked)}
      className={`relative h-5 w-9 shrink-0 rounded-full transition-colors duration-200 ${checked ? "bg-emerald-500" : "bg-stone-200 hover:bg-stone-300"}`}>
      <span className={`absolute top-0.5 left-0.5 h-4 w-4 rounded-full bg-[#fff] shadow-sm transition-transform duration-200 motion-reduce:transition-none ${checked ? "translate-x-4" : ""}`} />
    </button>
  );
}

// ---------------------------------------------------------------- Chip (active filter, removable)
export function Chip({ children, onRemove }: { children: React.ReactNode; onRemove: () => void }) {
  return (
    <span className="inline-flex h-7 items-center gap-1 rounded-full bg-stone-900 pr-1 pl-2.5 text-[12px] font-medium text-white">
      {children}
      <button type="button" onClick={onRemove} aria-label={`Remove filter ${typeof children === "string" ? children : ""}`}
        className="grid h-5 w-5 place-items-center rounded-full text-stone-300 hover:bg-white/15 hover:text-white"><Icon name="x" className="h-3 w-3" /></button>
    </span>
  );
}

// ---------------------------------------------------------------- confirm modal + toasts
type ConfirmOpts = { title: string; body?: string; action: string; danger?: boolean };
type Toast = { id: number; text: string; kind: "error" | "ok" };
type UiCtx = { confirm: (o: ConfirmOpts) => Promise<boolean>; toast: (text: string, kind?: Toast["kind"]) => void };
const Ui = createContext<UiCtx | null>(null);
export const useUi = () => {
  const c = useContext(Ui);
  if (!c) throw new Error("useUi outside UiProvider");
  return c;
};

export function UiProvider({ children }: { children: React.ReactNode }) {
  const [ask, setAsk] = useState<(ConfirmOpts & { resolve: (v: boolean) => void }) | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const confirm = useCallback((o: ConfirmOpts) => new Promise<boolean>((resolve) => setAsk({ ...o, resolve })), []);
  const toast = useCallback((text: string, kind: Toast["kind"] = "error") => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t.slice(-2), { id, text, kind }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), kind === "error" ? 6000 : 3000);
  }, []);
  const value = useMemo(() => ({ confirm, toast }), [confirm, toast]);
  const close = (v: boolean) => { ask?.resolve(v); setAsk(null); };

  return (
    <Ui.Provider value={value}>
      {children}
      {ask && <ConfirmDialog {...ask} onClose={close} />}
      <div aria-live="polite" className="pointer-events-none fixed right-4 bottom-4 z-[100] flex w-80 flex-col gap-2">
        {toasts.map((t) => (
          <div key={t.id} role={t.kind === "error" ? "alert" : "status"}
            className="pointer-events-auto flex items-start gap-2.5 rounded-lg bg-stone-900 px-3.5 py-3 text-[13px] text-white shadow-lg animate-[folio-toast_200ms_ease-out] motion-reduce:animate-none">
            <Icon name={t.kind === "error" ? "alert" : "check"} className={`mt-px h-4 w-4 ${t.kind === "error" ? "text-red-400" : "text-emerald-400"}`} />
            <span className="min-w-0 flex-1">{t.text}</span>
            <button onClick={() => setToasts((x) => x.filter((y) => y.id !== t.id))} aria-label="Dismiss" className="text-stone-400 hover:text-white"><Icon name="x" className="h-3.5 w-3.5" /></button>
          </div>
        ))}
      </div>
    </Ui.Provider>
  );
}

function ConfirmDialog({ title, body, action, danger, onClose }: ConfirmOpts & { onClose: (v: boolean) => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { if (!ref.current!.open) ref.current!.showModal(); }, []);
  return (
    <dialog ref={ref} onCancel={(e) => { e.preventDefault(); onClose(false); }} onClick={(e) => e.target === ref.current && onClose(false)}
      className="m-auto w-[min(420px,calc(100vw-32px))] rounded-xl p-0 shadow-2xl backdrop:bg-black/50 animate-[folio-pop_150ms_ease-out] motion-reduce:animate-none">
      <div className="p-5">
        <div className="flex gap-3">
          <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-full ${danger ? "bg-red-50 text-red-600" : "bg-stone-100 text-stone-600"}`}>
            <Icon name={danger ? "trash" : "info"} />
          </span>
          <div>
            <h2 className="text-[15px] font-semibold text-stone-900">{title}</h2>
            {body && <p className="mt-1 text-[13.5px] text-stone-500">{body}</p>}
          </div>
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <button autoFocus onClick={() => onClose(false)} className="h-8 rounded-md px-3 text-[13px] font-medium text-stone-600 transition-[background-color,transform] hover:bg-stone-100 active:scale-[0.97]">Cancel</button>
          <button onClick={() => onClose(true)}
            className={`h-8 rounded-md px-3 text-[13px] font-medium text-white transition-[background-color,transform] active:scale-[0.97] ${danger ? "bg-red-600 hover:bg-red-700" : "bg-stone-900 hover:bg-stone-700"}`}>{action}</button>
        </div>
      </div>
    </dialog>
  );
}
