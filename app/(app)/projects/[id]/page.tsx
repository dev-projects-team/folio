"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { Board, FilterBar, useFilters } from "@/components/tracker/Board";
import { DateField, Icon, Select, Switch, TextField, useUi } from "@/components/tracker/controls";
import { useTracker } from "@/components/tracker/TrackerProvider";
import { BTN_GHOST, BTN_PRIMARY, Empty, Loading, Page, docHref, today } from "@/components/tracker/ui";
import { PROJECT_STATUSES, type Milestone } from "@/lib/tracker-types";

const STATUS_DOTS = { active: "bg-emerald-500", paused: "bg-amber-400", done: "bg-stone-400" };

export default function ProjectPage() {
  const id = decodeURIComponent(useParams<{ id: string }>().id);
  const { tracker, docs, ready, run, openTask } = useTracker();
  const { toast } = useUi();
  const { f, setF, tasks } = useFilters(id);
  const p = tracker.projects.find((x) => x.id === id);
  if (!ready) return <Page><Loading /></Page>;
  if (!p) return <Page><Empty>No project {id}. <Link href="/projects" className="text-blue-600 hover:underline">All projects</Link></Empty></Page>;

  const update = async (patch: Record<string, string | null>) => {
    const err = await run({ op: "project.update", id: p.id, patch });
    if (err) toast(err);
  };
  const folderDocs = p.folder ? docs.filter((d) => d.startsWith(`${p.folder}/`)) : [];
  const folders = [...new Set(docs.filter((d) => d.includes("/")).map((d) => d.slice(0, d.lastIndexOf("/"))))].sort();
  const milestones = tracker.milestones.filter((m) => m.project === p.id).sort((a, b) => (a.due ?? "9999").localeCompare(b.due ?? "9999"));
  const label = "mb-1.5 block text-[12px] font-medium text-stone-500";
  const inline = "-mx-2 w-[calc(100%+16px)] rounded-lg px-2 outline-none transition-colors hover:bg-stone-50 focus:bg-stone-50";

  return (
    <Page wide>
      <title>{`${p.name} · Folio`}</title>
      <nav className="mb-2 flex items-center gap-1 text-[12.5px] text-stone-400" aria-label="Breadcrumb">
        <Link href="/projects" className="rounded px-1 transition-colors hover:bg-stone-100 hover:text-stone-700">Projects</Link>
        <Icon name="right" className="h-3.5 w-3.5" />
        <span className="text-stone-600">{p.name}</span>
      </nav>
      <input defaultValue={p.name} key={p.name} aria-label="Project name"
        onBlur={(e) => e.target.value.trim() && e.target.value !== p.name && update({ name: e.target.value.trim() })}
        onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
        className={`${inline} py-1 text-2xl font-semibold text-stone-900`} />
      <input defaultValue={p.summary ?? ""} key={`s${p.summary}`} placeholder="Add a one-line summary" aria-label="Summary"
        onBlur={(e) => e.target.value !== (p.summary ?? "") && update({ summary: e.target.value || null })}
        onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
        className={`${inline} mt-0.5 py-1 text-[14px] text-stone-500 placeholder:text-stone-300`} />

      <div className="mt-4 grid max-w-md grid-cols-1 gap-3 sm:grid-cols-2">
        <div><span className={label}>Status</span>
          <Select label="Project status" value={p.status} onChange={(v) => update({ status: v })}
            options={PROJECT_STATUSES.map((s) => ({ value: s, label: s[0].toUpperCase() + s.slice(1), dot: STATUS_DOTS[s] }))} />
        </div>
        <div><span className={label}>Docs folder</span>
          <Select label="Docs folder" value={p.folder ?? ""} onChange={(v) => update({ folder: v || null })}
            options={[{ value: "", label: "None" }, ...[...new Set([...(p.folder ? [p.folder] : []), ...folders])].map((d) => ({ value: d, label: d }))]} />
        </div>
      </div>

      <div className="mt-8 grid gap-8 lg:grid-cols-2">
        <Milestones projectId={p.id} milestones={milestones} />
        <section>
          <h2 className="mb-2 text-[13px] font-semibold text-stone-700">Docs {p.folder && <span className="font-normal text-stone-400">in {p.folder}/</span>}</h2>
          {!p.folder ? <Empty>Pick a docs folder above to list its docs here.</Empty>
            : !folderDocs.length ? <Empty>No docs in {p.folder} yet.</Empty>
            : <ul className="max-h-[420px] overflow-y-auto rounded-lg border border-stone-200 p-1">
                <DocTree node={buildTree(folderDocs.map((d) => d.slice(p.folder!.length + 1)))} base={p.folder} />
              </ul>}
        </section>
      </div>

      <section className="mt-8">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-[13px] font-semibold text-stone-700">Tasks</h2>
          <button onClick={() => openTask({ project: p.id })} className={BTN_PRIMARY}><Icon name="plus" />New task</button>
        </div>
        <FilterBar f={f} setF={setF} hideProject />
        <Board tasks={tasks} newDefaults={{ project: p.id }} />
      </section>
    </Page>
  );
}

// Docs panel: folders start collapsed so a big folder stays one short list.
type Tree = { dirs: Map<string, Tree>; files: string[]; count: number };
function buildTree(paths: string[]): Tree {
  const root: Tree = { dirs: new Map(), files: [], count: 0 };
  for (const path of paths) {
    const parts = path.split("/");
    let node = root;
    node.count++;
    for (const dir of parts.slice(0, -1)) {
      if (!node.dirs.has(dir)) node.dirs.set(dir, { dirs: new Map(), files: [], count: 0 });
      node = node.dirs.get(dir)!;
      node.count++;
    }
    node.files.push(parts[parts.length - 1]);
  }
  return root;
}

const ROW = "flex w-full items-center gap-2 rounded-md py-1.5 pr-2 text-left text-[13.5px] text-stone-700 transition-colors hover:bg-stone-100";

function DocTree({ node, base, depth = 0 }: { node: Tree; base: string; depth?: number }) {
  const pad = { paddingLeft: 8 + depth * 18 };
  return (
    <>
      {[...node.dirs].sort(([a], [b]) => a.localeCompare(b)).map(([name, child]) => (
        <DocFolder key={name} name={name} node={child} base={`${base}/${name}`} depth={depth} />
      ))}
      {node.files.sort().map((f) => (
        <li key={f}>
          <Link href={docHref(`${base}/${f}`)} className={ROW} style={pad}>
            <span className="w-3.5" />
            <Icon name="file" className="h-4 w-4 text-stone-400" />
            <span className="truncate">{f.replace(/\.md$/, "")}</span>
          </Link>
        </li>
      ))}
    </>
  );
}

function DocFolder({ name, node, base, depth }: { name: string; node: Tree; base: string; depth: number }) {
  const [open, setOpen] = useState(false);
  return (
    <li>
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className={ROW} style={{ paddingLeft: 8 + depth * 18 }}>
        <Icon name="right" className={`h-3.5 w-3.5 text-stone-400 transition-transform duration-150 ${open ? "rotate-90" : ""}`} />
        <Icon name="folder" className="h-4 w-4 text-stone-400" />
        <span className="min-w-0 flex-1 truncate">{name}</span>
        <span className="text-[11.5px] tabular-nums text-stone-400">{node.count}</span>
      </button>
      {open && <ul><DocTree node={node} base={base} depth={depth + 1} /></ul>}
    </li>
  );
}

function Milestones({ projectId, milestones }: { projectId: string; milestones: Milestone[] }) {
  const { tracker, run } = useTracker();
  const { confirm, toast } = useUi();
  const [title, setTitle] = useState("");
  const [due, setDue] = useState("");
  const go = async (op: Record<string, unknown> & { op: string }) => {
    const err = await run(op);
    if (err) toast(err);
    return !err;
  };

  return (
    <section>
      <h2 className="mb-2 text-[13px] font-semibold text-stone-700">Milestones</h2>
      {milestones.length ? (
        <ul className="rounded-lg border border-stone-200 p-1">
          {milestones.map((m) => {
            const tasks = tracker.tasks.filter((t) => t.milestone === m.id);
            const done = tasks.filter((t) => t.status === "done").length;
            const late = !m.done && !!m.due && m.due < today();
            return (
              <li key={m.id} className="group flex items-center gap-3 rounded-md px-2 py-1.5 transition-colors hover:bg-stone-50">
                <Switch checked={m.done} onChange={(v) => go({ op: "milestone.update", id: m.id, patch: { done: v } })} label={`${m.title} done`} />
                <span className={`min-w-0 flex-1 truncate text-[13.5px] ${m.done ? "text-stone-400 line-through" : "text-stone-800"}`}>{m.title}</span>
                {tasks.length > 0 && <span className="rounded-full bg-stone-100 px-2 py-0.5 text-[11.5px] tabular-nums text-stone-500">{done}/{tasks.length}</span>}
                <div className="w-36">
                  <DateField size="sm" label={`${m.title} due date`} value={m.due ?? ""} tone={late ? "danger" : undefined}
                    onChange={(v) => go({ op: "milestone.update", id: m.id, patch: { due: v || null } })} />
                </div>
                <button aria-label={`Delete ${m.title}`}
                  onClick={async () => (await confirm({ title: `Delete "${m.title}"?`, body: "Its tasks stay; they just lose the milestone.", action: "Delete milestone", danger: true })) && go({ op: "milestone.delete", id: m.id })}
                  className="grid h-7 w-7 place-items-center rounded-md text-stone-300 opacity-0 transition-[opacity,color,background-color] hover:bg-red-50 hover:text-red-600 focus:opacity-100 group-hover:opacity-100">
                  <Icon name="trash" />
                </button>
              </li>
            );
          })}
        </ul>
      ) : <Empty>No milestones yet. They show on the roadmap.</Empty>}
      <form className="mt-2 flex gap-2" onSubmit={async (e) => {
        e.preventDefault();
        if (!title.trim()) return;
        if (await go({ op: "milestone.create", project: projectId, title: title.trim(), ...(due ? { due } : {}) })) {
          setTitle(""); setDue("");
        }
      }}>
        <TextField label="New milestone" value={title} onChange={setTitle} placeholder="Add a milestone" icon="plus" className="min-w-0 flex-1" />
        <div className="w-40"><DateField label="Milestone due date" value={due} onChange={setDue} placeholder="Due date" /></div>
        <button disabled={!title.trim()} className={BTN_GHOST}>Add</button>
      </form>
    </section>
  );
}
