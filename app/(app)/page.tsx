"use client";

import Link from "next/link";
import { byUrgency, TaskList } from "@/components/tracker/Board";
import { DailyForm, useDaily } from "@/components/tracker/Daily";
import { Icon } from "@/components/tracker/controls";
import { useTracker } from "@/components/tracker/TrackerProvider";
import { BTN_PRIMARY, ErrorBanner, Loading, Page, PageHead, daysAgo, isOverdue, today } from "@/components/tracker/ui";

// Home = "My work": my open tasks and today's log, so the day starts here.
export default function MyWork() {
  const { tracker, me, ready, error, openTask } = useTracker();
  const day = today();
  const { days, ready: dailyReady, save } = useDaily(day.slice(0, 7));
  const mine = tracker.tasks.filter((t) => t.assignee === me);
  const open = mine.filter((t) => t.status !== "done").sort(byUrgency);
  const weekAgo = daysAgo(7);
  const doneWeek = mine.filter((t) => t.status === "done" && (t.doneAt ?? "") > weekAgo);
  const overdue = open.filter(isOverdue).length;

  return (
    <Page>
      <title>My work · Folio</title>
      <PageHead title={me ? `Hi ${me}` : "My work"}
        sub={ready ? `${open.length} open · ${overdue ? `${overdue} overdue · ` : ""}${doneWeek.length} done this week` : undefined}>
        <button onClick={() => openTask({ assignee: me })} className={BTN_PRIMARY}><Icon name="plus" />New task</button>
      </PageHead>
      {error && <ErrorBanner text={error} />}

      <div className="grid gap-8 lg:grid-cols-[1fr_320px]">
        <div className="space-y-6">
          {!ready ? <Loading /> : (
            <>
              {(["doing", "blocked", "todo"] as const).map((s) => {
                const list = open.filter((t) => t.status === s);
                if (s !== "todo" && !list.length) return null;
                return (
                  <section key={s}>
                    <h2 className="mb-1 text-[13px] font-semibold text-stone-700">
                      {s === "doing" ? "In progress" : s === "blocked" ? "Blocked" : "To do"} <span className="font-normal text-stone-400">{list.length}</span>
                    </h2>
                    <TaskList tasks={list} empty="Nothing here. Add a task or pick one from the board." />
                  </section>
                );
              })}
              {doneWeek.length > 0 && (
                <section>
                  <h2 className="mb-1 text-[13px] font-semibold text-stone-700">Done this week <span className="font-normal text-stone-400">{doneWeek.length}</span></h2>
                  <TaskList tasks={doneWeek} empty="" />
                </section>
              )}
              <p className="text-[13px] text-stone-500">
                See the whole team on the <Link href="/tasks" className="text-blue-600 hover:underline">task board</Link>.
              </p>
            </>
          )}
        </div>

        <aside className="h-fit rounded-xl border border-stone-200 p-5 shadow-sm">
          <h2 className="mb-3 flex items-baseline justify-between text-[13px] font-semibold text-stone-700">
            Today&apos;s log
            <Link href="/daily" className="text-[12px] font-normal text-blue-600 hover:underline">Team logs</Link>
          </h2>
          {dailyReady && me ? <DailyForm key={day} date={day} entry={days[day]?.[me]} save={save} /> : <Loading />}
        </aside>
      </div>
    </Page>
  );
}
