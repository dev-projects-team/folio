import { NextRequest, NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { people } from "@/lib/session";
import { BadOp, loadTracker, runOp } from "@/lib/tracker";

// GET: the whole tracker (tasks, projects, milestones) plus the team list.
// The ETag is the file's git sha, so an unchanged tracker costs the browser a 304 and no JSON work.
export async function GET(req: NextRequest) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "sign in" }, { status: 401 });
  const { data, sha } = await loadTracker();
  const team = people();
  const etag = `"${sha ?? "empty"}-${team.length}"`;
  const headers = { ETag: etag, "Cache-Control": "private, no-cache" };
  if (req.headers.get("if-none-match") === etag) return new NextResponse(null, { status: 304, headers });
  return NextResponse.json({ tracker: data, people: team, me: user.login }, { headers });
}

// POST one change: { op: "task.create", title, ... }. Returns the new tracker.
export async function POST(req: NextRequest) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "sign in" }, { status: 401 });
  try {
    const tracker = await runOp(await req.json(), user.login);
    return NextResponse.json({ tracker });
  } catch (e) {
    if (e instanceof BadOp) return NextResponse.json({ error: e.message }, { status: 400 });
    throw e;
  }
}
