"use client";

import Link from "next/link";
import { useState } from "react";
import { Icon } from "@/components/tracker/controls";
import { useTracker } from "@/components/tracker/TrackerProvider";
import { Empty, Loading, Page, PageHead, fmtDate, today } from "@/components/tracker/ui";

const MONTHS = 6;
const monthKey = (d: Date) => d.toISOString().slice(0, 7);
const addMonths = (d: Date, n: number) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, 1));

// Timeline: one row per project, one column per month. Each milestone sits at its due date.
export default function RoadmapPage() {
  const { tracker, ready } = useTracker();
  const [offset, setOffset] = useState(-1); // start one month back, so recent work stays visible
  const now = new Date();
  const start = addMonths(new Date(Date.UTC(now.getFullYear(), now.getMonth(), 1)), offset);
  const end = addMonths(start, MONTHS);
  const months = Array.from({ length: MONTHS }, (_, i) => addMonths(start, i));
  const span = end.getTime() - start.getTime();
  const pos = (date: string) => ((new Date(`${date}T00:00:00Z`).getTime() - start.getTime()) / span) * 100;
  const todayPos = pos(today());
  const projects = tracker.projects.filter((p) => p.status !== "done" || tracker.milestones.some((m) => m.project === p.id && m.due && m.due >= monthKey(start)));

  return (
    <Page wide>
      <title>Roadmap · Folio</title>
      <PageHead title="Roadmap" sub="Milestones by project. Add milestones on a project page.">
        <div className="flex items-center gap-1 text-[13px]">
          <button onClick={() => setOffset(offset - 3)} className="grid h-9 w-9 place-items-center rounded-lg text-stone-500 transition-[background-color,transform] hover:bg-stone-100 active:scale-[0.94]" aria-label="Earlier"><Icon name="left" /></button>
          <button onClick={() => setOffset(-1)} className="h-9 rounded-lg px-3 text-[13px] font-medium text-stone-600 transition-[background-color,transform] hover:bg-stone-100 active:scale-[0.97]">Today</button>
          <button onClick={() => setOffset(offset + 3)} className="grid h-9 w-9 place-items-center rounded-lg text-stone-500 transition-[background-color,transform] hover:bg-stone-100 active:scale-[0.94]" aria-label="Later"><Icon name="right" /></button>
        </div>
      </PageHead>
      {!ready ? <Loading /> : !projects.length ? <Empty>No projects yet. <Link href="/projects" className="text-blue-600 hover:underline">Create one</Link> and add milestones.</Empty> : (
        <div className="overflow-x-auto rounded-lg border border-stone-200">
          <div className="min-w-[760px]">
            <div className="grid grid-cols-[180px_1fr] border-b border-stone-200 bg-stone-50 text-[12px] font-medium text-stone-500">
              <div className="px-3 py-2">Project</div>
              <div className="grid" style={{ gridTemplateColumns: `repeat(${MONTHS}, 1fr)` }}>
                {months.map((m) => (
                  <div key={monthKey(m)} className="border-l border-stone-200 px-2 py-2">
                    {m.toLocaleDateString("en-GB", { month: "short", year: m.getUTCMonth() === 0 || m === months[0] ? "numeric" : undefined, timeZone: "UTC" })}
                  </div>
                ))}
              </div>
            </div>
            {projects.map((p) => {
              const ms = tracker.milestones.filter((m) => m.project === p.id);
              const dated = ms.filter((m) => m.due && pos(m.due) >= 0 && pos(m.due) <= 100);
              const outside = ms.filter((m) => !m.due || pos(m.due) < 0 || pos(m.due) > 100);
              return (
                <div key={p.id} className="grid grid-cols-[180px_1fr] border-b border-stone-100 last:border-b-0">
                  <div className="px-3 py-3">
                    <Link href={`/projects/${p.id}`} className="block truncate text-[13.5px] font-medium text-stone-800 hover:underline">{p.name}</Link>
                    {outside.length > 0 && <p className="mt-0.5 text-[11.5px] text-stone-400">{outside.length} not in view{outside.some((m) => !m.due) ? " or undated" : ""}</p>}
                  </div>
                  <div className="relative min-h-14">
                    <div className="absolute inset-0 grid" style={{ gridTemplateColumns: `repeat(${MONTHS}, 1fr)` }} aria-hidden>
                      {months.map((m) => <div key={monthKey(m)} className="border-l border-stone-100" />)}
                    </div>
                    {todayPos >= 0 && todayPos <= 100 && <div className="absolute inset-y-0 w-px bg-blue-400" style={{ left: `${todayPos}%` }} title="Today" />}
                    {dated.sort((a, b) => a.due!.localeCompare(b.due!)).map((m, i) => {
                      const tasks = tracker.tasks.filter((t) => t.milestone === m.id);
                      const done = tasks.filter((t) => t.status === "done").length;
                      const late = !m.done && m.due! < today();
                      return (
                        <Link key={m.id} href={`/projects/${p.id}`}
                          title={`${m.title} · ${fmtDate(m.due!)}${tasks.length ? ` · ${done}/${tasks.length} tasks done` : ""}${late ? " · overdue" : ""}`}
                          className={`absolute flex max-w-44 -translate-x-1.5 items-center gap-1.5 truncate rounded-full border px-2 py-0.5 text-[12px] transition-colors hover:z-10 hover:max-w-none
                            ${m.done ? "border-emerald-200 bg-emerald-50 text-emerald-800" : late ? "border-red-200 bg-red-50 text-red-700" : "border-stone-200 bg-white text-stone-700 hover:border-stone-400"}`}
                          style={{ left: `${pos(m.due!)}%`, top: `${8 + (i % 2) * 24}px` }}>
                          <span className={`h-2 w-2 shrink-0 rotate-45 ${m.done ? "bg-emerald-500" : late ? "bg-red-500" : "bg-stone-400"}`} />
                          {m.title}
                        </Link>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
      {ready && projects.length > 0 && (
        <p className="mt-3 flex flex-wrap gap-4 text-[12px] text-stone-500">
          <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rotate-45 bg-stone-400" />Planned</span>
          <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rotate-45 bg-red-500" />Overdue</span>
          <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rotate-45 bg-emerald-500" />Done</span>
          <span className="inline-flex items-center gap-1.5"><span className="h-3 w-px bg-blue-400" />Today</span>
        </p>
      )}
    </Page>
  );
}
