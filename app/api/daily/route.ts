import { NextRequest, NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { BadOp, loadDaily, saveDaily } from "@/lib/tracker";

// GET ?month=YYYY-MM: every daily log in that month (date → person → entry).
export async function GET(req: NextRequest) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "sign in" }, { status: 401 });
  try {
    const { data, sha } = await loadDaily(req.nextUrl.searchParams.get("month") ?? "");
    const etag = `"${sha ?? "empty"}"`;
    const headers = { ETag: etag, "Cache-Control": "private, no-cache" };
    if (req.headers.get("if-none-match") === etag) return new NextResponse(null, { status: 304, headers });
    return NextResponse.json({ days: data }, { headers });
  } catch (e) {
    if (e instanceof BadOp) return NextResponse.json({ error: e.message }, { status: 400 });
    throw e;
  }
}

// POST { date, done, next, blockers }: save the signed-in person's log for that day.
export async function POST(req: NextRequest) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "sign in" }, { status: 401 });
  try {
    return NextResponse.json({ days: await saveDaily(await req.json(), user.login) });
  } catch (e) {
    if (e instanceof BadOp) return NextResponse.json({ error: e.message }, { status: 400 });
    throw e;
  }
}
