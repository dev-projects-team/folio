import "server-only";
import { z } from "zod";
import { cleanPath } from "./paths";
import { Conflict, store } from "./store";
import { people } from "./session";
import {
  STATUSES, PRIORITIES, PROJECT_STATUSES, emptyTracker, projectId,
  type Tracker, type Task, type Project, type Milestone, type DailyMonth, type DailyEntry,
} from "./tracker-types";

// Tasks, projects and milestones: one JSON file in the content repo (a few hundred KB at most).
// Daily logs: one file per month, so the task file stays small. Every change is one git commit.
export class BadOp extends Error {}

const TRACKER = ".folio/tracker.json";
const dailyFile = (month: string) => `.folio/daily/${month}.json`;

export async function loadTracker(): Promise<{ data: Tracker; sha: string | null }> {
  const f = await store().readData(TRACKER);
  return f ? { data: { ...emptyTracker(), ...JSON.parse(f.content) }, sha: f.sha } : { data: emptyTracker(), sha: null };
}

// Read, change, write with the sha. If someone else wrote in between, GitHub rejects the write;
// read again and re-apply (the change is a function, so it applies cleanly to the newer data).
async function mutate<T>(file: string, empty: () => T, change: (d: T) => string): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    const f = await store().readData(file);
    const data: T = f ? { ...empty(), ...JSON.parse(f.content) } : empty();
    const message = change(data);
    try {
      await store().writeData(file, JSON.stringify(data, null, 1) + "\n", f?.sha ?? null, message);
      return data;
    } catch (e) {
      if (!(e instanceof Conflict)) throw e;
      if (attempt >= 6) throw new BadOp("Many people are saving at once. Try again in a moment.");
      // Random wait, so writers that collided do not collide again.
      await new Promise((r) => setTimeout(r, 50 + Math.random() * 150 * (attempt + 1)));
    }
  }
}

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "use YYYY-MM-DD");
const opt = <T extends z.ZodType>(t: T) => t.nullable().optional(); // null clears a field
const taskFields = {
  title: z.string().trim().min(1).max(200),
  notes: opt(z.string().max(20000)),
  project: opt(z.string()),
  milestone: opt(z.string()),
  assignee: opt(z.string()),
  status: z.enum(STATUSES),
  priority: z.enum(PRIORITIES),
  due: opt(date),
  doc: opt(z.string()),
};
const projectFields = {
  name: z.string().trim().min(1).max(80),
  status: z.enum(PROJECT_STATUSES),
  owner: opt(z.string()),
  folder: opt(z.string().max(200)),
  summary: opt(z.string().max(500)),
};
const milestoneFields = { title: z.string().trim().min(1).max(120), due: opt(date), done: z.boolean() };

export const Op = z.discriminatedUnion("op", [
  z.object({ op: z.literal("task.create"), ...taskFields, status: taskFields.status.default("todo"), priority: taskFields.priority.default("med") }),
  z.object({ op: z.literal("task.update"), id: z.string(), patch: z.object(taskFields).partial() }),
  z.object({ op: z.literal("task.delete"), id: z.string() }),
  z.object({ op: z.literal("project.create"), ...projectFields, status: projectFields.status.default("active") }),
  z.object({ op: z.literal("project.update"), id: z.string(), patch: z.object(projectFields).partial() }),
  z.object({ op: z.literal("milestone.create"), project: z.string(), ...milestoneFields, done: z.boolean().default(false) }),
  z.object({ op: z.literal("milestone.update"), id: z.string(), patch: z.object(milestoneFields).partial() }),
  z.object({ op: z.literal("milestone.delete"), id: z.string() }),
]);
export type Op = z.infer<typeof Op>;

const now = () => new Date().toISOString();
// Drop nulls (they mean "clear") so the file stays small.
const clean = <T extends object>(o: T): T => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== null && v !== undefined)) as T;

// The op without its "op" key: the fields to store.
const fields = <T extends { op: string }>(o: T): Omit<T, "op"> => {
  const { op, ...rest } = o; // eslint-disable-line @typescript-eslint/no-unused-vars
  return rest;
};

function find<T extends { id: string }>(list: T[], id: string, what: string): T {
  const x = list.find((i) => i.id.toLowerCase() === id.toLowerCase());
  if (!x) throw new BadOp(`No ${what} ${id}.`);
  return x;
}

// Checks the links a task or milestone points to, so the file never holds a broken reference.
function checkLinks(t: Tracker, f: { project?: string | null; milestone?: string | null; assignee?: string | null; doc?: string | null }) {
  if (f.project) find(t.projects, f.project, "project");
  if (f.milestone) {
    const m = find(t.milestones, f.milestone, "milestone");
    if (f.project && m.project !== f.project) throw new BadOp(`Milestone ${m.id} belongs to project ${m.project}.`);
  }
  if (f.assignee && !people().some((p) => p.toLowerCase() === f.assignee!.toLowerCase())) throw new BadOp(`${f.assignee} is not a team member.`);
  if (f.doc && !cleanPath(f.doc)) throw new BadOp(`Bad doc path ${f.doc}.`);
}

// Applies one change in place and returns the commit message.
function apply(t: Tracker, op: Op, who: string): string {
  switch (op.op) {
    case "task.create": {
      const f = fields(op);
      checkLinks(t, f);
      const id = `T-${++t.seq.task}`;
      const task = clean({ ...f, id, createdBy: who, createdAt: now(), updatedAt: now(), doneAt: f.status === "done" ? now() : undefined }) as Task;
      t.tasks.push(task);
      return `Task ${id}: add "${task.title}" (by ${who})`;
    }
    case "task.update": {
      const task = find(t.tasks, op.id, "task");
      checkLinks(t, { project: op.patch.project ?? task.project, milestone: op.patch.milestone === undefined ? task.milestone : op.patch.milestone, ...op.patch });
      if (op.patch.project !== undefined && op.patch.project !== task.project && op.patch.milestone === undefined) delete task.milestone;
      if (op.patch.status && op.patch.status !== task.status) {
        if (op.patch.status === "done") task.doneAt = now();
        else delete task.doneAt;
      }
      Object.assign(task, op.patch, { updatedAt: now() });
      Object.assign(task, clean(task));
      for (const k of Object.keys(op.patch) as (keyof Task)[]) if (op.patch[k as keyof typeof op.patch] === null) delete task[k];
      return `Task ${task.id}: ${Object.keys(op.patch).map((k) => (k === "status" ? `status ${op.patch.status}` : k)).join(", ")} (by ${who})`;
    }
    case "task.delete": {
      const task = find(t.tasks, op.id, "task");
      t.tasks = t.tasks.filter((x) => x !== task);
      return `Task ${task.id}: delete "${task.title}" (by ${who})`;
    }
    case "project.create": {
      const f = fields(op);
      const id = projectId(f.name, t.projects.map((p) => p.id));
      t.projects.push(clean({ ...f, id, createdAt: now() }) as Project);
      return `Project ${id}: add (by ${who})`;
    }
    case "project.update": {
      const p = find(t.projects, op.id, "project");
      Object.assign(p, op.patch);
      for (const k of Object.keys(op.patch) as (keyof Project)[]) if (p[k] === null) delete p[k];
      return `Project ${p.id}: ${Object.keys(op.patch).join(", ")} (by ${who})`;
    }
    case "milestone.create": {
      const f = fields(op);
      find(t.projects, f.project, "project");
      const id = `M-${++t.seq.milestone}`;
      t.milestones.push(clean({ ...f, id }) as Milestone);
      return `Milestone ${id}: add "${f.title}" (by ${who})`;
    }
    case "milestone.update": {
      const m = find(t.milestones, op.id, "milestone");
      Object.assign(m, op.patch);
      if (m.due === null) delete m.due;
      return `Milestone ${m.id}: ${Object.keys(op.patch).join(", ")} (by ${who})`;
    }
    case "milestone.delete": {
      const m = find(t.milestones, op.id, "milestone");
      t.milestones = t.milestones.filter((x) => x !== m);
      for (const task of t.tasks) if (task.milestone === m.id) delete task.milestone;
      return `Milestone ${m.id}: delete (by ${who})`;
    }
  }
}

export async function runOp(raw: unknown, who: string): Promise<Tracker> {
  const parsed = Op.safeParse(raw);
  if (!parsed.success) throw new BadOp(parsed.error.issues.map((i) => `${i.path.join(".") || "op"}: ${i.message}`).join("; "));
  return mutate(TRACKER, emptyTracker, (t) => apply(t, parsed.data, who));
}

// ---- Daily logs ----
export const DailyInput = z.object({
  date,
  done: z.string().max(5000).default(""),
  next: z.string().max(5000).default(""),
  blockers: z.string().max(2000).default(""),
});

export async function loadDaily(month: string): Promise<{ data: DailyMonth; sha: string | null }> {
  if (!/^\d{4}-\d{2}$/.test(month)) throw new BadOp("month must be YYYY-MM");
  const f = await store().readData(dailyFile(month));
  return f ? { data: JSON.parse(f.content), sha: f.sha } : { data: {}, sha: null };
}

export async function saveDaily(raw: unknown, who: string): Promise<DailyMonth> {
  const parsed = DailyInput.safeParse(raw);
  if (!parsed.success) throw new BadOp(parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; "));
  const { date: day, ...entry } = parsed.data;
  return mutate(dailyFile(day.slice(0, 7)), () => ({}) as DailyMonth, (m) => {
    const e: DailyEntry = { ...entry, at: now() };
    (m[day] ??= {})[who] = e;
    return `Daily ${day}: ${who}`;
  });
}
