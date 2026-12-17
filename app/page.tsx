"use client";
import { useEffect, useState, useRef } from "react";
import {
  Layers,
  Plus,
  Search,
  ArrowRight,
  LogOut,
  RefreshCw,
  Inbox,
  X,
  Sparkles,
  ChevronRight,
  FileText,
  Clock,
  CheckCircle,
  Archive,
  type LucideIcon,
} from "lucide-react";
import type { Item, User, Action } from "../lib/workflow";
type Row = Item & { actions: Action[] };
type Session = {
  user: User | null;
  demo: boolean;
  storage: string;
  ai: boolean;
};
const date = (s: string) =>
  new Date(s).toLocaleString("en-IN", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
async function api(url: string, method = "GET", body?: object) {
  const res = await fetch("/api/" + url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json();
  if (!res.ok) throw Error(data.error?.message || "Please retry.");
  return data;
}
export default function Home() {
  const [session, set] = useState<Session>(),
    [rows, save] = useState<Row[]>([]),
    [filter, choose] = useState("All"),
    [query, search] = useState(""),
    [busy, lock] = useState(false),
    [error, fail] = useState(""),
    [id, select] = useState(""),
    [title, T] = useState(""),
    [description, D] = useState(""),
    [notes, N] = useState(""),
    [account, A] = useState("creator"),
    [password, P] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const creator = session?.user?.role === "Creator";
  const current = rows.find((r) => r.id === id);
  async function refresh() {
    const s = await api("session");
    set(s);
    save(s.user ? await api("requests") : []);
  }
  async function run(fn: () => Promise<void>) {
    lock(true);
    fail("");
    try {
      await fn();
    } catch (e) {
      fail(e instanceof Error ? e.message : "Please retry.");
    } finally {
      lock(false);
    }
  }
  useEffect(() => {
    void run(refresh);
  }, []);
  function close() {
    dialog.current?.close();
    select("");
    fail("");
  }
  function open(key: string) {
    select(key);
    T("");
    D("");
    N("");
    fail("");
    dialog.current?.showModal();
  }
  const result = rows.filter(
    (r) =>
      (filter === "All" || r.status === filter) &&
      (r.title + " " + r.description)
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  const alert = error && <p role="alert">{error}</p>;
  return (
    <>
      <header>
        <div>
          <b>
            <Layers /> Folio
          </b>
          {session?.user && (
            <>
              <span>{session.user.role}</span>
              <button
                className="light"
                onClick={() =>
                  run(async () => {
                    await api("session", "DELETE");
                    save([]);
                    choose("All");
                    search("");
                    await refresh();
                  })
                }
                disabled={busy}
              >
                <LogOut size={16} />
                Sign out
              </button>
            </>
          )}
        </div>
      </header>
      {!session?.user ? (
        <main className="login">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              run(async () => {
                await api("session", "POST", { id: account, password });
                P("");
                await refresh();
              });
            }}
          >
            <h1>Request workspace</h1>
            <p>
              {session?.demo
                ? "Choose a demo account to explore the workflow."
                : "Sign in to manage team requests."}
            </p>
            <div className="roles">
              {["creator", "reviewer"].map((a) => (
                <button
                  key={a}
                  type="button"
                  aria-pressed={account === a}
                  onClick={() => A(a)}
                >
                  {a}
                </button>
              ))}
            </div>
            {!session?.demo && (
              <label>
                Password
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => P(e.target.value)}
                />
              </label>
            )}
            {alert}
            <button disabled={busy || !session}>
              Continue <ArrowRight size={17} />
            </button>
          </form>
        </main>
      ) : (
        <main>
          <div className="bar">
            <h1>{creator ? "My requests" : "Review queue"}</h1>
            {creator && (
              <button disabled={busy} onClick={() => open("new")}>
                <Plus size={18} />
                New request
              </button>
            )}
          </div>
          <section>
            {(
              [
                ["All", "Total requests", FileText],
                ["Submitted", "Awaiting review", Clock],
                ["Approved", "Approved", CheckCircle],
                ["Rejected", "Rejected", Archive],
              ] as [string, string, LucideIcon][]
            ).map(([s, label, Icon]) => (
              <button
                type="button"
                key={String(s)}
                aria-pressed={filter === s}
                onClick={() => choose(String(s))}
              >
                <Icon size={19} />
                {String(label)}
                <strong>
                  {rows.filter((r) => s === "All" || r.status === s).length}
                </strong>
              </button>
            ))}
          </section>
          <div className="panel">
            <div className="tools">
              <div className="search">
                <Search size={17} />
                <input
                  aria-label="Search"
                  placeholder="Search requests"
                  value={query}
                  onChange={(e) => search(e.target.value)}
                />
              </div>
              <select
                aria-label="Status"
                value={filter}
                onChange={(e) => choose(e.target.value)}
              >
                {[
                  "All",
                  ...(creator ? ["Draft"] : []),
                  "Submitted",
                  "Approved",
                  "Rejected",
                  "Cancelled",
                ].map((s) => (
                  <option key={s} value={s}>
                    {s === "All" ? "All statuses" : s}
                  </option>
                ))}
              </select>
              <button
                className="light"
                aria-label="Refresh"
                disabled={busy}
                onClick={() => run(refresh)}
              >
                <RefreshCw size={16} />
              </button>
            </div>
            {!id && alert}
            {result.length === 0 ? (
              <div className="empty">
                <Inbox size={38} />
                <h3>{rows.length ? "No matches" : "No requests yet"}</h3>
                <p>
                  {rows.length
                    ? "Try another status or search."
                    : creator
                      ? "Create a draft to get started."
                      : "Submitted requests will appear here."}
                </p>
              </div>
            ) : (
              result.map((r) => (
                <button key={r.id} className="row" onClick={() => open(r.id)}>
                  <div>
                    <b>{r.title}</b>
                    <small>{r.description}</small>
                  </div>
                  <em className={r.status}>{r.status}</em>
                  <time>{date(r.updated)}</time>
                  <ChevronRight size={17} />
                </button>
              ))
            )}
          </div>
          <footer>
            {session.storage} ·{" "}
            {session.demo
              ? "Shared demo accounts. Use sample data only."
              : "Team workspace"}
          </footer>
          <dialog
            ref={dialog}
            onCancel={(e) => {
              if (busy) e.preventDefault();
              else close();
            }}
          >
            <div className="bar">
              <h2>{id === "new" ? "New request" : "Request details"}</h2>
              <button
                className="light"
                aria-label="Close"
                disabled={busy}
                onClick={close}
              >
                <X size={17} />
              </button>
            </div>
            {id === "new" ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  run(async () => {
                    await api("requests", "POST", { title, description });
                    close();
                    choose("All");
                    search("");
                    await refresh();
                  });
                }}
              >
                {session.ai && (
                  <details>
                    <summary>Draft from notes with AI</summary>
                    <textarea
                      aria-label="Notes"
                      maxLength={4000}
                      placeholder="Notes will be sent to OpenAI. Omit sensitive data."
                      value={notes}
                      onChange={(e) => N(e.target.value)}
                    />
                    <button
                      type="button"
                      disabled={!notes.trim() || busy}
                      onClick={() =>
                        run(async () => {
                          const d = await api("extract", "POST", { notes });
                          T(d.title);
                          D(d.description);
                        })
                      }
                    >
                      <Sparkles size={16} />
                      Fill fields
                    </button>
                  </details>
                )}
                <label>
                  Title
                  <input
                    required
                    maxLength={120}
                    value={title}
                    onChange={(e) => T(e.target.value)}
                  />
                </label>
                <label>
                  Description
                  <textarea
                    required
                    maxLength={3000}
                    value={description}
                    onChange={(e) => D(e.target.value)}
                  />
                </label>
                {alert}
                <button disabled={!title.trim() || !description.trim() || busy}>
                  Save draft
                </button>
              </form>
            ) : (
              current && (
                <>
                  <em className={current.status}>{current.status}</em>
                  <h2>{current.title}</h2>
                  <p className="desc">{current.description}</p>
                  <h4>Activity</h4>
                  {current.history.map((h) => (
                    <p key={h.status}>
                      {h.status} · {h.by} · {date(h.at)}
                    </p>
                  ))}
                  {alert}
                  <div className="actions">
                    {current.actions.map((action) => (
                      <button
                        key={action}
                        className={
                          ["Cancel", "Reject"].includes(action) ? "danger" : ""
                        }
                        disabled={busy}
                        onClick={() =>
                          run(async () => {
                            try {
                              await api("requests/" + id, "PATCH", { action });
                              close();
                            } finally {
                              await refresh();
                            }
                          })
                        }
                      >
                        {action === "Cancel" ? "Cancel request" : action}
                      </button>
                    ))}
                  </div>
                </>
              )
            )}
          </dialog>
        </main>
      )}
    </>
  );
}
