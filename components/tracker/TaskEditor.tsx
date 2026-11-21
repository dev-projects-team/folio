"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { PRIORITIES, STATUSES, STATUS_LABEL, type Task } from "@/lib/tracker-types";
import { Combobox, DateField, Icon, Select, TextArea, useUi } from "./controls";
import { useTracker } from "./TrackerProvider";
import { BTN_GHOST, BTN_PRIMARY, STATUS_DOT, docHref } from "./ui";

type Form = {
  title: string; notes: string; status: Task["status"]; priority: Task["priority"];
  assignee: string; project: string; milestone: string; due: string; doc: string;
};
const KEYS = ["title", "notes", "status", "priority", "assignee", "project", "milestone", "due", "doc"] as const;
const PRIO_LABEL = { low: "Low", med: "Medium", high: "High" };
const PRIO_DOT = { low: "bg-stone-300", med: "bg-amber-400", high: "bg-red-500" };

// Create or edit one task. Opened from any page through useTracker().openTask(task or defaults).
export default function TaskEditor({ task, onClose }: { task: Partial<Task>; onClose: () => void }) {
  const { tracker, people, me, docs, run } = useTracker();
  const { confirm, toast } = useUi();
  const isNew = !task.id;
  const start: Form = {
    title: task.title ?? "", notes: task.notes ?? "", status: task.status ?? "todo", priority: task.priority ?? "med",
    assignee: task.assignee ?? (isNew ? me : ""), project: task.project ?? "", milestone: task.milestone ?? "",
    due: task.due ?? "", doc: task.doc ?? "",
  };
  const [f, setF] = useState<Form>(start);
  const [busy, setBusy] = useState(false);
  const [titleError, setTitleError] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF((x) => ({ ...x, [k]: v, ...(k === "project" ? { milestone: "" } : {}) }));
  const milestones = tracker.milestones.filter((m) => m.project === f.project);

  // Open as a modal (focus trap, Esc closes). No close() on cleanup: closing fires onClose, which would
  // unmount the editor during React's dev double-mount. Removing the element closes it anyway.
  useEffect(() => {
    if (!dialog.current!.open) dialog.current!.showModal();
  }, []);

  async function save(e?: React.FormEvent) {
    e?.preventDefault();
    if (!f.title.trim()) return setTitleError(true);
    setBusy(true);
    let err: string | null;
    if (isNew) {
      const fields = Object.fromEntries(KEYS.filter((k) => f[k] !== "").map((k) => [k, f[k]]));
      err = await run({ op: "task.create", ...fields });
    } else {
      // Only the changed fields; an emptied field is sent as null, which clears it.
      const patch = Object.fromEntries(KEYS.filter((k) => f[k] !== start[k]).map((k) => [k, f[k] === "" ? null : f[k]]));
      err = Object.keys(patch).length ? await run({ op: "task.update", id: task.id!, patch }) : null;
    }
    setBusy(false);
    if (err) return toast(err);
    toast(isNew ? "Task created" : "Task saved", "ok");
    onClose();
  }

  async function remove() {
    const ok = await confirm({ title: `Delete ${task.id}?`, body: `"${task.title}" leaves the board. It stays in git history.`, action: "Delete task", danger: true });
    if (!ok) return;
    setBusy(true);
    const err = await run({ op: "task.delete", id: task.id! });
    setBusy(false);
    if (err) return toast(err);
    toast(`${task.id} deleted`, "ok");
    onClose();
  }

  const label = "mb-1.5 block text-[12px] font-medium text-stone-500";
  return (
    <dialog ref={dialog} onClose={onClose} onClick={(e) => e.target === dialog.current && onClose()}
      className="m-auto w-[min(640px,calc(100vw-32px))] overflow-visible rounded-xl p-0 shadow-2xl backdrop:bg-stone-900/30 animate-[folio-pop_150ms_ease-out] motion-reduce:animate-none">
      <form onSubmit={save} onKeyDown={(e) => (e.metaKey || e.ctrlKey) && e.key === "Enter" && save()} className="p-6">
        <div className="mb-3 flex items-center gap-2 text-[12px] text-stone-400">
          <span className="rounded bg-stone-100 px-1.5 py-0.5 font-mono text-stone-500">{task.id ?? "New task"}</span>
          {task.createdBy && <span>added by {task.createdBy}</span>}
          <button type="button" onClick={onClose} aria-label="Close"
            className="ml-auto grid h-7 w-7 place-items-center rounded-md text-stone-400 transition-colors hover:bg-stone-100 hover:text-stone-700">
            <Icon name="x" />
          </button>
        </div>
        <input autoFocus value={f.title} onChange={(e) => { set("title", e.target.value); setTitleError(false); }} placeholder="Task title" aria-label="Task title"
          aria-invalid={titleError}
          className={`-mx-2 mb-1 w-[calc(100%+16px)] rounded-lg px-2 py-1 text-xl font-semibold text-stone-900 outline-none transition-colors placeholder:text-stone-300 hover:bg-stone-50 focus:bg-stone-50 ${titleError ? "ring-1 ring-red-300" : ""}`} />
        <p className={`mb-4 h-4 text-[12px] ${titleError ? "text-red-600" : "text-transparent"}`}>Give the task a title.</p>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <div><span className={label}>Status</span>
            <Select label="Status" value={f.status} onChange={(v) => set("status", v as Form["status"])}
              options={STATUSES.map((s) => ({ value: s, label: STATUS_LABEL[s], dot: STATUS_DOT[s] }))} />
          </div>
          <div><span className={label}>Assignee</span>
            <Select label="Assignee" value={f.assignee} onChange={(v) => set("assignee", v)}
              options={[{ value: "", label: "Unassigned" }, ...people.map((p) => ({ value: p, label: p, hint: p === me ? "you" : undefined }))]} />
          </div>
          <div><span className={label}>Priority</span>
            <Select label="Priority" value={f.priority} onChange={(v) => set("priority", v as Form["priority"])}
              options={PRIORITIES.map((p) => ({ value: p, label: PRIO_LABEL[p], dot: PRIO_DOT[p] }))} />
          </div>
          <div><span className={label}>Project</span>
            <Select label="Project" value={f.project} onChange={(v) => set("project", v)}
              options={[{ value: "", label: "No project" }, ...tracker.projects.filter((p) => p.status !== "done" || p.id === f.project).map((p) => ({ value: p.id, label: p.name }))]} />
          </div>
          <div><span className={label}>Milestone</span>
            <Select label="Milestone" value={f.milestone} onChange={(v) => set("milestone", v)} disabled={!milestones.length}
              placeholder={f.project ? "No milestones" : "Pick a project first"}
              options={milestones.length ? [{ value: "", label: "None" }, ...milestones.map((m) => ({ value: m.id, label: m.title }))] : []} />
          </div>
          <div><span className={label}>Due</span>
            <DateField label="Due date" value={f.due} onChange={(v) => set("due", v)} />
          </div>
        </div>

        <div className="mt-4">
          <span className={label}>Linked doc</span>
          <div className="flex items-center gap-2">
            <div className="min-w-0 flex-1">
              <Combobox label="Linked doc" value={f.doc} onChange={(v) => set("doc", v)} suggestions={docs} placeholder="Search docs to link" />
            </div>
            {f.doc && docs.includes(f.doc) && (
              <Link href={docHref(f.doc)} onClick={onClose} className={BTN_GHOST}>Open doc</Link>
            )}
          </div>
        </div>

        <div className="mt-4">
          <span className={label}>Notes</span>
          <TextArea label="Notes" value={f.notes} onChange={(v) => set("notes", v)} minRows={4} placeholder="Details, links, acceptance checks…" />
        </div>

        <div className="mt-6 flex items-center gap-2">
          {!isNew && (
            <button type="button" onClick={remove} disabled={busy}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-[13px] font-medium text-red-600 transition-[background-color,transform] hover:bg-red-50 active:scale-[0.97] disabled:opacity-50">
              <Icon name="trash" /> Delete
            </button>
          )}
          <span className="ml-auto hidden items-center gap-1 text-[11.5px] text-stone-400 sm:inline-flex">
            <kbd className="rounded border border-stone-200 bg-stone-50 px-1 font-sans">⌘</kbd>
            <kbd className="rounded border border-stone-200 bg-stone-50 px-1 font-sans">Enter</kbd> to save
          </span>
          <button type="button" onClick={onClose} className={BTN_GHOST}>Cancel</button>
          <button disabled={busy} className={BTN_PRIMARY}>{busy ? "Saving…" : isNew ? "Create task" : "Save changes"}</button>
        </div>
      </form>
    </dialog>
  );
}
