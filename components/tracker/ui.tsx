"use client";

import Link from "next/link";
import { STATUS_LABEL, type Status, type Task } from "@/lib/tracker-types";
import { useTracker } from "./TrackerProvider";

// Small shared pieces for the tracker pages. Colors follow the docs UI (stone + one accent per status).
export const today = () => new Date().toLocaleDateString("en-CA"); // YYYY-MM-DD, local time
// ISO timestamp n days ago, for "done this week" style cut-offs.
export const daysAgo = (n: number) => new Date(Date.now() - n * 864e5).toISOString();
export const isOverdue = (t: Task) => !!t.due && t.status !== "done" && t.due < today();
export const fmtDate = (d: string) =>
  new Date(`${d}T00:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
export const docHref = (p: string) => `/d/${p.split("/").map(encodeURIComponent).join("/")}`;

export const STATUS_DOT: Record<Status, string> = {
  todo: "bg-stone-300",
  doing: "bg-blue-500",
  blocked: "bg-red-500",
  done: "bg-emerald-500",
};

export const BTN =
  "inline-flex h-9 items-center gap-1.5 rounded-lg px-3.5 text-[13px] font-medium transition-[background-color,color,transform] duration-150 active:scale-[0.97] disabled:pointer-events-none disabled:opacity-50";
export const BTN_PRIMARY = `${BTN} bg-stone-900 text-white shadow-sm hover:bg-stone-700`;
export const BTN_GHOST = `${BTN} text-stone-600 hover:bg-stone-100 hover:text-stone-900`;

export function PageHead({ title, sub, children }: { title: string; sub?: string; children?: React.ReactNode }) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-semibold text-stone-900">{title}</h1>
        {sub && <p className="mt-1 text-[13.5px] text-stone-500">{sub}</p>}
      </div>
      <div className="flex flex-wrap items-center gap-2">{children}</div>
    </header>
  );
}

export function Avatar({ login }: { login?: string }) {
  if (!login) return <span className="inline-block h-5 w-5 shrink-0 rounded-full border-[1.5px] border-dashed border-stone-300" title="Unassigned" aria-label="Unassigned" />;
  return (
    <span title={login}
      className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-stone-200 text-[10px] font-semibold uppercase text-stone-700">
      {login[0]}
    </span>
  );
}

export function StatusPill({ status }: { status: Status }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-[12px] text-stone-600">
      <span className={`h-2 w-2 rounded-full ${STATUS_DOT[status]}`} />
      {STATUS_LABEL[status]}
    </span>
  );
}

// One task as a compact row: click opens the editor.
export function TaskRow({ task, showProject = true }: { task: Task; showProject?: boolean }) {
  const { tracker, openTask } = useTracker();
  const project = tracker.projects.find((p) => p.id === task.project);
  return (
    <button onClick={() => openTask(task)}
      className="group flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left transition-colors hover:bg-stone-100">
      <span className={`h-2 w-2 shrink-0 rounded-full ${STATUS_DOT[task.status]}`} title={STATUS_LABEL[task.status]} />
      <span className="w-12 shrink-0 font-mono text-[11.5px] text-stone-400">{task.id}</span>
      <span className={`min-w-0 flex-1 truncate text-[13.5px] ${task.status === "done" ? "text-stone-400 line-through" : "text-stone-800"}`}>
        {task.priority === "high" && <span className="mr-1 text-red-500" title="High priority">!</span>}
        {task.title}
      </span>
      {showProject && project && (
        <span className="hidden max-w-32 truncate rounded bg-stone-100 px-1.5 py-0.5 text-[11.5px] text-stone-600 sm:inline">{project.name}</span>
      )}
      {task.due && (
        <span className={`shrink-0 text-[12px] tabular-nums ${isOverdue(task) ? "font-medium text-red-600" : "text-stone-500"}`}>
          {fmtDate(task.due)}
        </span>
      )}
      <Avatar login={task.assignee} />
    </button>
  );
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <p className="rounded-xl border border-dashed border-stone-200 bg-stone-50/50 px-4 py-6 text-center text-[13px] text-stone-500">{children}</p>;
}

export function ErrorBanner({ text }: { text: string }) {
  return <p role="alert" className="mb-4 rounded-lg bg-red-50 px-3.5 py-2.5 text-[13px] text-red-700 ring-1 ring-red-100">{text}</p>;
}

export function Loading() {
  // Skeleton rows instead of a "Loading…" line.
  return (
    <div className="space-y-2" aria-busy="true" aria-label="Loading">
      {[72, 56, 64].map((w) => <div key={w} className="h-9 animate-pulse rounded-lg bg-stone-100 motion-reduce:animate-none" style={{ width: `${w}%` }} />)}
    </div>
  );
}

export function ProjectLink({ id }: { id: string }) {
  const { tracker } = useTracker();
  const p = tracker.projects.find((x) => x.id === id);
  return p ? <Link href={`/projects/${p.id}`} className="hover:underline">{p.name}</Link> : null;
}

export function Page({ children, wide }: { children: React.ReactNode; wide?: boolean }) {
  return <div className={`mx-auto px-8 py-10 ${wide ? "max-w-6xl" : "max-w-4xl"}`}>{children}</div>;
}
