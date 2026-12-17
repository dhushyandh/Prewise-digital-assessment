"use client";
import { useEffect, useState, useRef } from "react";
import {
  Layers,
  Plus,
  Search,
  ArrowRight,
  LogOut,
  RefreshCw,
  Eye,
  EyeOff,
  PenLine,
  ClipboardCheck,
  Check,
  LockKeyhole,
  CircleX,
  SlidersHorizontal,
  X,
  Sparkles,
  ChevronRight,
  FileText,
  Clock,
  CheckCircle,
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
  const [showPassword, reveal] = useState(false);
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
      {!session?.user ? (
        <main className="login">
          <aside aria-label="Folio workspace">
            <div>
              <h2>
                From draft
                <br />
                to decision.
              </h2>
              <p>
                Send requests, review details and follow every decision in one
                workspace.
              </p>
            </div>
          </aside>
          <div className="access">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                run(async () => {
                  await api("session", "POST", { id: account, password });
                  P("");
                  reveal(false);
                  await refresh();
                });
              }}
            >
              <b className="brand">
                <Layers />
                Folio
              </b>
              <h1>Welcome back</h1>
              <p>
                {session?.demo
                  ? "Choose a demo account to explore the workspace."
                  : "Choose your role and sign in to your workspace."}
              </p>
              <fieldset>
                <legend>Workspace role</legend>
                <div className="roles">
                  {(["creator", "reviewer"] as const).map((a) => {
                    const Icon = a === "creator" ? PenLine : ClipboardCheck;
                    return (
                      <button
                        type="button"
                        key={a}
                        aria-label={a}
                        aria-pressed={a === account}
                        onClick={() => {
                          if (a !== account) {
                            A(a);
                            P("");
                            fail("");
                            reveal(false);
                          }
                        }}
                      >
                        <Icon size={21} />
                        <span>{a}</span>
                        <small>
                          {a === "creator"
                            ? "Submit requests"
                            : "Review requests"}
                        </small>
                        <i>
                          {a === account && <Check size={12} strokeWidth={3} />}
                        </i>
                      </button>
                    );
                  })}
                </div>
              </fieldset>
              {!session?.demo && (
                <>
                  <label htmlFor="pass">Password</label>
                  <div className="password">
                    <LockKeyhole size={17} />
                    <input
                      id="pass"
                      required
                      type={showPassword ? "text" : "password"}
                      autoComplete="current-password"
                      placeholder="Enter your password"
                      value={password}
                      onChange={(e) => P(e.target.value)}
                    />
                    <button
                      type="button"
                      className="light"
                      aria-label={
                        showPassword ? "Hide password" : "Show password"
                      }
                      onClick={() => reveal(!showPassword)}
                    >
                      {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                    </button>
                  </div>
                </>
              )}
              {alert}
              <button className="enter" disabled={busy || !session}>
                {busy ? "Please wait" : session?.demo ? "Continue" : "Sign in"}{" "}
                <ArrowRight size={18} />
              </button>
            </form>
          </div>
        </main>
      ) : (
        <>
          <header>
            <div>
              <b className="brand">
                <Layers />
                Folio
              </b>
              <span className="identity">
                {creator ? <PenLine size={16} /> : <ClipboardCheck size={16} />}
                {session.user.role}
              </span>
              <button
                className="light exit"
                aria-label="Sign out"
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
                <span>Sign out</span>
              </button>
            </div>
          </header>
          <main className="workspace">
            <div className="banner">
              <div>
                <h1>{creator ? "My requests" : "Review queue"}</h1>
                <p>
                  {creator
                    ? "Create drafts and track their progress."
                    : "Review submitted requests and record a decision."}
                </p>
                {creator && (
                  <button disabled={busy} onClick={() => open("new")}>
                    <Plus size={17} />
                    New request
                  </button>
                )}
              </div>
            </div>
            <section>
              {(
                [
                  ["All", "Total requests", FileText],
                  ["Submitted", "Awaiting review", Clock],
                  ["Approved", "Approved", CheckCircle],
                  ["Rejected", "Rejected", CircleX],
                ] as [string, string, LucideIcon][]
              ).map(([s, label, Icon]) => (
                <button
                  type="button"
                  key={String(s)}
                  aria-pressed={filter === s}
                  onClick={() => choose(String(s))}
                >
                  <i className={s}>
                    <Icon size={20} />
                  </i>
                  {String(label)}
                  <strong>
                    {rows.filter((r) => s === "All" || r.status === s).length}
                  </strong>
                </button>
              ))}
            </section>
            <div className="panel">
              <div className="tools">
                <h2>
                  Requests <small>{result.length}</small>
                </h2>
                <div className="search">
                  <Search size={17} />
                  <input
                    aria-label="Search"
                    placeholder="Search requests"
                    value={query}
                    onChange={(e) => search(e.target.value)}
                  />
                </div>
                <div className="select">
                  <SlidersHorizontal size={15} />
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
                </div>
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
                  <img src="/inbox.svg" alt="" width="142" height="85" />
                  <h3>{rows.length ? "No matches" : "No requests yet"}</h3>
                  <p>
                    {rows.length
                      ? "Try another status or search."
                      : creator
                        ? "Select New request to create your first draft."
                        : "Submitted requests will appear here."}
                  </p>
                  {rows.length > 0 && (
                    <button
                      className="light"
                      onClick={() => {
                        search("");
                        choose("All");
                      }}
                    >
                      Clear filters
                    </button>
                  )}
                </div>
              ) : (
                <>
                  <div className="columns">
                    <span>Request</span>
                    <span>Status</span>
                    <span>Last updated</span>
                  </div>
                  {result.map((r) => (
                    <button
                      key={r.id}
                      className="row"
                      onClick={() => open(r.id)}
                    >
                      <i className="doc">
                        <FileText size={18} />
                      </i>
                      <div>
                        <b>{r.title}</b>
                        <small>{r.description}</small>
                      </div>
                      <em className={r.status}>{r.status}</em>
                      <time>{date(r.updated)}</time>
                      <ChevronRight size={17} />
                    </button>
                  ))}
                </>
              )}
            </div>
            <footer>
              {session.storage} ·{" "}
              {session.demo
                ? "Shared demo accounts. Use sample data only."
                : "Team workspace"}
            </footer>
            <dialog
              aria-labelledby="dialog-title"
              ref={dialog}
              onCancel={(e) => {
                if (busy) e.preventDefault();
                else close();
              }}
            >
              <div className="bar">
                <h2 id="dialog-title">
                  {id === "new" ? "New request" : "Request details"}
                </h2>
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
                      placeholder="Give your request a short title"
                      maxLength={120}
                      value={title}
                      onChange={(e) => T(e.target.value)}
                    />
                  </label>
                  <label>
                    Description
                    <textarea
                      required
                      placeholder="What do you need and why?"
                      maxLength={3000}
                      value={description}
                      onChange={(e) => D(e.target.value)}
                    />
                  </label>
                  {alert}
                  <button
                    disabled={!title.trim() || !description.trim() || busy}
                  >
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
                      <div className="event" key={h.status}>
                        <i className={h.status} />
                        <b>{h.status}</b>
                        <span>{h.by}</span>
                        <time>{date(h.at)}</time>
                      </div>
                    ))}
                    {alert}
                    <div className="actions">
                      {current.actions.map((action) => (
                        <button
                          key={action}
                          className={
                            ["Cancel", "Reject"].includes(action)
                              ? "danger"
                              : ""
                          }
                          disabled={busy}
                          onClick={() =>
                            run(async () => {
                              try {
                                await api("requests/" + id, "PATCH", {
                                  action,
                                });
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
        </>
      )}
    </>
  );
}
