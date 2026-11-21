"use client";

import { useState } from "react";
import { Board, FilterBar, TaskList, byUrgency, useFilters } from "@/components/tracker/Board";
import { Icon } from "@/components/tracker/controls";
import { useTracker } from "@/components/tracker/TrackerProvider";
import { BTN_PRIMARY, ErrorBanner, Loading, Page, PageHead } from "@/components/tracker/ui";

export default function TasksPage() {
  const { ready, error, openTask } = useTracker();
  const { f, setF, tasks } = useFilters();
  const [view, setView] = useState<"board" | "list">("board");
  return (
    <Page wide>
      <title>Tasks · Folio</title>
      <PageHead title="Tasks" sub={view === "board" ? "Drag a card to change its status. Click a card to edit it." : "Click a column to sort. Click a row to edit it."}>
        <div className="flex rounded-md bg-stone-100 p-0.5 text-[12.5px]" role="radiogroup" aria-label="View">
          {(["board", "list"] as const).map((v) => (
            <button key={v} role="radio" aria-checked={view === v} onClick={() => setView(v)}
              className={`rounded px-2.5 py-1 capitalize ${view === v ? "bg-white font-medium text-stone-900 shadow-sm" : "text-stone-500"}`}>{v}</button>
          ))}
        </div>
        <button onClick={() => openTask({ project: f.project && f.project !== "-" ? f.project : undefined })} className={BTN_PRIMARY}><Icon name="plus" />New task</button>
      </PageHead>
      {error && <ErrorBanner text={error} />}
      <FilterBar f={f} setF={setF} />
      {!ready ? <Loading /> : view === "board"
        ? <Board tasks={tasks} newDefaults={{ project: f.project && f.project !== "-" ? f.project : undefined }} />
        : <TaskList tasks={[...tasks].sort((a, b) => Number(a.status === "done") - Number(b.status === "done") || byUrgency(a, b))} empty="No tasks match these filters." paged />}
    </Page>
  );
}
