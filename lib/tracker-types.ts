// Shared by the server (lib/tracker.ts) and the browser (components/tracker).
export const STATUSES = ["todo", "doing", "blocked", "done"] as const;
export const PRIORITIES = ["low", "med", "high"] as const;
export const PROJECT_STATUSES = ["active", "paused", "done"] as const;
export type Status = (typeof STATUSES)[number];
export type Priority = (typeof PRIORITIES)[number];

export type Project = {
  id: string; // slug
  name: string;
  status: (typeof PROJECT_STATUSES)[number];
  owner?: string;
  folder?: string; // docs folder in Folio, e.g. "Berow"
  summary?: string;
  createdAt: string;
};
export type Milestone = { id: string; project: string; title: string; due?: string; done: boolean };
export type Task = {
  id: string; // T-12
  title: string;
  notes?: string;
  project?: string;
  milestone?: string;
  assignee?: string;
  status: Status;
  priority: Priority;
  due?: string; // YYYY-MM-DD
  doc?: string; // linked doc path
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  doneAt?: string;
};
export type Tracker = { seq: { task: number; milestone: number }; projects: Project[]; milestones: Milestone[]; tasks: Task[] };
export const emptyTracker = (): Tracker => ({ seq: { task: 0, milestone: 0 }, projects: [], milestones: [], tasks: [] });

export type DailyEntry = { done: string; next: string; blockers: string; at: string };
export type DailyMonth = Record<string, Record<string, DailyEntry>>; // date → login → entry

export const STATUS_LABEL: Record<Status, string> = { todo: "To do", doing: "Doing", blocked: "Blocked", done: "Done" };

// Project id from its name: "Reel Pipeline" → "reel-pipeline", then "-2", "-3" if taken.
// Shared so the browser knows the id of a project it just created.
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "project";
export function projectId(name: string, taken: string[]): string {
  let id = slug(name);
  for (let i = 2; taken.includes(id); i++) id = `${slug(name)}-${i}`;
  return id;
}
