"use client";
import { useEffect, useState, useRef } from "react";
import {
  ArrowDownWideNarrow,
  LoaderCircle,
  Send,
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
import { installed, generateLocally } from "../lib/browser-model";
import type { Item, User, Action } from "../lib/workflow";
type Row = Item & { actions: Action[] };
type Session = {
  user: User | null;
  demo: boolean;
  storage: string;
  ai: string | null;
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
  const [notice, notify] = useState<{ text: string; bad?: boolean } | null>(
    null,
  );
  const [oldest, sort] = useState(false);
  const [assistant, expand] = useState(false);
  const [suggestion, suggest] = useState<{
    title: string;
    description: string;
  } | null>(null);
  const [generating, generate] = useState(false);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => notify(null), 4400);
    return () => clearTimeout(timer);
  }, [notice]);
  const toast = notice && (
    <div
      role={notice.bad ? "alert" : "status"}
      className={"toast" + (notice.bad ? " warning" : "")}
    >
      {notice.bad ? <CircleX size={20} /> : <CheckCircle size={20} />}
      <span>{notice.text}</span>
      <button
        type="button"
        aria-label="Dismiss notification"
        onClick={() => notify(null)}
      >
        <X size={16} />
      </button>
    </div>
  );
  const dialog = useRef<HTMLDialogElement>(null);
  const creator = session?.user?.role === "Creator";
  const current = rows.find((r) => r.id === id);
  async function refresh() {
    const s = await api("session");
    if (!s.ai && s.user?.role === "Creator" && (await installed()))
      s.ai = "on-device";
    set(s);
    const next = s.user ? await api("requests") : [];
    rowsRef.current = next;
    save(next);
  }
  async function run(fn: () => Promise<void>) {
    revision.current++;
    busyRef.current = true;
    lock(true);
    fail("");
    try {
      await fn();
    } catch (e) {
      const text = e instanceof Error ? e.message : "Please retry.";
      fail(text);
      notify({ text, bad: true });
    } finally {
      busyRef.current = false;
      lock(false);
    }
  }
  useEffect(() => {
    void run(refresh);
  }, []);
  const [live, setLive] = useState(false);
  const revision = useRef(0);
  const busyRef = useRef(false);
  const rowsRef = useRef(rows);
  useEffect(() => {
    rowsRef.current = rows;
  }, [rows]);
  useEffect(() => {
    const accountId = session?.user?.id;
    if (!accountId) {
      setLive(false);
      return;
    }
    let active = true,
      fetching = false,
      queued = false;
    async function sync() {
      if (!active) return;
      if (busyRef.current) {
        scheduleRetry(250);
        return;
      }
      if (fetching) {
        queued = true;
        return;
      }
      fetching = true;
      const version = revision.current;
      try {
        const s = await api("session");
        if (!active) return;
        if (version !== revision.current) {
          scheduleRetry(250);
          return;
        }
        if (s.user?.id !== accountId) {
          window.location.reload();
          return;
        }
        const next: Row[] = await api("requests");
        if (!active) return;
        if (version !== revision.current) {
          scheduleRetry(250);
          return;
        }
        const old = new Map(rowsRef.current.map((r) => [r.id, r.status]));
        const changed = next.find((r) => old.get(r.id) !== r.status);
        rowsRef.current = next;
        save(next);
        if (changed) {
          const text =
            changed.status === "Submitted"
              ? "New request awaiting review."
              : "Request " + changed.status.toLowerCase() + ".";
          notify({ text });
        }
      } catch {
        if (active) {
          setLive(false);
          scheduleRetry();
        }
      } finally {
        fetching = false;
        if (queued) {
          queued = false;
          void sync();
        }
      }
    }
    let retry: number | undefined;
    function scheduleRetry(delay = 5000) {
      if (!retry)
        retry = window.setTimeout(() => {
          retry = undefined;
          void sync();
        }, delay);
    }
    const events = new EventSource("/api/events");
    events.onmessage = () => {
      setLive(true);
      void sync();
    };
    events.onerror = () => {
      setLive(false);
      scheduleRetry();
    };
    function onFocus() {
      if (!document.hidden) void sync();
    }
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onFocus);
    return () => {
      active = false;
      events.close();
      window.clearTimeout(retry);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onFocus);
    };
  }, [session?.user?.id]);
  function close() {
    dialog.current?.close();
    select("");
    notify(null);
    fail("");
  }
  function open(key: string, withAI = false) {
    notify(null);
    expand(withAI);
    suggest(null);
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
  if (oldest) result.reverse();
  const alert = error && <p className="errorText">{error}</p>;
  return (
    <>
      {!id && toast}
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
                <img src="/folio.svg" alt="" width="40" height="40" />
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
                <img src="/folio.svg" alt="" width="40" height="40" />
                Folio
              </b>
              <span
                className={"connection" + (live ? " online" : "")}
                role="status"
              >
                {live ? "Live" : "Connecting"}
              </span>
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
                    sort(false);
                    await refresh();
                    notify({ text: "Signed out." });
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
                    : rows.filter((r) => r.status === "Submitted").length === 1
                      ? "1 request needs your decision."
                      : rows.some((r) => r.status === "Submitted")
                        ? rows.filter((r) => r.status === "Submitted").length +
                          " requests need your decision."
                        : "You’re all caught up."}
                </p>
                {creator && (
                  <div className="compose">
                    <button disabled={busy} onClick={() => open("new")}>
                      <Plus size={17} />
                      New request
                    </button>
                    {session.ai && (
                      <button
                        disabled={busy}
                        className="assist"
                        onClick={() => open("new", true)}
                      >
                        <Sparkles size={16} />
                        Draft with AI
                      </button>
                    )}
                  </div>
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
                  onClick={() => choose(filter === s ? "All" : String(s))}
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
                  className="light sort"
                  title={oldest ? "Oldest first" : "Newest first"}
                  aria-pressed={oldest}
                  aria-label="Oldest first"
                  onClick={() => sort(!oldest)}
                >
                  <ArrowDownWideNarrow size={17} />
                </button>
                <button
                  className="light"
                  aria-label="Refresh"
                  disabled={busy}
                  onClick={() =>
                    run(async () => {
                      await refresh();
                      notify({ text: "Requests refreshed." });
                    })
                  }
                >
                  <RefreshCw size={16} />
                </button>
              </div>
              {(oldest || filter !== "All" || query) && (
                <div className="filterline">
                  <span>
                    {filter === "All" ? "All statuses" : filter} ·{" "}
                    {oldest ? "Oldest first" : "Newest first"}
                  </span>
                  <button
                    onClick={() => {
                      sort(false);
                      choose("All");
                      search("");
                    }}
                  >
                    Reset view
                  </button>
                </div>
              )}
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
                    <div className="requestLine" key={r.id}>
                      <button className="row" onClick={() => open(r.id)}>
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
                      {r.actions.includes("Submit") && (
                        <div className="draftBar">
                          <span>Private draft · Only you can see this</span>
                          <button
                            disabled={busy}
                            onClick={() =>
                              run(async () => {
                                await api("requests/" + r.id, "PATCH", {
                                  action: "Submit",
                                });
                                choose("All");
                                search("");
                                sort(false);
                                notify({ text: "Sent to the Reviewer queue." });
                                await refresh();
                              })
                            }
                          >
                            <Send size={15} />
                            Send for review
                          </button>
                        </div>
                      )}
                    </div>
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
              {id && toast}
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
                    const send =
                      (e.nativeEvent as SubmitEvent).submitter?.getAttribute(
                        "value",
                      ) === "send";
                    run(async () => {
                      await api(send ? "requests/submit" : "requests", "POST", {
                        title,
                        description,
                      });
                      close();
                      notify({
                        text: send
                          ? "Sent to the Reviewer queue."
                          : "Draft saved privately. Send it when it’s ready.",
                      });
                      sort(false);
                      choose("All");
                      search("");
                      await refresh();
                    });
                  }}
                >
                  {session.ai && (
                    <div className="ai">
                      <button
                        type="button"
                        className="aiToggle"
                        aria-expanded={assistant}
                        onClick={() => expand(!assistant)}
                      >
                        <Sparkles size={17} />
                        Draft from notes
                        <ChevronRight size={16} />
                      </button>
                      {assistant && (
                        <div className="aiBody">
                          <textarea
                            aria-label="Notes"
                            disabled={generating}
                            maxLength={4000}
                            placeholder="I need a laptop with 16 GB RAM for development by Friday."
                            value={notes}
                            onChange={(e) => {
                              N(e.target.value);
                              suggest(null);
                            }}
                          />
                          <small>
                            {session.ai === "on-device"
                              ? "Your browser processes these notes on this device."
                              : "Generate sends these notes to " +
                                session.ai +
                                ". Omit sensitive information."}
                          </small>
                          <button
                            type="button"
                            disabled={!notes.trim() || busy}
                            onClick={() =>
                              run(async () => {
                                generate(true);
                                try {
                                  const d =
                                    session.ai === "on-device"
                                      ? await generateLocally(notes)
                                      : await api("extract", "POST", { notes });
                                  suggest(d);
                                } finally {
                                  generate(false);
                                }
                              })
                            }
                          >
                            {generating ? (
                              <LoaderCircle size={16} className="spin" />
                            ) : (
                              <Sparkles size={16} />
                            )}
                            {generating ? "Generating…" : "Generate draft"}
                          </button>
                          {suggestion && (
                            <div className="suggestion" aria-live="polite">
                              <small>Suggested draft</small>
                              <b>{suggestion.title}</b>
                              <p>{suggestion.description}</p>
                              <button
                                type="button"
                                onClick={() => {
                                  T(suggestion.title);
                                  D(suggestion.description);
                                  expand(false);
                                  suggest(null);
                                  fail("");
                                  notify({
                                    text: "Fields filled. Review before saving.",
                                  });
                                }}
                              >
                                <Check size={16} />
                                {title || description
                                  ? "Replace current fields"
                                  : "Use suggestion"}
                              </button>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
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
                  <small className="saveHint">
                    Drafts are private. Send for review to let the Reviewer
                    approve or reject this request.
                  </small>
                  {alert}
                  <div className="delivery">
                    <button
                      className="light"
                      type="submit"
                      value="draft"
                      disabled={!title.trim() || !description.trim() || busy}
                    >
                      Save draft
                    </button>
                    <button
                      type="submit"
                      value="send"
                      disabled={!title.trim() || !description.trim() || busy}
                    >
                      <Send size={16} />
                      Send for review
                    </button>
                  </div>
                </form>
              ) : (
                current && (
                  <>
                    <em className={current.status}>{current.status}</em>
                    <h2>{current.title}</h2>
                    <p className="desc">{current.description}</p>
                    {current.status === "Draft" && (
                      <p className="privateNote">
                        Only you can see this draft. Submit it to the Reviewer
                        queue.
                      </p>
                    )}
                    <h4>Request history</h4>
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
                                notify({
                                  text: {
                                    Submit: "Sent to the Reviewer queue.",
                                    Approve: "Request approved.",
                                    Reject: "Request rejected.",
                                    Cancel: "Request cancelled.",
                                  }[action],
                                });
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
