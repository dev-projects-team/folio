"use client";

import { useMemo, useState } from "react";
import { STATUSES, STATUS_LABEL, type Status, type Task } from "@/lib/tracker-types";
import { useTracker } from "./TrackerProvider";
import { Chip, Icon, Select, TextField, useUi } from "./controls";
import { Avatar, Empty, STATUS_DOT, TaskRow, daysAgo, fmtDate, isOverdue } from "./ui";

const PRIO_RANK = { high: 0, med: 1, low: 2 };
// Most urgent first: overdue, then by due date, then priority, then newest.
export const byUrgency = (a: Task, b: Task) =>
  (a.due ?? "9999") .localeCompare(b.due ?? "9999") || PRIO_RANK[a.priority] - PRIO_RANK[b.priority] || b.createdAt.localeCompare(a.createdAt);

type Filters = { person: string; project: string; q: string };

export function useFilters(fixedProject?: string) {
  const [f, setF] = useState<Filters>({ person: "", project: fixedProject ?? "", q: "" });
  const { tracker } = useTracker();
  const tasks = useMemo(() => {
    const q = f.q.trim().toLowerCase();
    return tracker.tasks.filter((t) =>
      (!f.person || (f.person === "-" ? !t.assignee : t.assignee === f.person)) &&
      (!f.project || (f.project === "-" ? !t.project : t.project === f.project)) &&
      (!q || t.title.toLowerCase().includes(q) || t.id.toLowerCase() === q || (t.notes ?? "").toLowerCase().includes(q)));
  }, [tracker.tasks, f]);
  return { f, setF, tasks };
}

export function FilterBar({ f, setF, hideProject }: { f: Filters; setF: (f: Filters) => void; hideProject?: boolean }) {
  const { tracker, people, me } = useTracker();
  const personName = f.person === "-" ? "Unassigned" : f.person === me ? `Me (${me})` : f.person;
  const projectName = f.project === "-" ? "No project" : tracker.projects.find((p) => p.id === f.project)?.name;
  const active = !!(f.q || f.person || (!hideProject && f.project));
  return (
    <div className="mb-4 space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <TextField label="Search tasks" value={f.q} onChange={(q) => setF({ ...f, q })} placeholder="Search tasks" icon="search" clearable size="sm" className="w-56" />
        <div className="w-44">
          <Select label="Person" size="sm" value={f.person} onChange={(person) => setF({ ...f, person })}
            options={[{ value: "", label: "Everyone" }, { value: me, label: `Me (${me})` }, ...people.filter((p) => p !== me).map((p) => ({ value: p, label: p })), { value: "-", label: "Unassigned" }]} />
        </div>
        {!hideProject && (
          <div className="w-44">
            <Select label="Project" size="sm" value={f.project} onChange={(project) => setF({ ...f, project })}
              options={[{ value: "", label: "All projects" }, ...tracker.projects.map((p) => ({ value: p.id, label: p.name })), { value: "-", label: "No project" }]} />
          </div>
        )}
      </div>
      {active && (
        <div className="flex flex-wrap items-center gap-1.5">
          {f.q && <Chip onRemove={() => setF({ ...f, q: "" })}>{`"${f.q}"`}</Chip>}
          {f.person && <Chip onRemove={() => setF({ ...f, person: "" })}>{personName}</Chip>}
          {!hideProject && f.project && <Chip onRemove={() => setF({ ...f, project: "" })}>{projectName ?? f.project}</Chip>}
          <button onClick={() => setF({ person: "", project: hideProject ? f.project : "", q: "" })}
            className="ml-1 rounded-md px-2 py-1 text-[12.5px] font-medium text-stone-500 transition-colors hover:bg-stone-100 hover:text-stone-900">Reset filters</button>
        </div>
      )}
    </div>
  );
}

// Kanban: one column per status. Drag a card to another column to change its status.
export function Board({ tasks, newDefaults = {} }: { tasks: Task[]; newDefaults?: Partial<Task> }) {
  const { tracker, run, openTask } = useTracker();
  const { toast } = useUi();
  const [over, setOver] = useState<Status | null>(null);
  // Done shows the last 14 days only, so the column does not grow forever.
  const cutoff = daysAgo(14);

  async function drop(status: Status, id: string) {
    setOver(null);
    const t = tracker.tasks.find((x) => x.id === id);
    if (!t || t.status === status) return;
    const err = await run({ op: "task.update", id, patch: { status } });
    if (err) toast(err);
    else toast(`${id} moved to ${STATUS_LABEL[status]}`, "ok");
  }

  return (
    <>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
        {STATUSES.map((s) => {
          const col = tasks.filter((t) => t.status === s && (s !== "done" || (t.doneAt ?? t.updatedAt) > cutoff)).sort(byUrgency);
          return (
            <section key={s}
              onDragOver={(e) => { e.preventDefault(); setOver(s); }}
              onDragLeave={() => setOver((o) => (o === s ? null : o))}
              onDrop={(e) => drop(s, e.dataTransfer.getData("text/plain"))}
              className={`flex min-h-40 flex-col rounded-lg p-2 transition-colors ${over === s ? "bg-blue-50 ring-1 ring-blue-200" : "bg-stone-50"}`}>
              <h2 className="mb-2 flex items-center gap-2 px-1 text-[12.5px] font-medium text-stone-600">
                <span className={`h-2 w-2 rounded-full ${STATUS_DOT[s]}`} />
                {STATUS_LABEL[s]}
                <span className="text-stone-400">{col.length}</span>
                <button onClick={() => openTask({ ...newDefaults, status: s })} title={`New task in ${STATUS_LABEL[s]}`} aria-label={`New task in ${STATUS_LABEL[s]}`}
                  className="ml-auto grid h-6 w-6 place-items-center rounded-md text-stone-400 transition-[background-color,color,transform] hover:bg-stone-200 hover:text-stone-700 active:scale-[0.94]">
                  <Icon name="plus" className="h-3.5 w-3.5" />
                </button>
              </h2>
              <ul className="flex flex-col gap-1.5">
                {col.map((t) => <Card key={t.id} t={t} />)}
              </ul>
              {!col.length && (
                <p className="m-1 rounded-md border border-dashed border-stone-200 px-2 py-5 text-center text-[12px] text-stone-400">
                  {over === s ? "Drop here" : "No tasks"}
                </p>
              )}
            </section>
          );
        })}
      </div>
    </>
  );
}

function Card({ t }: { t: Task }) {
  const { tracker, openTask } = useTracker();
  const project = tracker.projects.find((p) => p.id === t.project);
  return (
    <li draggable onDragStart={(e) => e.dataTransfer.setData("text/plain", t.id)}>
      <button onClick={() => openTask(t)}
        className="w-full cursor-grab rounded-md border border-stone-200 bg-white p-2.5 text-left shadow-[0_1px_1px_rgb(0_0_0/0.03)] transition-[border-color,box-shadow] hover:border-stone-300 hover:shadow-sm active:cursor-grabbing">
        <p className="text-[13.5px] leading-snug text-stone-800">
          {t.priority === "high" && <span className="mr-1 font-semibold text-red-500" title="High priority">!</span>}
          {t.title}
        </p>
        <div className="mt-2 flex items-center gap-2 text-[11.5px] text-stone-500">
          <span className="font-mono text-stone-400">{t.id}</span>
          {project && <span className="max-w-28 truncate rounded bg-stone-100 px-1.5 py-0.5">{project.name}</span>}
          {t.due && <span className={isOverdue(t) ? "font-medium text-red-600" : ""}>{fmtDate(t.due)}</span>}
          <span className="ml-auto"><Avatar login={t.assignee} /></span>
        </div>
      </button>
    </li>
  );
}

type SortKey = "id" | "title" | "project" | "assignee" | "due" | "status" | "priority";
const STATUS_RANK = { doing: 0, blocked: 1, todo: 2, done: 3 };
const num = (id: string) => Number(id.replace(/\D/g, ""));

type Sort = { key: SortKey | null; dir: 1 | -1 };
function Th({ k, sort, onSort, children, className = "" }: { k: SortKey; sort: Sort; onSort: (k: SortKey) => void; children: React.ReactNode; className?: string }) {
  const on = sort.key === k;
  return (
    <th aria-sort={on ? (sort.dir === 1 ? "ascending" : "descending") : "none"} className={`p-0 font-medium ${className}`}>
      <button onClick={() => onSort(k)} className={`group inline-flex h-9 w-full items-center gap-1 px-3 text-left transition-colors hover:text-stone-900 ${on ? "text-stone-900" : ""}`}>
        {children}
        <Icon name="chevron" className={`h-3.5 w-3.5 transition-[transform,opacity] duration-150 ${on ? (sort.dir === -1 ? "rotate-180" : "") : "opacity-0 group-hover:opacity-40"}`} />
      </button>
    </th>
  );
}

// Sortable table, 25 rows per page by default. Click a header to sort; click again to reverse.
function TaskTable({ tasks }: { tasks: Task[] }) {
  const { tracker, openTask } = useTracker();
  const [sort, setSort] = useState<Sort>({ key: null, dir: 1 });
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(25);
  const names = useMemo(() => new Map(tracker.projects.map((p) => [p.id, p.name])), [tracker.projects]);
  const projectName = (t: Task) => (t.project && names.get(t.project)) || "";

  const sorted = useMemo(() => {
    if (!sort.key) return tasks; // the caller's order: open first, most urgent first
    const k = sort.key;
    const val = (t: Task): string | number =>
      k === "id" ? num(t.id) : k === "title" ? t.title.toLowerCase() : k === "project" ? projectName(t).toLowerCase() || "~"
      : k === "assignee" ? (t.assignee ?? "~").toLowerCase() : k === "due" ? t.due ?? "9999"
      : k === "status" ? STATUS_RANK[t.status] : PRIO_RANK[t.priority];
    return [...tasks].sort((a, b) => {
      const x = val(a), y = val(b);
      return (x < y ? -1 : x > y ? 1 : 0) * sort.dir || num(a.id) - num(b.id);
    });
  }, [tasks, sort, names]); // eslint-disable-line react-hooks/exhaustive-deps -- projectName only reads names

  const pages = Math.max(1, Math.ceil(sorted.length / size));
  const p = Math.min(page, pages - 1);
  const shown = sorted.slice(p * size, p * size + size);
  const by = (key: SortKey) => {
    setSort((s) => (s.key === key ? (s.dir === 1 ? { key, dir: -1 } : { key: null, dir: 1 }) : { key, dir: 1 }));
    setPage(0);
  };
  const nav = "grid h-8 min-w-8 place-items-center rounded-md px-2 text-[12.5px] transition-colors disabled:pointer-events-none disabled:opacity-30";

  return (
    <div>
      <div className="overflow-x-auto rounded-xl border border-stone-200">
        <table className="w-full min-w-[760px] border-collapse text-[13.5px]">
          <thead className="border-b border-stone-200 bg-stone-50 text-left text-[12px] text-stone-500">
            <tr>
              <Th sort={sort} onSort={by} k="id" className="w-20">ID</Th>
              <Th sort={sort} onSort={by} k="title">Title</Th>
              <Th sort={sort} onSort={by} k="project" className="w-40">Project</Th>
              <Th sort={sort} onSort={by} k="assignee" className="w-36">Assignee</Th>
              <Th sort={sort} onSort={by} k="due" className="w-28">Due</Th>
              <Th sort={sort} onSort={by} k="status" className="w-28">Status</Th>
              <Th sort={sort} onSort={by} k="priority" className="w-24">Priority</Th>
            </tr>
          </thead>
          <tbody>
            {shown.map((t) => (
              <tr key={t.id} onClick={() => openTask(t)} tabIndex={0} onKeyDown={(e) => e.key === "Enter" && openTask(t)}
                className="cursor-pointer border-b border-stone-100 transition-colors last:border-b-0 hover:bg-stone-50 focus-visible:bg-stone-50 focus-visible:outline-none">
                <td className="px-3 py-2 font-mono text-[11.5px] text-stone-400">{t.id}</td>
                <td className={`max-w-0 truncate px-3 py-2 ${t.status === "done" ? "text-stone-400 line-through" : "text-stone-800"}`}>{t.title}</td>
                <td className="px-3 py-2">{projectName(t) ? <span className="rounded bg-stone-100 px-1.5 py-0.5 text-[12px] text-stone-600">{projectName(t)}</span> : <span className="text-stone-300">–</span>}</td>
                <td className="px-3 py-2"><span className="inline-flex items-center gap-2 text-stone-700"><Avatar login={t.assignee} />{t.assignee ?? <span className="text-stone-400">Unassigned</span>}</span></td>
                <td className={`px-3 py-2 tabular-nums ${isOverdue(t) ? "font-medium text-red-600" : "text-stone-600"}`}>{t.due ? fmtDate(t.due) : <span className="text-stone-300">–</span>}</td>
                <td className="px-3 py-2"><span className="inline-flex items-center gap-1.5 text-stone-700"><span className={`h-2 w-2 rounded-full ${STATUS_DOT[t.status]}`} />{STATUS_LABEL[t.status]}</span></td>
                <td className="px-3 py-2"><span className={`rounded-full px-2 py-0.5 text-[12px] ${t.priority === "high" ? "bg-red-50 text-red-700" : t.priority === "med" ? "bg-amber-50 text-amber-700" : "bg-stone-100 text-stone-500"}`}>{t.priority === "med" ? "Medium" : t.priority === "high" ? "High" : "Low"}</span></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-[12.5px] text-stone-500">
        <span>Showing {p * size + 1}–{p * size + shown.length} of {sorted.length}</span>
        <div className="flex items-center gap-1">
          <button onClick={() => setPage(p - 1)} disabled={p === 0} className={`${nav} hover:bg-stone-100`} aria-label="Previous page"><Icon name="left" /></button>
          {Array.from({ length: pages }, (_, i) => i).filter((i) => i === 0 || i === pages - 1 || Math.abs(i - p) <= 1).map((i, k, arr) => (
            <span key={i} className="flex items-center">
              {k > 0 && i - arr[k - 1] > 1 && <span className="px-1 text-stone-300">…</span>}
              <button onClick={() => setPage(i)} aria-current={i === p ? "page" : undefined}
                className={`${nav} ${i === p ? "bg-stone-900 font-medium text-white" : "hover:bg-stone-100"}`}>{i + 1}</button>
            </span>
          ))}
          <button onClick={() => setPage(p + 1)} disabled={p >= pages - 1} className={`${nav} hover:bg-stone-100`} aria-label="Next page"><Icon name="right" /></button>
          <div className="ml-2 w-32">
            <Select label="Rows per page" size="sm" value={String(size)} onChange={(v) => { setSize(Number(v)); setPage(0); }}
              options={[10, 25, 50, 100].map((n) => ({ value: String(n), label: `${n} per page` }))} />
          </div>
        </div>
      </div>
    </div>
  );
}

// Plain rows (My work, Daily), or the sortable paged table (Tasks → List).
export function TaskList({ tasks, empty, paged }: { tasks: Task[]; empty: string; paged?: boolean }) {
  if (!tasks.length) return <Empty>{empty}</Empty>;
  if (paged) return <TaskTable tasks={tasks} />;
  return <div className="flex flex-col">{tasks.map((t) => <TaskRow key={t.id} task={t} />)}</div>;
}
