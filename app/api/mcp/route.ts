import type { AuthInfo } from "@modelcontextprotocol/server";
import { createMcpHandler, withMcpAuth } from "mcp-handler";
import { z } from "zod";
import { cleanPath } from "@/lib/paths";
import { isMember, people, verifyToken, type Via } from "@/lib/session";
import { Conflict, NotFound, store } from "@/lib/store";
import { BadOp, loadDaily, loadTracker, runOp, saveDaily } from "@/lib/tracker";
import { STATUSES, type Task, type Tracker } from "@/lib/tracker-types";

const INSTRUCTIONS = `Folio is the team's shared docs. Each doc is a Markdown file; folders are directories.
- Paths are relative and end in .md, e.g. "reels/day-3-plan.md". Use letters, numbers, spaces, - _ . and / only.
- Folders are plain containers with no page of their own. Writing "folder/doc.md" creates the folder.
- Use plain Markdown: headings, lists, checkboxes, links, code, and GitHub tables (| a | b |). No YAML front-matter or HTML; the editor drops them.
- To change a doc: read_doc first, then write_doc with the sha you read. If it fails with a conflict, read again and merge.
- Every write is a git commit in the signed-in user's name, so keep edits focused.

Folio also tracks work: projects (with milestones), tasks (T-12) and a daily log per person.
- list_tasks / list_projects to look; tracker_change to create or update (one change per call).
- Task status: todo, doing, blocked, done. Dates are YYYY-MM-DD. Assignees are team logins from list_projects.
- read_daily / write_daily for daily logs (done, next, blockers). write_daily writes the signed-in user's own log.`;

const text = (t: string) => ({ content: [{ type: "text" as const, text: t }] });
const fail = (t: string) => ({ content: [{ type: "text" as const, text: t }], isError: true });

// Runs one tool body with a checked path and the user's login; turns store errors into plain messages.
async function run(raw: string, authInfo: AuthInfo | undefined, fn: (p: string, login: string) => Promise<ReturnType<typeof text>>) {
  const login = String(authInfo?.extra?.login ?? "");
  const p = cleanPath(raw);
  if (!login) return fail("Not signed in.");
  if (!p) return fail(`Bad path "${raw}". It must be relative, end in .md and use only letters, numbers, spaces, - _ . /`);
  try {
    return await fn(p, login);
  } catch (e) {
    if (e instanceof NotFound) return fail(`No doc at ${p}.`);
    if (e instanceof Conflict) return fail(`Conflict at ${p}: the doc changed since you read it, or the target exists. Read it again.`);
    throw e;
  }
}

const docPath = z.string().describe('Doc path, for example "reels/day-3-plan.md"');

const handler = createMcpHandler(
  (server) => {
    server.registerTool(
      "list_docs",
      { title: "List docs", description: "List every doc path. Folders are the path prefixes.", inputSchema: z.object({}) },
      async () => text((await store().list()).join("\n") || "(no docs yet)"),
    );

    server.registerTool(
      "read_doc",
      { title: "Read doc", description: "Read one doc. Returns its sha (needed to edit or delete) and its Markdown.", inputSchema: z.object({ path: docPath }) },
      async ({ path }, ctx) => run(path, ctx.http?.authInfo, async (p) => {
        const d = await store().read(p);
        return text(`sha: ${d.sha}\n\n${d.content}`);
      }),
    );

    server.registerTool(
      "search_docs",
      {
        title: "Search docs",
        description: "Find docs whose path or text contains the query (case-insensitive). Returns matching lines.",
        inputSchema: z.object({ query: z.string().min(2) }),
      },
      async ({ query }) => {
        const q = query.toLowerCase();
        // ponytail: reads every doc per search; fine for a few hundred docs. Add an index if it gets slow.
        const paths = (await store().list()).slice(0, 300);
        const hits = await Promise.all(paths.map(async (p) => {
          const lines = (await store().read(p).catch(() => ({ content: "" }))).content.split("\n").filter((l) => l.toLowerCase().includes(q));
          return lines.length || p.toLowerCase().includes(q) ? `## ${p}\n${lines.slice(0, 5).join("\n")}` : null;
        }));
        return text(hits.filter(Boolean).join("\n\n") || "No matches.");
      },
    );

    server.registerTool(
      "write_doc",
      {
        title: "Create or update doc",
        description: "Create a doc (omit sha) or replace a doc's whole Markdown (pass the sha from read_doc).",
        inputSchema: z.object({ path: docPath, content: z.string(), sha: z.string().optional().describe("sha from read_doc; omit to create a new doc") }),
      },
      async ({ path, content, sha }, ctx) => run(path, ctx.http?.authInfo, async (p, login) =>
        text(`Saved ${p}. New sha: ${await store().write(p, content, sha ?? null, login)}`)),
    );

    server.registerTool(
      "move_doc",
      { title: "Rename or move doc", description: "Rename a doc or move it to another folder.", inputSchema: z.object({ path: docPath, to: docPath }) },
      async ({ path, to }, ctx) => run(path, ctx.http?.authInfo, async (p, login) => {
        const dest = cleanPath(to);
        if (!dest) return fail(`Bad target path "${to}".`);
        await store().rename(p, dest, login);
        return text(`Moved ${p} to ${dest}.`);
      }),
    );

    server.registerTool(
      "delete_doc",
      { title: "Delete doc", description: "Delete a doc. It stays in git history.", inputSchema: z.object({ path: docPath, sha: z.string() }) },
      async ({ path, sha }, ctx) => run(path, ctx.http?.authInfo, async (p, login) => {
        await store().remove(p, sha, login);
        return text(`Deleted ${p}.`);
      }),
    );
    // ---- Tracker: tasks, projects, milestones, daily logs ----
    const line = (t: Task, tr: Tracker) =>
      `${t.id} [${t.status}${t.priority === "high" ? ", high" : ""}] ${t.title}` +
      [t.assignee && `@${t.assignee}`, t.project && `project:${tr.projects.find((p) => p.id === t.project)?.name ?? t.project}`,
        t.milestone && `milestone:${t.milestone}`, t.due && `due:${t.due}`, t.doc && `doc:${t.doc}`].filter(Boolean).map((x) => ` ${x}`).join("");
    const guard = async (authInfo: AuthInfo | undefined, fn: (login: string) => Promise<ReturnType<typeof text>>) => {
      const login = String(authInfo?.extra?.login ?? "");
      if (!login) return fail("Not signed in.");
      try {
        return await fn(login);
      } catch (e) {
        if (e instanceof BadOp) return fail(e.message);
        throw e;
      }
    };

    server.registerTool(
      "list_tasks",
      {
        title: "List tasks",
        description: "List tasks, newest first. Filter by assignee login, project id, status, or text. Done tasks are left out unless status is 'done' or include_done is true.",
        inputSchema: z.object({
          assignee: z.string().optional(), project: z.string().optional(), status: z.enum(STATUSES).optional(),
          query: z.string().optional(), include_done: z.boolean().optional(), limit: z.number().int().min(1).max(500).optional(),
        }),
      },
      async (a, ctx) => guard(ctx.http?.authInfo, async () => {
        const { data } = await loadTracker();
        const q = a.query?.toLowerCase();
        const list = data.tasks.filter((t) =>
          (!a.assignee || t.assignee?.toLowerCase() === a.assignee.toLowerCase()) && (!a.project || t.project === a.project) &&
          (a.status ? t.status === a.status : a.include_done || t.status !== "done") &&
          (!q || t.title.toLowerCase().includes(q) || (t.notes ?? "").toLowerCase().includes(q)));
        const out = list.slice(-(a.limit ?? 100)).reverse();
        return text(out.length ? out.map((t) => line(t, data) + (t.notes ? `\n    ${t.notes.slice(0, 300).replace(/\n/g, " ")}` : "")).join("\n") : "No tasks match.");
      }),
    );

    server.registerTool(
      "list_projects",
      { title: "List projects", description: "Projects with their milestones and task counts, plus the team logins tasks can be assigned to.", inputSchema: z.object({}) },
      async (_a, ctx) => guard(ctx.http?.authInfo, async () => {
        const { data } = await loadTracker();
        const team = people();
        const body = data.projects.map((p) => {
          const tasks = data.tasks.filter((t) => t.project === p.id);
          const ms = data.milestones.filter((m) => m.project === p.id)
            .map((m) => `  - ${m.id} ${m.done ? "[done] " : ""}${m.title}${m.due ? ` (due ${m.due})` : ""}`);
          return [`${p.id}: ${p.name} [${p.status}]${p.folder ? ` docs:${p.folder}/` : ""} · ${tasks.filter((t) => t.status === "done").length}/${tasks.length} tasks done`, ...ms].join("\n");
        });
        return text(`Team: ${team.join(", ")}\n\n${body.join("\n\n") || "No projects yet."}`);
      }),
    );

    server.registerTool(
      "tracker_change",
      {
        title: "Change tasks, projects or milestones",
        description: `One change. Examples:
{"op":"task.create","title":"Fix login","assignee":"MATHAN-S","project":"folio","due":"2026-12-01","priority":"high"}
{"op":"task.update","id":"T-12","patch":{"status":"done"}}   (null in a patch clears a field)
{"op":"task.delete","id":"T-12"}
{"op":"project.create","name":"Reel pipeline","folder":"reels"}
{"op":"project.update","id":"reel-pipeline","patch":{"status":"paused"}}
{"op":"milestone.create","project":"reel-pipeline","title":"First 10 reels","due":"2026-12-15"}
{"op":"milestone.update","id":"M-3","patch":{"done":true}}`,
        inputSchema: z.object({ change: z.record(z.string(), z.unknown()).describe("The change object, with an op field") }),
      },
      async ({ change }, ctx) => guard(ctx.http?.authInfo, async (login) => {
        const t = await runOp(change, login);
        const kind = (change as { op?: string }).op;
        const id = kind === "task.create" ? `T-${t.seq.task}` : kind === "milestone.create" ? `M-${t.seq.milestone}` : (change as { id?: string }).id;
        const task = t.tasks.find((x) => x.id === id);
        return text(`Done: ${kind}${id ? ` ${id}` : ""}.${task ? `\n${line(task, t)}` : ""}`);
      }),
    );

    server.registerTool(
      "read_daily",
      { title: "Read daily logs", description: "Daily logs for one day (YYYY-MM-DD), every person.", inputSchema: z.object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }) },
      async ({ date }, ctx) => guard(ctx.http?.authInfo, async () => {
        const day = (await loadDaily(date.slice(0, 7))).data[date] ?? {};
        const body = Object.entries(day).map(([who, e]) =>
          `## ${who}\nDone: ${e.done || "-"}\nNext: ${e.next || "-"}${e.blockers ? `\nBlockers: ${e.blockers}` : ""}`);
        return text(body.join("\n\n") || `No logs for ${date}.`);
      }),
    );

    server.registerTool(
      "write_daily",
      {
        title: "Write my daily log",
        description: "Save the signed-in user's log for a day. Replaces that day's log, so include everything.",
        inputSchema: z.object({ date: z.string(), done: z.string(), next: z.string(), blockers: z.string().optional() }),
      },
      async (a, ctx) => guard(ctx.http?.authInfo, async (login) => {
        await saveDaily(a, login);
        return text(`Saved ${login}'s log for ${a.date}.`);
      }),
    );
  },
  { serverInfo: { name: "folio", version: "1.0.0" }, instructions: INSTRUCTIONS },
);

// Only signed-in team members: the token comes from Folio's own OAuth flow (/oauth/authorize),
// and the team lists are checked on every call.
async function verify(_req: Request, bearer?: string): Promise<AuthInfo | undefined> {
  const t = await verifyToken<{ login: string; via: Via; cid: string; exp: number }>("access", bearer);
  if (!t || !isMember(t.login, t.via)) return undefined;
  return { token: bearer!, clientId: t.cid, scopes: ["docs"], expiresAt: t.exp, extra: { login: t.login } };
}

const authed = withMcpAuth(handler, verify, { required: true });
// No server-to-client stream. An MCP client opens GET as a long-lived SSE stream; on Vercel each one
// ran until the function timeout (300 s × 2 GB) and used 94% of the Hobby compute in Nov 2026, which
// paused the whole account. The MCP spec lets a server answer 405 here; clients then use POST only.
export function GET() {
  return new Response(null, { status: 405, headers: { Allow: "POST, DELETE" } });
}

// Tool calls are short; cap anything that hangs.
export const maxDuration = 60;

export { authed as POST, authed as DELETE };
