"use client";

import "@blocknote/core/fonts/inter.css";
import "@blocknote/mantine/style.css";
import { BlockNoteView } from "@blocknote/mantine";
import { useCreateBlockNote } from "@blocknote/react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { cleanPath } from "@/lib/paths";
import { refreshSidebar } from "./Sidebar";
import { useUi } from "./tracker/controls";
import { useTheme } from "./theme";

const url = (p: string) => `/api/docs/${p.split("/").map(encodeURIComponent).join("/")}`;
type Status = "loading" | "saved" | "unsaved" | "saving" | "conflict" | "error" | "missing";

const TB = "inline-flex h-7 items-center rounded-md px-2.5 text-[12.5px] font-medium transition-[background-color,color,transform] duration-150 active:scale-[0.97]";
const TB_PRIMARY = `${TB} bg-stone-900 text-white hover:bg-stone-700`;
const TB_GHOST = `${TB} text-stone-500 hover:bg-stone-100 hover:text-stone-800`;

export default function DocEditor({ path }: { path: string }) {
  const editor = useCreateBlockNote();
  const router = useRouter();
  const { confirm } = useUi();
  const { resolved: theme } = useTheme();
  const sha = useRef<string>("");
  // Every sha this tab has loaded or saved. A poll that reports one of these is stale, not a new change.
  const seen = useRef(new Set<string>());
  // True while we load remote content into the editor, so that change does not count as a user edit.
  const applying = useRef(false);
  const [status, setStatus] = useState<Status>("loading");
  const [message, setMessage] = useState("");
  const [name, setName] = useState(path.replace(/\.md$/, ""));
  // Page width, remembered in this browser. Wide gives tables room.
  const [wide, setWide] = useState(false);
  useEffect(() => {
    // Read after mount: localStorage does not exist during server render.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setWide(localStorage.getItem("folio:wide") === "1");
  }, []);
  const toggleWide = () => {
    localStorage.setItem("folio:wide", wide ? "0" : "1");
    setWide(!wide);
  };

  // Load the doc into the editor. `live` lets a caller drop the result if the page changed meanwhile.
  const pull = useCallback(async (live: () => boolean = () => true) => {
    const r = await fetch(url(path), { cache: "no-store" });
    if (!live()) return;
    if (r.status === 404) return setStatus("missing");
    if (!r.ok) return setStatus("error");
    const doc = await r.json();
    if (seen.current.has(doc.sha) && sha.current) return; // stale read: we already have this or newer
    sha.current = doc.sha;
    seen.current.add(doc.sha);
    applying.current = true;
    editor.replaceBlocks(editor.document, editor.tryParseMarkdownToBlocks(doc.content));
    applying.current = false;
    setStatus("saved");
  }, [path, editor]);

  useEffect(() => {
    let live = true;
    // pull() sets state only after the fetch resolves, not synchronously in the effect.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    pull(() => live);
    return () => {
      live = false;
    };
  }, [pull]);

  // The sidebar polls doc versions. A new version of this doc: reload it if there are no local edits,
  // otherwise show the conflict state so the user can choose to reload.
  useEffect(() => {
    const onVersions = (e: Event) => {
      const v = (e as CustomEvent<Record<string, string>>).detail[path];
      if (!v || seen.current.has(v)) return;
      if (status === "saved") pull();
      else if (status === "unsaved") {
        setMessage("Changed by someone else. Reload to see it.");
        setStatus("conflict");
      }
    };
    window.addEventListener("folio:versions", onVersions);
    return () => window.removeEventListener("folio:versions", onVersions);
  }, [path, status, pull]);

  const save = useCallback(async () => {
    if (status === "loading" || status === "saving" || status === "missing") return;
    setStatus("saving");
    const content = editor.blocksToMarkdownLossy(editor.document);
    const r = await fetch(url(path), {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ content, sha: sha.current }),
    });
    const body = await r.json();
    if (r.status === 409) {
      setMessage(body.error);
      return setStatus("conflict");
    }
    if (!r.ok) {
      setMessage(body.error ?? "Save failed.");
      return setStatus("error");
    }
    sha.current = body.sha;
    seen.current.add(body.sha);
    setStatus("saved");
  }, [editor, path, status]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "s") {
        e.preventDefault();
        save();
      }
    };
    const onLeave = (e: BeforeUnloadEvent) => {
      if (status === "unsaved") e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("beforeunload", onLeave);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("beforeunload", onLeave);
    };
  }, [save, status]);

  async function rename() {
    const to = cleanPath(`${name.trim().replace(/\.md$/, "")}.md`);
    if (!to || to === path) return setName(path.replace(/\.md$/, ""));
    if (status === "unsaved") await save();
    const r = await fetch(url(path), { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ to }) });
    if (!r.ok) {
      setMessage((await r.json()).error ?? "Rename failed.");
      setName(path.replace(/\.md$/, ""));
      return setStatus("error");
    }
    refreshSidebar();
    router.replace(`/d/${to.split("/").map(encodeURIComponent).join("/")}`);
  }

  async function remove() {
    if (!(await confirm({ title: `Delete "${path.replace(/\.md$/, "")}"?`, body: "It stays in the git history.", action: "Delete doc", danger: true }))) return;
    const r = await fetch(url(path), { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ sha: sha.current }) });
    if (!r.ok) {
      setMessage((await r.json()).error ?? "Delete failed.");
      return setStatus("error");
    }
    refreshSidebar();
    router.push("/");
  }

  if (status === "missing") return <p className="p-12 text-stone-500">This doc does not exist. It may have been renamed or deleted.</p>;

  const label: Record<Status, string> = {
    loading: "Loading…", saved: "Saved", unsaved: "Unsaved changes", saving: "Saving…", conflict: message, error: message, missing: "",
  };

  return (
    <div className={`mx-auto px-6 py-10 ${wide ? "max-w-none" : "max-w-3xl"}`}>
      <div className="mb-6 flex items-center gap-3">
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          onBlur={rename}
          onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
          className="min-w-0 flex-1 rounded px-1 text-sm text-stone-500 outline-none hover:bg-stone-100 focus:bg-stone-100"
          title="Rename (use / for folders)"
        />
        <span className={`text-xs ${status === "conflict" || status === "error" ? "text-red-600" : "text-stone-400"}`}>{label[status]}</span>
        {/* Save appears only when there is something to save (no grey disabled button). */}
        {status === "conflict" ? (
          <button onClick={() => location.reload()} className={TB_PRIMARY}>Reload</button>
        ) : status === "unsaved" && (
          <button onClick={save} className={`${TB_PRIMARY} animate-[folio-pop_120ms_ease-out] motion-reduce:animate-none`}>Save</button>
        )}
        <button onClick={toggleWide} className={TB_GHOST} title="Change page width">
          {wide ? "Narrow" : "Wide"}
        </button>
        <button onClick={remove} className={`${TB_GHOST} hover:!bg-red-50 hover:!text-red-600`}>Delete</button>
      </div>
      <BlockNoteView
        editor={editor}
        theme={theme}
        editable={status !== "loading"}
        onChange={() => !applying.current && setStatus((s) => (s === "saved" ? "unsaved" : s))}
      />
    </div>
  );
}
