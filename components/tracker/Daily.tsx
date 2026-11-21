"use client";

import { useCallback, useEffect, useState } from "react";
import type { DailyEntry, DailyMonth } from "@/lib/tracker-types";
import { Icon, TextArea, useUi } from "./controls";
import { BTN_PRIMARY } from "./ui";

// Daily logs for one month (date → person → entry). Loads once per month; the ETag makes reloads cheap.
export function useDaily(month: string) {
  const [days, setDays] = useState<DailyMonth>({});
  const [loaded, setLoaded] = useState(""); // the month that `days` holds
  useEffect(() => {
    let alive = true;
    fetch(`/api/daily?month=${month}`)
      .then((r) => (r.ok ? r.json() : { days: {} }))
      .catch(() => ({ days: {} }))
      .then((j) => { if (alive) { setDays(j.days); setLoaded(month); } });
    return () => { alive = false; };
  }, [month]);

  const save = useCallback(async (date: string, entry: Omit<DailyEntry, "at">) => {
    const r = await fetch("/api/daily", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ date, ...entry }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) return (j.error as string) ?? "Could not save.";
    if (date.slice(0, 7) === month) setDays(j.days);
    return null;
  }, [month]);

  const ready = loaded === month;
  return { days: ready ? days : {}, ready, save };
}

const FIELDS = [
  { key: "done", label: "Done", hint: "What you finished" },
  { key: "next", label: "Next", hint: "What you will do next" },
  { key: "blockers", label: "Blockers", hint: "What is stopping you (or leave empty)" },
] as const;

// The signed-in person's log for one day. Saves with the button or ⌘ Enter.
export function DailyForm({ date, entry, save }: {
  date: string;
  entry?: DailyEntry;
  save: (date: string, e: Omit<DailyEntry, "at">) => Promise<string | null>;
}) {
  const { toast } = useUi();
  const blank = { done: entry?.done ?? "", next: entry?.next ?? "", blockers: entry?.blockers ?? "" };
  const [f, setF] = useState(blank);
  const [saving, setSaving] = useState(false);
  const dirty = FIELDS.some(({ key }) => f[key] !== blank[key]);
  const empty = FIELDS.every(({ key }) => !f[key].trim());

  async function submit(e?: React.FormEvent) {
    e?.preventDefault();
    if (!dirty || saving) return;
    setSaving(true);
    const err = await save(date, f);
    setSaving(false);
    if (err) toast(err);
    else toast("Daily log saved", "ok");
  }

  return (
    <form onSubmit={submit} onKeyDown={(e) => (e.metaKey || e.ctrlKey) && e.key === "Enter" && submit()} className="space-y-3">
      {FIELDS.map(({ key, label, hint }) => (
        <div key={key}>
          <span className={`mb-1.5 block text-[12px] font-medium ${key === "blockers" && f.blockers.trim() ? "text-red-600" : "text-stone-500"}`}>{label}</span>
          <TextArea label={label} value={f[key]} onChange={(v) => setF({ ...f, [key]: v })} placeholder={hint} minRows={key === "blockers" ? 1 : 2} />
        </div>
      ))}
      <div className="flex items-center justify-between gap-3 pt-1">
        <span className="inline-flex items-center gap-1.5 text-[12px] text-stone-400">
          {dirty ? (
            <><span className="h-1.5 w-1.5 rounded-full bg-amber-400" />Unsaved changes</>
          ) : entry ? (
            <><Icon name="check" className="h-3.5 w-3.5 text-emerald-500" />Saved {new Date(entry.at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</>
          ) : "Not logged yet"}
        </span>
        {/* Only shown when there is something to save: no grey disabled button sitting there. */}
        {dirty && !(empty && !entry) && (
          <button disabled={saving} className={`${BTN_PRIMARY} animate-[folio-pop_120ms_ease-out] motion-reduce:animate-none`}>{saving ? "Saving…" : entry ? "Update log" : "Save log"}</button>
        )}
      </div>
    </form>
  );
}

// Read-only view of someone's log.
export function DailyView({ entry }: { entry?: DailyEntry }) {
  if (!entry) return <p className="text-[13px] text-stone-400">No log yet.</p>;
  return (
    <dl className="space-y-2 text-[13.5px]">
      {FIELDS.filter(({ key }) => entry[key].trim()).map(({ key, label }) => (
        <div key={key}>
          <dt className={`text-[12px] font-medium ${key === "blockers" ? "text-red-500" : "text-stone-400"}`}>{label}</dt>
          <dd className="whitespace-pre-wrap text-stone-700">{entry[key]}</dd>
        </div>
      ))}
    </dl>
  );
}
