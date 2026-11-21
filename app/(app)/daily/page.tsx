"use client";

import { useState } from "react";
import { DateField, Icon } from "@/components/tracker/controls";
import { DailyForm, DailyView, useDaily } from "@/components/tracker/Daily";
import { useTracker } from "@/components/tracker/TrackerProvider";
import { Avatar, Loading, Page, PageHead, TaskRow, today } from "@/components/tracker/ui";

const shift = (d: string, days: number) => {
  const x = new Date(`${d}T12:00:00`);
  x.setDate(x.getDate() + days);
  return x.toLocaleDateString("en-CA");
};

// One day for the whole team: each person's log plus the tasks they finished that day.
export default function DailyPage() {
  const { tracker, people, me, ready } = useTracker();
  const [day, setDay] = useState(today());
  const { days, ready: dailyReady, save } = useDaily(day.slice(0, 7));
  const logs = days[day] ?? {};
  // Me first, then people with a log, then the rest.
  const order = [...people].sort((a, b) => Number(b === me) - Number(a === me) || Number(!!logs[b]) - Number(!!logs[a]) || a.localeCompare(b));
  const label = new Date(`${day}T12:00:00`).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });

  return (
    <Page wide>
      <title>Daily · Folio</title>
      <PageHead title="Daily" sub={`${label} · ${Object.keys(logs).length} of ${people.length} logged`}>
        <div className="flex items-center gap-1 text-[13px]">
          <button onClick={() => setDay(shift(day, -1))} className="grid h-9 w-9 place-items-center rounded-lg text-stone-500 transition-[background-color,transform] hover:bg-stone-100 active:scale-[0.94] disabled:pointer-events-none disabled:opacity-30" aria-label="Previous day"><Icon name="left" /></button>
          <div className="w-44"><DateField label="Day" value={day} max={today()} clearable={false} onChange={(v) => v && setDay(v)} /></div>
          <button onClick={() => setDay(shift(day, 1))} disabled={day >= today()} className="grid h-9 w-9 place-items-center rounded-lg text-stone-500 transition-[background-color,transform] hover:bg-stone-100 active:scale-[0.94] disabled:pointer-events-none disabled:opacity-30" aria-label="Next day"><Icon name="right" /></button>
          {day !== today() && <button onClick={() => setDay(today())} className="h-9 rounded-lg px-3 text-[13px] font-medium text-stone-600 transition-[background-color,transform] hover:bg-stone-100 active:scale-[0.97]">Today</button>}
        </div>
      </PageHead>
      {!ready || !dailyReady ? <Loading /> : (
        <div className="grid gap-4 md:grid-cols-2">
          {order.map((p) => {
            const finished = tracker.tasks.filter((t) => t.assignee === p && t.doneAt && new Date(t.doneAt).toLocaleDateString("en-CA") === day);
            return (
              <section key={p} className={`rounded-xl border p-5 ${p === me ? "border-stone-300 shadow-sm" : "border-stone-200"}`}>
                <h2 className="mb-3 flex items-center gap-2 text-[14px] font-semibold text-stone-800">
                  <Avatar login={p} /> {p}{p === me && <span className="text-[12px] font-normal text-stone-400">(you)</span>}
                </h2>
                {p === me ? <DailyForm key={day} date={day} entry={logs[p]} save={save} /> : <DailyView entry={logs[p]} />}
                {finished.length > 0 && (
                  <div className="mt-3 border-t border-stone-100 pt-2">
                    <p className="mb-1 text-[12px] font-medium text-stone-400">Tasks finished</p>
                    {finished.map((t) => <TaskRow key={t.id} task={t} />)}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}
    </Page>
  );
}
