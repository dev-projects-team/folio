"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useTracker } from "@/components/tracker/TrackerProvider";
import { projectId } from "@/lib/tracker-types";
import { Icon, TextField, useUi } from "@/components/tracker/controls";
import { Avatar, BTN_GHOST, BTN_PRIMARY, Empty, Loading, Page, PageHead, fmtDate } from "@/components/tracker/ui";

export default function ProjectsPage() {
  const { tracker, ready, run } = useTracker();
  const { toast } = useUi();
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const router = useRouter();

  async function add(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    const id = projectId(name.trim(), tracker.projects.map((p) => p.id));
    const err = await run({ op: "project.create", name: name.trim() });
    if (err) return toast(err);
    setName("");
    setAdding(false);
    router.push(`/projects/${id}`); // open it to add milestones and link a docs folder
  }

  const order = { active: 0, paused: 1, done: 2 };
  const projects = [...tracker.projects].sort((a, b) => order[a.status] - order[b.status] || a.name.localeCompare(b.name));

  return (
    <Page wide>
      <title>Projects · Folio</title>
      <PageHead title="Projects" sub="Each project groups tasks and milestones, and can point to a docs folder.">
        <button onClick={() => setAdding(true)} className={BTN_PRIMARY}><Icon name="plus" />New project</button>
      </PageHead>
      {adding && (
        <form onSubmit={add} className="mb-6 flex flex-wrap items-center gap-2 rounded-xl border border-stone-200 p-3 animate-[folio-pop_150ms_ease-out] motion-reduce:animate-none">
          <TextField label="Project name" value={name} onChange={setName} placeholder="Project name, e.g. Reel pipeline" icon="plus" autoFocus
            onKeyDown={(e) => e.key === "Escape" && setAdding(false)} className="w-80" />
          <button disabled={!name.trim()} className={BTN_PRIMARY}>Create project</button>
          <button type="button" onClick={() => setAdding(false)} className={BTN_GHOST}>Cancel</button>
        </form>
      )}
      {!ready ? <Loading /> : !projects.length ? <Empty>No projects yet. Create one to group tasks.</Empty> : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {projects.map((p) => {
            const tasks = tracker.tasks.filter((t) => t.project === p.id);
            const done = tasks.filter((t) => t.status === "done").length;
            const next = tracker.milestones.filter((m) => m.project === p.id && !m.done).sort((a, b) => (a.due ?? "9999").localeCompare(b.due ?? "9999"))[0];
            const pct = tasks.length ? Math.round((done / tasks.length) * 100) : 0;
            return (
              <Link key={p.id} href={`/projects/${p.id}`}
                className={`rounded-lg border border-stone-200 p-4 transition-colors hover:border-stone-300 hover:bg-stone-50 ${p.status !== "active" ? "opacity-60" : ""}`}>
                <div className="flex items-center gap-2">
                  <h2 className="min-w-0 flex-1 truncate text-[15px] font-semibold text-stone-900">{p.name}</h2>
                  {p.status !== "active" && <span className="rounded bg-stone-100 px-1.5 py-0.5 text-[11px] capitalize text-stone-500">{p.status}</span>}
                  {p.owner && <Avatar login={p.owner} />}
                </div>
                {p.summary && <p className="mt-1 line-clamp-2 text-[13px] text-stone-500">{p.summary}</p>}
                <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-stone-100" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
                  <div className="h-full rounded-full bg-emerald-500" style={{ width: `${pct}%` }} />
                </div>
                <p className="mt-2 text-[12px] text-stone-500">
                  {done}/{tasks.length} tasks done
                  {next && <> · next: {next.title}{next.due && ` (${fmtDate(next.due)})`}</>}
                </p>
              </Link>
            );
          })}
        </div>
      )}
    </Page>
  );
}
