"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { emptyTracker, type Task, type Tracker } from "@/lib/tracker-types";
import TaskEditor from "./TaskEditor";

export type Op = { op: string } & Record<string, unknown>;
type Draft = Partial<Task>;
type Ctx = {
  tracker: Tracker;
  people: string[];
  me: string;
  docs: string[];
  ready: boolean;
  error: string;
  run: (op: Op) => Promise<string | null>; // null = ok, else the error message
  openTask: (t: Task | Draft) => void;
};

const TrackerCtx = createContext<Ctx | null>(null);
export const useTracker = () => {
  const c = useContext(TrackerCtx);
  if (!c) throw new Error("useTracker outside TrackerProvider");
  return c;
};

// One copy of the tracker for every page. It loads once, then checks again every 60s while the tab
// is visible and on focus. The browser sends the ETag, so "no change" is a 304 with no body.
export default function TrackerProvider({ children }: { children: React.ReactNode }) {
  const [tracker, setTracker] = useState<Tracker>(emptyTracker);
  const [people, setPeople] = useState<string[]>([]);
  const [me, setMe] = useState("");
  const [docs, setDocs] = useState<string[]>([]);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<Task | Draft | null>(null);

  useEffect(() => {
    let alive = true;
    const load = () =>
      fetch("/api/tracker")
        .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`${r.status}`))))
        .then((j: { tracker: Tracker; people: string[]; me: string }) => {
          if (!alive) return;
          setTracker(j.tracker);
          setPeople(j.people);
          setMe(j.me);
          setReady(true);
          setError("");
        })
        .catch(() => alive && setError("Could not load tasks. Retrying in a minute."));
    const onVisible = () => document.visibilityState === "visible" && load();
    // The sidebar already polls the doc list; reuse it for the "link a doc" picker.
    const onDocs = (e: Event) => setDocs(Object.keys((e as CustomEvent<Record<string, string>>).detail));
    load();
    const timer = setInterval(onVisible, 60_000);
    window.addEventListener("focus", load);
    window.addEventListener("folio:versions", onDocs);
    return () => {
      alive = false;
      clearInterval(timer);
      window.removeEventListener("focus", load);
      window.removeEventListener("folio:versions", onDocs);
    };
  }, []);

  const run = useCallback(async (op: Op) => {
    const r = await fetch("/api/tracker", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(op) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) return (j.error as string) ?? `Could not save (${r.status}).`;
    setTracker(j.tracker);
    return null;
  }, []);

  const value = useMemo(
    () => ({ tracker, people, me, docs, ready, error, run, openTask: setEditing }),
    [tracker, people, me, docs, ready, error, run],
  );
  return (
    <TrackerCtx.Provider value={value}>
      {children}
      {editing && <TaskEditor key={("id" in editing && editing.id) || "new"} task={editing} onClose={() => setEditing(null)} />}
    </TrackerCtx.Provider>
  );
}
