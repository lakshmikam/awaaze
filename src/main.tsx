import React, { useState, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  Activity,
  AudioLines,
  Mic,
  MicOff,
  LayoutDashboard,
  Radio,
  MapPin,
  ShieldCheck,
  ChevronRight,
  Search,
  X,
  CircleHelp,
  ArrowUpRight,
  Users,
  Waves,
  HeartPulse,
  Route,
  Building2,
  Clock,
  Volume2,
  Check,
  LogOut,
  Settings,
  FileText,
  Plus,
  WifiOff,
  AlertTriangle,
  CheckCircle2,
  LoaderCircle,
  LocateFixed,
  LifeBuoy,
  Send,
  Menu,
} from "lucide-react";
import "./style.css";

type User = { id: string; name: string; role: "citizen" | "responder" };
type Session = { token: string; user: User };
type Incident = {
  id: string;
  original_transcript: string;
  incident_type: string;
  location: string;
  affected_count: number | null;
  medical: boolean | null;
  immediate_danger: boolean | null;
  status: string;
  verification_status: string;
  suggested_priority: string;
  priority_reasons: string[];
  possible_duplicates: string[];
  created_at: string;
  updated_at: string;
  simulated: boolean;
  location_source: string;
  gps?: { latitude: number; longitude: number; accuracy: number } | null;
  updates?: Update[];
};
type Update = {
  id: number;
  incident_id: string;
  description: string;
  created_at: string;
  user_name: string;
  new_status: string;
};
type Resource = {
  id: string;
  name: string;
  type: string;
  available: number;
  associated_incident: string | null;
  updated_at: string;
};
type Extraction = Incident & {
  missing: string[];
  warnings: string[];
  extraction_mode: string;
};
type Proposal = { confirmation_token: string; message: string };
type SpeechResult = {
  results: {
    [n: number]: { [n: number]: { transcript: string } };
    length: number;
  };
  resultIndex: number;
};
type Recognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: SpeechResult) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
};
declare global {
  interface Window {
    SpeechRecognition?: new () => Recognition;
    webkitSpeechRecognition?: new () => Recognition;
  }
}
const languages = [
  ["en-IN", "English"],
  ["hi-IN", "हिन्दी"],
  ["mr-IN", "मराठी"],
  ["hinglish", "Hinglish"],
];
const label = (s: string) => s.replaceAll("_", " ");
const date = (s: string) =>
  new Date(s).toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
const icon = (kind: string) =>
  kind === "Flooding"
    ? Waves
    : kind === "Medical"
      ? HeartPulse
      : kind === "Blocked route"
        ? Route
        : LifeBuoy;
function speak(text: string, lang = "en-IN") {
  if ("speechSynthesis" in window) {
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = lang === "hinglish" ? "hi-IN" : lang;
    speechSynthesis.speak(u);
  }
}
function Badge({
  children,
  tone = "neutral",
}: {
  children: React.ReactNode;
  tone?: string;
}) {
  return <span className={"badge " + tone}>{children}</span>;
}
function useVoice(lang: string, onText: (text: string) => void) {
  const [listening, setListening] = useState(false),
    [error, setError] = useState(""),
    [failures, setFailures] = useState(0);
  const active = useRef<Recognition | null>(null),
    cb = useRef(onText);
  cb.current = onText;
  const supported = !!(
    window.SpeechRecognition || window.webkitSpeechRecognition
  );
  useEffect(() => () => active.current?.abort(), []);
  function start() {
    if (listening) {
      active.current?.stop();
      return;
    }
    const C = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!C) {
      setError(
        "Speech recognition is not available in this browser. You can type below.",
      );
      return;
    }
    const r = new C();
    active.current = r;
    r.lang = lang === "hinglish" ? "hi-IN" : lang;
    r.continuous = false;
    r.interimResults = false;
    r.onresult = (e) => {
      let text = "";
      for (let n = e.resultIndex; n < e.results.length; n++)
        text += e.results[n][0].transcript + " ";
      cb.current(text.trim());
      setError("");
    };
    r.onerror = (e) => {
      setFailures((n) => n + 1);
      setError(
        e.error === "not-allowed"
          ? "Microphone permission was denied. Allow it in browser settings, or type your report."
          : "I couldn't hear clearly. Please try again somewhere quieter, or type below.",
      );
      setListening(false);
    };
    r.onend = () => setListening(false);
    try {
      r.start();
      setListening(true);
      setError("");
    } catch {
      setError("Could not start the microphone. Please retry or type below.");
    }
  }
  return { listening, start, error, failures, supported };
}

function App() {
  const [session, setSession] = useState<Session | null>(() => {
    try {
      return JSON.parse(sessionStorage.getItem("awaaze-session") || "null");
    } catch {
      return null;
    }
  });
  const [page, setPage] = useState("dashboard"),
    [incidents, setIncidents] = useState<Incident[]>([]),
    [resources, setResources] = useState<Resource[]>([]),
    [updates, setUpdates] = useState<Update[]>([]),
    [selected, setSelected] = useState<Incident | null>(null);
  const [lang, setLang] = useState(
      () => localStorage.getItem("awaaze-language") || "en-IN",
    ),
    [online, setOnline] = useState(navigator.onLine),
    [notice, setNotice] = useState(""),
    [error, setError] = useState(""),
    [loading, setLoading] = useState(false),
    [menu, setMenu] = useState(false);
  const [query, setQuery] = useState(""),
    [filter, setFilter] = useState("all"),
    [command, setCommand] = useState(""),
    [answer, setAnswer] = useState(
      "Your voice, connected to the right information.",
    ),
    [resultIds, setResultIds] = useState<string[] | null>(null),
    [proposal, setProposal] = useState<Proposal | null>(null),
    [working, setWorking] = useState(false);
  const [resourceEdit, setResourceEdit] = useState<Resource | null>(null),
    [resourceCount, setResourceCount] = useState(""),
    [resourceIncident, setResourceIncident] = useState("");
  const responder = session?.user.role === "responder";
  async function api<T>(path: string, body?: unknown): Promise<T> {
    const res = await fetch("/api" + path, {
      method: body === undefined ? "GET" : "POST",
      headers: {
        "Content-Type": "application/json",
        ...(session ? { Authorization: "Bearer " + session.token } : {}),
      },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
    const data = await res.json();
    if (!res.ok) {
      if (res.status === 401) {
        setSession(null);
        sessionStorage.removeItem("awaaze-session");
      }
      throw new Error(
        typeof data.detail === "string"
          ? data.detail
          : "Please check the entered values and try again.",
      );
    }
    return data;
  }
  async function refresh() {
    if (!session) return;
    setLoading(true);
    try {
      const all = await api<Incident[]>("/incidents");
      setIncidents(all);
      if (responder) {
        const [rs, us] = await Promise.all([
          api<Resource[]>("/resources"),
          api<Update[]>("/audit"),
        ]);
        setResources(rs);
        setUpdates(us);
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    void refresh();
  }, [session]);
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [page]);
  useEffect(() => {
    const on = () => setOnline(true),
      off = () => setOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
    };
  }, []);
  useEffect(() => {
    localStorage.setItem("awaaze-language", lang);
  }, [lang]);
  useEffect(() => {
    if (notice) {
      const t = setTimeout(() => setNotice(""), 7000);
      return () => clearTimeout(t);
    }
  }, [notice]);
  async function login(role: "citizen" | "responder") {
    setWorking(true);
    setError("");
    try {
      const s = await api<Session>("/demo-session", { role });
      setSession(s);
      sessionStorage.setItem("awaaze-session", JSON.stringify(s));
      setPage(role === "citizen" ? "home" : "dashboard");
      setResultIds(null);
      setSelected(null);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setWorking(false);
    }
  }
  function go(p: string) {
    setPage(p);
    setMenu(false);
    setError("");
    if (p !== "incidents") setResultIds(null);
  }
  async function openIncident(id: string) {
    try {
      setSelected(await api<Incident>("/incidents/" + id));
      go("detail");
    } catch (e) {
      setError((e as Error).message);
    }
  }
  async function propose(id: string, target: string) {
    try {
      setProposal(
        await api<Proposal>("/incidents/" + id + "/propose", { target }),
      );
    } catch (e) {
      setError((e as Error).message);
    }
  }
  async function confirm() {
    if (!proposal || working) return;
    setWorking(true);
    try {
      await api("/confirm", { token: proposal.confirmation_token });
      setProposal(null);
      setNotice("Update confirmed and recorded in the audit trail.");
      await refresh();
      if (selected)
        setSelected(await api<Incident>("/incidents/" + selected.id));
    } catch (e) {
      setError((e as Error).message);
      setProposal(null);
    } finally {
      setWorking(false);
    }
  }
  async function runCommand(text = command) {
    if (!text.trim() || working) return;
    if (proposal && /^(confirm|yes|हाँ|हो)$/i.test(text.trim())) {
      await confirm();
      return;
    }
    setWorking(true);
    setError("");
    setCommand(text);
    try {
      const r = await api<{
        kind: string;
        message: string;
        ids?: string[];
        incident_id?: string;
        confirmation_token?: string;
      }>("/command", { command: text, selected_id: selected?.id });
      setAnswer(r.message);
      speak(r.message, lang);
      if (r.kind === "proposal" && r.confirmation_token)
        setProposal({
          message: r.message,
          confirmation_token: r.confirmation_token,
        });
      if (r.kind === "results") {
        setResultIds(r.ids || []);
        setQuery("");
        setFilter("all");
        setPage("incidents");
      }
      if (r.kind === "open" && r.incident_id) await openIncident(r.incident_id);
      if (r.kind === "resources" || r.kind === "resource_form") go("resources");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setWorking(false);
    }
  }
  const voice = useVoice(lang, (text) => {
    setCommand(text);
    void runCommand(text);
  });
  const active = incidents.filter((i) => i.status !== "resolved"),
    urgent = active.filter((i) => i.suggested_priority === "urgent"),
    pending = incidents.filter((i) => i.verification_status === "unverified");
  const shown = incidents.filter(
    (i) =>
      (resultIds === null || resultIds.includes(i.id)) &&
      `${i.id} ${i.location} ${i.incident_type}`
        .toLowerCase()
        .includes(query.toLowerCase()) &&
      (filter === "all" ||
        (filter === "urgent" &&
          i.suggested_priority === "urgent" &&
          i.status !== "resolved") ||
        (filter === "unverified" && i.verification_status === "unverified") ||
        filter === i.status),
  );
  const nav = responder
    ? ([
        ["dashboard", "Overview", LayoutDashboard],
        ["incidents", "Incidents", Radio],
        ["resources", "Resources", Users],
        ["assistant", "Voice assistant", AudioLines],
      ] as const)
    : ([
        ["home", "Home", LayoutDashboard],
        ["report", "Report emergency", Mic],
        ["reports", "My reports", FileText],
      ] as const);
  function cards(items: Incident[]) {
    return (
      <div className="incident-list">
        {items.length === 0 ? (
          <div className="empty">
            <Search />
            <h3>No reports found</h3>
            <p>Try another location or filter.</p>
          </div>
        ) : (
          items.map((i) => {
            const Icon = icon(i.incident_type);
            return (
              <button
                className="incident-row"
                key={i.id}
                onClick={() => void openIncident(i.id)}
              >
                <div
                  className={
                    "incident-symbol " +
                    (i.suggested_priority === "urgent" ? "warm" : "")
                  }
                >
                  <Icon size={22} />
                </div>
                <div className="incident-main">
                  <div className="row-top">
                    <span className="mono">{i.id}</span>
                    <Badge
                      tone={
                        i.verification_status === "verified"
                          ? "teal"
                          : "neutral"
                      }
                    >
                      {i.verification_status}
                    </Badge>
                    {i.simulated && (
                      <span className="sample">Fictional demo</span>
                    )}
                  </div>
                  <h3>
                    {i.incident_type} in {i.location.split(",")[0]}
                  </h3>
                  <p>
                    <MapPin size={13} />
                    {i.location}
                  </p>
                </div>
                <div className="incident-meta">
                  <Badge
                    tone={
                      i.status === "resolved"
                        ? "teal"
                        : i.suggested_priority === "urgent"
                          ? "red"
                          : "blue"
                    }
                  >
                    {i.status === "resolved"
                      ? "Resolved"
                      : i.suggested_priority === "urgent"
                        ? "Urgent review"
                        : "Standard review"}
                  </Badge>
                  <p>
                    {i.affected_count ?? "Unknown"} people · {label(i.status)}
                  </p>
                  <span>{date(i.created_at)}</span>
                </div>
                <ChevronRight size={18} />
              </button>
            );
          })
        )}
      </div>
    );
  }
  if (!session)
    return (
      <div className="entry">
        <div className="entry-top">
          <Brand />
          <Badge tone="teal">Hackathon prototype</Badge>
        </div>
        <main className="entry-main">
          <div>
            <span className="eyebrow">A VOICE CAN MAKE ALL THE DIFFERENCE</span>
            <h1>
              When every second matters,
              <br />
              <em>every voice</em> should be heard.
            </h1>
            <p>
              Speak naturally. Turn an emergency report into information that
              people on the ground can act on.
            </p>
            <div className="entry-proof">
              <span>
                <AudioLines /> Voice first
              </span>
              <span>
                <ShieldCheck /> Human reviewed
              </span>
              <span>
                <Users /> Built for Bharat
              </span>
            </div>
          </div>
          <div className="role-card">
            <span className="eyebrow">START THE DEMO</span>
            <h2>How can we help?</h2>
            <p>Choose a role to explore Awaaze.</p>
            <button onClick={() => void login("citizen")} disabled={working}>
              <span className="role-icon">
                <Mic />
              </span>
              <span>
                <strong>I'm reporting an emergency</strong>
                <small>Speak, review, and track your report</small>
              </span>
              <ChevronRight />
            </button>
            <button onClick={() => void login("responder")} disabled={working}>
              <span className="role-icon teal-icon">
                <Radio />
              </span>
              <span>
                <strong>I'm a responder</strong>
                <small>Review incidents and coordinate updates</small>
              </span>
              <ChevronRight />
            </button>
            <div className="demo-note">
              <CircleHelp size={17} />
              <span>
                Demo role selection. Fictional incidents and simulated
                resources. No real emergency dispatch.
              </span>
            </div>
            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}
          </div>
        </main>
        <footer>
          Awaaze complements official emergency services. This prototype does
          not dispatch assistance.
        </footer>
      </div>
    );
  return (
    <div className="app-shell">
      <aside className={menu ? "sidebar open" : "sidebar"}>
        <Brand />
        <div className="workspace-label">
          {responder ? "RESPONSE WORKSPACE" : "CITIZEN WORKSPACE"}
        </div>
        <nav>
          {nav.map(([id, title, Icon]) => (
            <button
              key={id}
              className={page === id ? "active" : ""}
              onClick={() => go(id)}
            >
              <Icon size={19} />
              {title}
              {id === "incidents" && (
                <span className="nav-count">{incidents.length}</span>
              )}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="field-note">
            <ShieldCheck size={23} />
            <strong>Every report. Human reviewed.</strong>
            <p>
              AI assists with organizing information. People make the decisions.
            </p>
          </div>
          <button className="settings" onClick={() => go("settings")}>
            <Settings size={18} /> Language & settings
          </button>
          <div className="user">
            <span className="avatar">{responder ? "MP" : "AS"}</span>
            <div>
              <strong>{session.user.name}</strong>
              <small>Demo {session.user.role}</small>
            </div>
            <button
              title="Switch role"
              aria-label="Switch role"
              onClick={() => {
                setSession(null);
                setProposal(null);
                sessionStorage.removeItem("awaaze-session");
                speechSynthesis?.cancel();
              }}
            >
              <LogOut size={17} />
            </button>
          </div>
        </div>
      </aside>
      <div className="main-shell">
        <header className="topbar">
          <button
            className="mobile-menu icon-button"
            onClick={() => setMenu(!menu)}
            aria-label="Toggle navigation"
          >
            <Menu />
          </button>
          <div className="breadcrumb">
            Workspace <ChevronRight size={14} />{" "}
            <strong>
              {page === "detail"
                ? "Incident details"
                : page === "dashboard"
                  ? "Overview"
                  : label(page)}
            </strong>
          </div>
          <div className="topbar-right">
            <span className={"connection " + (!online ? "offline" : "")}>
              <i />
              {online ? "Connected" : "Offline"}
            </span>
            <span className="demo-pill">DEMO ENVIRONMENT</span>
            <button
              className="icon-button"
              title="About this demo"
              onClick={() => go("settings")}
            >
              <CircleHelp size={19} />
            </button>
          </div>
        </header>
        <main className="content">
          {!online && (
            <div className="alert">
              <WifiOff size={18} /> You're offline. Your report draft stays on
              this device. Reconnect before submitting.
            </div>
          )}
          {error && (
            <div className="alert error" role="alert">
              {error}
              <button onClick={() => setError("")} aria-label="Dismiss error">
                <X size={16} />
              </button>
            </div>
          )}
          {notice && (
            <div className="alert success" role="status">
              <CheckCircle2 size={18} />
              {notice}
            </div>
          )}
          {page === "dashboard" && (
            <>
              <div className="page-heading">
                <div>
                  <div className="eyebrow">MUMBAI RESPONSE NETWORK</div>
                  <h1>A clearer picture. A faster response.</h1>
                  <p>Review what’s happening. Help where it matters.</p>
                </div>
                <button
                  className="secondary"
                  onClick={() => void refresh()}
                  disabled={loading}
                >
                  <Activity size={16} />
                  {loading ? "Refreshing…" : "Refresh reports"}
                </button>
              </div>
              <div className="demo-banner">
                <span>
                  <span className="live-dot" /> SIMULATION ACTIVE
                </span>
                <p>
                  Fictional incidents. Simulated resources. No rescue dispatch.
                </p>
                <ShieldCheck size={18} />
              </div>
              <div className="stats">
                {[
                  [
                    incidents.length,
                    "Total reports",
                    "All reported incidents",
                    Radio,
                    "blue",
                  ],
                  [
                    pending.length,
                    "Pending verification",
                    "Awaiting human review",
                    ShieldCheck,
                    "amber",
                  ],
                  [
                    urgent.length,
                    "Urgent review",
                    "AI recommendation only",
                    AlertTriangle,
                    "red",
                  ],
                  [
                    incidents.filter((i) => i.status === "in_progress").length,
                    "In progress",
                    `${incidents.filter((i) => i.status === "resolved").length} resolved`,
                    Activity,
                    "teal",
                  ],
                ].map(([n, title, sub, Icon, tone]) => {
                  const I = Icon as typeof Radio;
                  return (
                    <div className="stat" key={String(title)}>
                      <div>
                        <span>{String(title)}</span>
                        <I size={19} className={String(tone)} />
                      </div>
                      <strong>{String(n).padStart(2, "0")}</strong>
                      <small>{String(sub)}</small>
                    </div>
                  );
                })}
              </div>
              <div className="dashboard-grid">
                <section className="panel">
                  <div className="section-head">
                    <div>
                      <h2>
                        Needs your attention{" "}
                        <span className="count">{urgent.length}</span>
                      </h2>
                      <p>
                        Prioritized for review, never automatically verified.
                      </p>
                    </div>
                    <button
                      className="text-button"
                      onClick={() => {
                        setFilter("all");
                        go("incidents");
                      }}
                    >
                      View all <ChevronRight size={15} />
                    </button>
                  </div>
                  {cards(urgent.slice(0, 3))}
                  <div className="panel-foot">
                    <ShieldCheck size={15} /> Reported information requires
                    responder verification.
                  </div>
                </section>
                <section className="voice-panel">
                  <div className="voice-label">
                    <AudioLines size={18} /> YOUR HANDS-FREE ASSISTANT
                  </div>
                  <h2>
                    Say what you need.
                    <br />
                    Stay focused on the field.
                  </h2>
                  <p>
                    Find reports, hear summaries, and prepare status updates
                    with your voice.
                  </p>
                  <button
                    className={
                      "mic-circle " + (voice.listening ? "listening" : "")
                    }
                    onClick={voice.start}
                    aria-label="Start responder voice assistant"
                  >
                    {voice.listening ? <MicOff size={29} /> : <Mic size={29} />}
                  </button>
                  <strong>
                    {voice.listening ? "Listening…" : "Tap to speak"}
                  </strong>
                  <button
                    className="voice-example"
                    onClick={() =>
                      void runCommand("Show urgent incidents near Kurla")
                    }
                  >
                    “Show urgent incidents near Kurla”
                  </button>
                  {voice.error && <p className="voice-error">{voice.error}</p>}
                  <button
                    className="text-button light"
                    onClick={() => go("assistant")}
                  >
                    Or type a command <ChevronRight size={14} />
                  </button>
                </section>
                <section className="panel">
                  <div className="section-head">
                    <div>
                      <h2>Recent activity</h2>
                      <p>A traceable record of every update.</p>
                    </div>
                    <Clock size={18} />
                  </div>
                  <div className="activity-list">
                    {updates.slice(0, 4).map((u) => (
                      <div key={u.id}>
                        <span className="activity-icon">
                          <Check size={15} />
                        </span>
                        <div>
                          <strong>
                            {u.incident_id || "Resource update"}{" "}
                            <small>· {label(u.new_status)}</small>
                          </strong>
                          <p>{u.description}</p>
                          <span>
                            {u.user_name} · {date(u.created_at)}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
                <section className="panel">
                  <div className="section-head">
                    <div>
                      <h2>Resources at a glance</h2>
                      <p>Simulated inventory · no live dispatch</p>
                    </div>
                    <button
                      className="text-button"
                      onClick={() => go("resources")}
                    >
                      View <ChevronRight size={15} />
                    </button>
                  </div>
                  <div className="resource-mini">
                    {resources.map((r) => (
                      <div key={r.id}>
                        <span>
                          <Users size={18} />
                          {r.name}
                        </span>
                        <strong>
                          {r.available}
                          <small> available</small>
                        </strong>
                      </div>
                    ))}
                  </div>
                </section>
              </div>
            </>
          )}
          {(page === "incidents" || page === "reports") && (
            <>
              <div className="page-heading">
                <div>
                  <span className="eyebrow">
                    {responder ? "INCIDENT MANAGEMENT" : "YOUR REPORTS"}
                  </span>
                  <h1>
                    {responder
                      ? "Every report, in one place."
                      : "Stay informed about your reports."}
                  </h1>
                  <p>
                    {responder
                      ? "Review reported facts, verification, and incident history."
                      : "Submission records a report for review. It does not confirm dispatch."}
                  </p>
                </div>
                {!responder && (
                  <button className="primary" onClick={() => go("report")}>
                    <Plus size={18} /> Report emergency
                  </button>
                )}
              </div>
              <section className="panel">
                <div className="filter-bar">
                  <label className="search">
                    <Search size={18} />
                    <input
                      aria-label="Search reports"
                      placeholder="Search location, incident or ID"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                    />
                  </label>
                  <select
                    aria-label="Filter incidents"
                    value={filter}
                    onChange={(e) => setFilter(e.target.value)}
                  >
                    <option value="all">All reports</option>
                    <option value="urgent">Urgent review</option>
                    <option value="unverified">Unverified</option>
                    <option value="in_progress">In progress</option>
                    <option value="resolved">Resolved</option>
                  </select>
                  {resultIds && (
                    <button
                      className="text-button"
                      onClick={() => setResultIds(null)}
                    >
                      Clear voice filter
                    </button>
                  )}
                </div>
                {cards(shown)}
              </section>
            </>
          )}
          {page === "home" && (
            <>
              <div className="page-heading">
                <div>
                  <span className="eyebrow">WE'RE HERE TO LISTEN</span>
                  <h1>Your voice is where help begins.</h1>
                  <p>
                    Tell us what happened. We’ll help you put the details
                    together.
                  </p>
                </div>
                <Language lang={lang} change={setLang} />
              </div>
              <div className="citizen-hero">
                <div>
                  <Badge tone="teal">VOICE-FIRST EMERGENCY REPORTING</Badge>
                  <h2>
                    Speak in your language.
                    <br />
                    Make every detail count.
                  </h2>
                  <p>
                    Report in English, Hindi, Marathi, or a mix. Review the
                    details before your report reaches responders.
                  </p>
                  <button
                    className="primary"
                    onClick={() => {
                      go("report");
                      speak(
                        "Tell me what happened. You can speak in your preferred language.",
                        lang,
                      );
                    }}
                  >
                    <Mic size={20} /> Report an emergency
                  </button>
                </div>
                <div className="hero-voice">
                  <AudioLines size={106} strokeWidth={1} />
                  <span>We’re listening.</span>
                </div>
              </div>
              <div className="safety-note">
                <ShieldCheck />
                <p>
                  <strong>A report is the first step.</strong> Awaaze records
                  information for human review. This prototype does not contact
                  emergency services or dispatch rescue teams.
                </p>
              </div>
              <section className="panel">
                <div className="section-head">
                  <div>
                    <h2>Your recent reports</h2>
                    <p>Track verified status and available updates.</p>
                  </div>
                  <button className="text-button" onClick={() => go("reports")}>
                    View all <ChevronRight size={15} />
                  </button>
                </div>
                {cards(incidents.slice(0, 3))}
              </section>
            </>
          )}
          {page === "report" && (
            <ReportForm
              api={api}
              lang={lang}
              changeLang={setLang}
              done={async (id) => {
                setNotice(
                  "Your report has been recorded for review. This does not confirm that rescue assistance has been dispatched.",
                );
                await refresh();
                await openIncident(id);
              }}
            />
          )}
          {page === "detail" && selected && (
            <>
              <button
                className="text-button back"
                onClick={() => go(responder ? "incidents" : "reports")}
              >
                Back to reports
              </button>
              <div className="page-heading">
                <div>
                  <span className="eyebrow">INCIDENT {selected.id}</span>
                  <h1>{selected.incident_type} report</h1>
                  <p>
                    <MapPin size={16} />
                    {selected.location}
                  </p>
                </div>
                <button
                  className="secondary"
                  onClick={() =>
                    speak(
                      `${selected.affected_count ?? "An unknown number of"} people reportedly affected by ${selected.incident_type} at ${selected.location}. Medical assistance ${selected.medical === true ? "reported" : selected.medical === false ? "not reported" : "unknown"}. ${selected.verification_status}. ${label(selected.status)}.`,
                      lang,
                    )
                  }
                >
                  <Volume2 size={18} /> Read summary
                </button>
              </div>
              <div className="detail-grid">
                <section className="panel detail-facts">
                  <div className="section-head">
                    <h2>Reported information</h2>
                    <Badge
                      tone={
                        selected.verification_status === "verified"
                          ? "teal"
                          : "amber"
                      }
                    >
                      {selected.verification_status}
                    </Badge>
                  </div>
                  <div className="fact-grid">
                    {[
                      ["People affected", selected.affected_count ?? "Unknown"],
                      [
                        "Medical assistance",
                        selected.medical === true
                          ? "Reported"
                          : selected.medical === false
                            ? "Not reported"
                            : "Unknown",
                      ],
                      [
                        "Immediate danger",
                        selected.immediate_danger === true
                          ? "Reported"
                          : selected.immediate_danger === false
                            ? "Not reported"
                            : "Unknown",
                      ],
                      ["Incident status", label(selected.status)],
                      ["Location source", "User reported"],
                      [
                        "GPS coordinates",
                        selected.gps
                          ? `${selected.gps.latitude.toFixed(5)}, ${selected.gps.longitude.toFixed(5)} (±${Math.round(selected.gps.accuracy)}m)`
                          : "Not provided",
                      ],
                      ["Recorded", date(selected.created_at)],
                      [
                        "Dataset",
                        selected.simulated
                          ? "Fictional demo incident"
                          : "User-submitted prototype report",
                      ],
                    ].map(([k, v]) => (
                      <div key={k}>
                        <small>{k}</small>
                        <strong>{v}</strong>
                      </div>
                    ))}
                  </div>
                  <div className="transcript">
                    <span className="eyebrow">ORIGINAL TRANSCRIPT</span>
                    <p>“{selected.original_transcript}”</p>
                  </div>
                  <div className="triage-note">
                    <AlertTriangle size={18} />
                    <div>
                      <strong>
                        {selected.suggested_priority === "urgent"
                          ? "Urgent review suggested"
                          : "Standard review suggested"}
                      </strong>
                      <p>
                        AI recommendation, not a verified emergency
                        classification. {selected.priority_reasons.join(". ")}.
                      </p>
                    </div>
                  </div>
                  {selected.possible_duplicates.length > 0 && (
                    <div className="alert">
                      Possible duplicate:{" "}
                      {selected.possible_duplicates.join(", ")}. Human review
                      required; reports have not been merged.
                    </div>
                  )}
                </section>
                <div>
                  <section className="panel">
                    <div className="section-head">
                      <h2>
                        {responder ? "Responder actions" : "What happens next"}
                      </h2>
                    </div>
                    <div className="action-stack">
                      {responder ? (
                        <>
                          <p>
                            All changes require your confirmation and are
                            recorded with your name.
                          </p>
                          <button
                            className="primary"
                            onClick={() =>
                              void propose(selected.id, "in_progress")
                            }
                          >
                            Mark in progress
                          </button>
                          <button
                            className="secondary"
                            onClick={() =>
                              void propose(selected.id, "verified")
                            }
                          >
                            <ShieldCheck size={17} /> Verify reported
                            information
                          </button>
                          <button
                            className="secondary"
                            onClick={() =>
                              void propose(selected.id, "resolved")
                            }
                          >
                            <CheckCircle2 size={17} /> Mark resolved
                          </button>
                        </>
                      ) : (
                        <p>
                          Your report is available for review. Only recorded
                          updates appear here. There is no confirmed rescue
                          assignment or arrival time.
                        </p>
                      )}
                    </div>
                  </section>
                  <section className="panel history">
                    <div className="section-head">
                      <h2>Incident history</h2>
                      <Clock size={17} />
                    </div>
                    <div className="activity-list">
                      {selected.updates?.map((u) => (
                        <div key={u.id}>
                          <span className="activity-icon">
                            <Check size={15} />
                          </span>
                          <div>
                            <strong>{label(u.new_status)}</strong>
                            <p>{u.description}</p>
                            <span>
                              {u.user_name} · {date(u.created_at)}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>
                </div>
              </div>
            </>
          )}
          {page === "resources" && (
            <>
              <div className="page-heading">
                <div>
                  <span className="eyebrow">RESOURCE OVERVIEW</span>
                  <h1>Know what’s available.</h1>
                  <p>
                    Simulated inventory for demonstration. Updating availability
                    does not dispatch or reserve a resource.
                  </p>
                </div>
                <Badge tone="amber">SIMULATED DATA</Badge>
              </div>
              <div className="resource-grid">
                {resources.map((r) => (
                  <section className="panel resource-card" key={r.id}>
                    <span className="resource-symbol">
                      <Users size={25} />
                    </span>
                    <h2>{r.name}</h2>
                    <div className="resource-number">
                      {r.available}
                      <span>available · simulated</span>
                    </div>
                    <p>
                      {r.associated_incident
                        ? "Associated with " + r.associated_incident
                        : "No incident association"}
                    </p>
                    <small>Updated {date(r.updated_at)}</small>
                    <button
                      className="secondary"
                      onClick={() => {
                        setResourceEdit(r);
                        setResourceCount(String(r.available));
                        setResourceIncident(r.associated_incident || "");
                      }}
                    >
                      Update availability
                    </button>
                  </section>
                ))}
              </div>
            </>
          )}
          {page === "assistant" && (
            <>
              <div className="page-heading">
                <div>
                  <span className="eyebrow">RESPONDER VOICE ASSISTANT</span>
                  <h1>Keep your hands on what matters.</h1>
                  <p>
                    Ask for reports or prepare an update. Changes always need
                    confirmation.
                  </p>
                </div>
                <Language lang={lang} change={setLang} />
              </div>
              <section className="assistant-full">
                <AudioLines size={32} />
                <h2>
                  {voice.listening
                    ? "Listening to you…"
                    : "What do you need to know?"}
                </h2>
                <button
                  className={
                    "mic-circle " + (voice.listening ? "listening" : "")
                  }
                  onClick={voice.start}
                  aria-label="Start voice command"
                >
                  <Mic size={32} />
                </button>
                <p>{answer}</p>
                {voice.error && <div className="alert">{voice.error}</div>}
                {voice.failures >= 2 && (
                  <p>Speech failed twice. Please use the command box below.</p>
                )}
                <form
                  className="command-input"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void runCommand();
                  }}
                >
                  <input
                    aria-label="Responder command"
                    value={command}
                    onChange={(e) => setCommand(e.target.value)}
                    placeholder="Type a command, e.g. show urgent incidents near Kurla"
                  />
                  <button className="primary" disabled={working}>
                    <Send size={18} /> Send
                  </button>
                </form>
                <div className="command-examples">
                  {[
                    "Show urgent incidents near Kurla",
                    "Show incidents requiring medical assistance",
                    "Show unverified incidents",
                    "Show available rescue volunteers",
                    "Open AS-001",
                    "Read the latest update",
                  ].map((c) => (
                    <button key={c} onClick={() => void runCommand(c)}>
                      {c}
                    </button>
                  ))}
                </div>
                <small>
                  Voice command parsing currently supports English. Multilingual
                  input is supported in citizen reports.
                </small>
              </section>
            </>
          )}
          {page === "settings" && (
            <>
              <div className="page-heading">
                <div>
                  <span className="eyebrow">PREFERENCES & TRANSPARENCY</span>
                  <h1>Built around your voice.</h1>
                  <p>Choose your language and understand this prototype.</p>
                </div>
              </div>
              <section className="panel settings-panel">
                <h2>Language for speech input and playback</h2>
                <Language lang={lang} change={setLang} />
                <p>
                  Browser speech recognition depends on browser support,
                  installed languages, and connectivity. Mixed speech
                  recognition quality varies. All flows offer text input.
                  Interface copy is currently English.
                </p>
                <h2>AI and verification</h2>
                <p>
                  Rule-based local extraction is enabled by default. It
                  recognizes a limited disaster vocabulary in English, Hindi,
                  Marathi, and transliterated Hindi. Numbers, place names, and
                  medical information must be reviewed. AI never verifies facts
                  or dispatches assistance.
                </p>
                <h2>Demo access and privacy</h2>
                <p>
                  Roles are openly selectable for the hackathon. This is not
                  production authentication. Demo citizens share one account and
                  can see its reports. Use fictional data only. Unfinished
                  drafts stay in this browser until submitted or discarded.
                </p>
                <h2>Before real-world use</h2>
                <p>
                  Production identity, vetted responder access, privacy and
                  retention policies, field validation, monitoring, security
                  review, and official operating partnerships are required.
                </p>
              </section>
            </>
          )}
        </main>
        <footer className="app-footer">
          <span>
            <AudioLines size={15} /> Awaaze · Every voice matters.
          </span>
          <span>Prototype only. Complements official emergency services.</span>
        </footer>
      </div>
      {responder && page !== "dashboard" && page !== "assistant" && (
        <button className="floating-voice" onClick={() => go("assistant")}>
          <AudioLines size={20} /> Voice assistant
        </button>
      )}
      {proposal && (
        <div className="modal-backdrop">
          <section
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="confirm-title"
          >
            <span className="modal-icon">
              <ShieldCheck size={28} />
            </span>
            <h2 id="confirm-title">Review this change</h2>
            <p>{proposal.message}</p>
            <p className="muted">
              This action will be attributed to {session.user.name} and recorded
              in the audit trail. No external dispatch occurs.
            </p>
            <div className="modal-buttons">
              <button
                className="secondary"
                onClick={() => setProposal(null)}
                disabled={working}
              >
                Cancel
              </button>
              <button
                className="primary"
                onClick={() => void confirm()}
                disabled={working}
              >
                {working ? "Saving…" : "Confirm change"}
              </button>
            </div>
            <button className="text-button" onClick={voice.start}>
              <Mic size={16} /> Say “confirm”
            </button>
          </section>
        </div>
      )}
      {resourceEdit && (
        <div className="modal-backdrop">
          <form
            className="modal"
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                setProposal(
                  await api<Proposal>(`/resources/${resourceEdit.id}/propose`, {
                    available: Number(resourceCount),
                    associated_incident: resourceIncident || null,
                  }),
                );
                setResourceEdit(null);
              } catch (e) {
                setError((e as Error).message);
              }
            }}
          >
            <h2>{resourceEdit.name}</h2>
            <p>Simulated availability update</p>
            <label>
              Available quantity
              <input
                type="number"
                min="0"
                max="100000"
                required
                value={resourceCount}
                onChange={(e) => setResourceCount(e.target.value)}
              />
            </label>
            <label>
              Associated incident
              <select
                value={resourceIncident}
                onChange={(e) => setResourceIncident(e.target.value)}
              >
                <option value="">No association</option>
                {incidents.map((i) => (
                  <option key={i.id}>{i.id}</option>
                ))}
              </select>
            </label>
            <div className="modal-buttons">
              <button
                type="button"
                className="secondary"
                onClick={() => setResourceEdit(null)}
              >
                Cancel
              </button>
              <button className="primary">Review update</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

function Brand() {
  return (
    <div className="brand">
      <span>
        <AudioLines size={25} strokeWidth={2.5} />
      </span>
      <strong>
        awaaze<span className="brand-dot">.</span>
      </strong>
    </div>
  );
}
function Language({
  lang,
  change,
}: {
  lang: string;
  change: (s: string) => void;
}) {
  return (
    <select
      aria-label="Preferred language"
      value={lang}
      onChange={(e) => change(e.target.value)}
    >
      {languages.map(([v, l]) => (
        <option key={v} value={v}>
          {l}
        </option>
      ))}
    </select>
  );
}
type Api = <T>(path: string, body?: unknown) => Promise<T>;
function ReportForm({
  api,
  lang,
  changeLang,
  done,
}: {
  api: Api;
  lang: string;
  changeLang: (l: string) => void;
  done: (id: string) => Promise<void>;
}) {
  const [draft, setDraft] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("awaaze-draft") || "{}");
    } catch {
      return {};
    }
  });
  const [transcript, setTranscript] = useState<string>(draft.transcript || ""),
    [location, setLocation] = useState<string>(draft.location || ""),
    [count, setCount] = useState<string>(draft.count || ""),
    [unknown, setUnknown] = useState(false),
    [medical, setMedical] = useState("unknown"),
    [danger, setDanger] = useState("unknown"),
    [stage, setStage] = useState<"capture" | "review">("capture"),
    [extracted, setExtracted] = useState<Extraction | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [gps, setGps] = useState<{
      latitude: number;
      longitude: number;
      accuracy: number;
    } | null>(null),
    [gpsNote, setGpsNote] = useState(""),
    [confirmed, setConfirmed] = useState(false),
    [requestId, setRequestId] = useState(() => crypto.randomUUID());
  const [voiceTarget, setVoiceTarget] = useState<
    "transcript" | "location" | "confirm"
  >("transcript");
  useEffect(() => {
    speak("Tell me what happened. You can speak in your preferred language.", lang);
  }, []);
  const voice = useVoice(lang, (text) => {
    if (voiceTarget === "location") {
      setLocation(text);
      setConfirmed(false);
      speak(
        "I heard " + text + ". Please review the location and confirm it.",
        lang,
      );
    } else if (voiceTarget === "confirm") {
      if (/^(yes|confirm|submit|हाँ|हां|हो|होय)[.!।]?$/i.test(text.trim())) {
        setConfirmed(true);
        void submit(true);
      } else setError("Please say yes to submit, or edit the report below.");
    } else {
      setTranscript((p) => (p ? p + " " : "") + text);
      setConfirmed(false);
    }
  });
  useEffect(() => {
    localStorage.setItem(
      "awaaze-draft",
      JSON.stringify({ transcript, location, count }),
    );
    setDraft({ transcript, location, count });
  }, [transcript, location, count]);
  function start(target: typeof voiceTarget) {
    setVoiceTarget(target);
    setTimeout(() => voice.start(), 0);
  }
  const b = (v: string) => (v === "unknown" ? null : v === "yes");
  async function extract() {
    setBusy(true);
    setError("");
    try {
      const r = await api<Extraction>("/extract", {
        transcript,
        language: lang,
        location,
      });
      setExtracted(r);
      setLocation(r.location);
      setCount(r.affected_count === null ? "" : String(r.affected_count));
      setMedical(r.medical === null ? "unknown" : r.medical ? "yes" : "no");
      setDanger(
        r.immediate_danger === null
          ? "unknown"
          : r.immediate_danger
            ? "yes"
            : "no",
      );
      setStage("review");
      setConfirmed(false);
      const prompt = r.missing.includes("location")
        ? "Where did this happen? Share a building name or nearby landmark."
        : r.missing.includes("landmark")
          ? "Can you share your building name or nearby landmark?"
          : r.missing.includes("affected_count")
            ? "How many people are affected? Confirm the number or mark it unknown."
            : "Please review the extracted details before submitting.";
      speak(prompt, lang);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function submit(voiceConfirmed = false) {
    if (busy) return;
    if (!confirmed && !voiceConfirmed) {
      setError("Confirm that you reviewed the reported details first.");
      return;
    }
    if (!location.trim() || (!count && !unknown)) {
      setError(
        "Please provide a location and confirm a count or mark it unknown.",
      );
      return;
    }
    setBusy(true);
    setError("");
    try {
      const r = await api<Incident>("/incidents", {
        transcript,
        language: lang,
        location,
        affected_count: unknown ? null : Number(count),
        count_unknown: unknown,
        medical: b(medical),
        danger: b(danger),
        gps,
        confirmed: true,
        request_id: requestId,
      });
      localStorage.removeItem("awaaze-draft");
      speak(
        "Your report has been recorded for review. This does not confirm that rescue assistance has been dispatched.",
        lang,
      );
      await done(r.id);
    } catch (e) {
      setError(
        (e as Error).message + " Your draft is saved. Reconnect and retry.",
      );
    } finally {
      setBusy(false);
    }
  }
  function reset() {
    if (!window.confirm("Discard this unfinished report?")) return;
    localStorage.removeItem("awaaze-draft");
    setTranscript("");
    setLocation("");
    setCount("");
    setUnknown(false);
    setExtracted(null);
    setStage("capture");
    setGps(null);
    setConfirmed(false);
    setRequestId(crypto.randomUUID());
  }
  function locate() {
    if (!navigator.geolocation) {
      setGpsNote("GPS is unavailable. Enter or speak a location below.");
      return;
    }
    setGpsNote("Requesting optional GPS…");
    navigator.geolocation.getCurrentPosition(
      (p) => {
        setGps({
          latitude: p.coords.latitude,
          longitude: p.coords.longitude,
          accuracy: p.coords.accuracy,
        });
        setGpsNote(
          "GPS attached separately. Please still confirm the reported landmark.",
        );
      },
      () =>
        setGpsNote(
          "GPS unavailable or permission denied. Enter or speak your location; you can continue.",
        ),
      { enableHighAccuracy: true, timeout: 10000 },
    );
  }
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">CITIZEN REPORTING</span>
          <h1>We’re listening.</h1>
          <p>Speak naturally. Review the details. Submit when you’re ready.</p>
        </div>
        <Language lang={lang} change={changeLang} />
      </div>
      <div className="report-steps">
        <span className="active">
          1 <strong>Tell us what happened</strong>
        </span>
        <i />
        <span className={stage === "review" ? "active" : ""}>
          2 <strong>Review & confirm</strong>
        </span>
        <i />
        <span>
          3 <strong>Recorded for review</strong>
        </span>
      </div>
      <div className="report-layout">
        <section className="panel report-panel">
          {stage === "capture" ? (
            <>
              <div className="report-mic-area">
                <AudioLines size={25} />
                <h2>Tell me what happened.</h2>
                <p>You can speak in your preferred language.</p>
                <button
                  className={
                    "mic-circle " + (voice.listening ? "listening" : "")
                  }
                  onClick={() => start("transcript")}
                  aria-label="Record emergency report"
                >
                  {voice.listening ? <MicOff size={30} /> : <Mic size={30} />}
                </button>
                <strong>
                  {voice.listening ? "Listening… tap to stop" : "Tap to speak"}
                </strong>
                <small>
                  {voice.supported
                    ? "Microphone access may be requested by your browser."
                    : "Voice unavailable in this browser. Type your report below."}
                </small>
              </div>
              <label>
                Your words
                <textarea
                  rows={5}
                  value={transcript}
                  onChange={(e) => setTranscript(e.target.value)}
                  maxLength={6000}
                  placeholder="For example: Four people are trapped in flooding near Kurla station. One person is injured."
                />
              </label>
              <div className="report-actions">
                <button className="text-button" onClick={reset}>
                  Discard draft
                </button>
                <button
                  className="primary"
                  disabled={busy || transcript.trim().length < 3}
                  onClick={() => void extract()}
                >
                  {busy ? (
                    <LoaderCircle className="spin" size={18} />
                  ) : (
                    <AudioLines size={18} />
                  )}{" "}
                  Organize my report
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="section-head">
                <div>
                  <h2>Let’s get the details right.</h2>
                  <p>Nothing is submitted until you confirm.</p>
                </div>
                <Badge tone="amber">Unverified</Badge>
              </div>
              <div className="review-content">
                {extracted && (
                  <div className="follow-up">
                    <CircleHelp size={20} />
                    <div>
                      <strong>
                        {!location
                          ? "Where did this happen?"
                          : extracted.missing.includes("landmark")
                            ? "Can you share your building name or nearby landmark?"
                            : "Please confirm your reported location and details."}
                      </strong>
                      <p>
                        {count
                          ? "Check that the affected count matches what you meant."
                          : "I couldn’t confirm a clear number. Enter a count or explicitly mark it unknown."}
                      </p>
                    </div>
                  </div>
                )}
                <label>
                  Reported location & landmark
                  <div className="input-with-button">
                    <input
                      value={location}
                      maxLength={300}
                      onChange={(e) => {
                        setLocation(e.target.value);
                        setConfirmed(false);
                      }}
                      placeholder="Building name, nearby landmark, locality"
                    />
                    <button
                      className="icon-button"
                      aria-label="Speak location"
                      onClick={() => start("location")}
                    >
                      <Mic size={19} />
                    </button>
                  </div>
                </label>
                <button className="text-button" onClick={locate}>
                  <LocateFixed size={16} /> Attach optional GPS location
                </button>
                {gpsNote && <p className="muted">{gpsNote}</p>}
                <div className="form-grid">
                  <label>
                    People affected
                    <input
                      type="number"
                      min="0"
                      max="100000"
                      value={count}
                      disabled={unknown}
                      onChange={(e) => {
                        setCount(e.target.value);
                        setConfirmed(false);
                      }}
                      placeholder="Confirm a number"
                    />
                  </label>
                  <label>
                    Medical assistance
                    <select
                      value={medical}
                      onChange={(e) => {
                        setMedical(e.target.value);
                        setConfirmed(false);
                      }}
                    >
                      <option value="unknown">Unknown</option>
                      <option value="yes">Required / reported</option>
                      <option value="no">Not reported</option>
                    </select>
                  </label>
                </div>
                <label className="checkbox">
                  <input
                    type="checkbox"
                    checked={unknown}
                    onChange={(e) => {
                      setUnknown(e.target.checked);
                      setConfirmed(false);
                    }}
                  />{" "}
                  I don’t know how many people are affected
                </label>
                <label>
                  Immediate danger
                  <select
                    value={danger}
                    onChange={(e) => {
                      setDanger(e.target.value);
                      setConfirmed(false);
                    }}
                  >
                    <option value="unknown">Unknown</option>
                    <option value="yes">Reported</option>
                    <option value="no">Not reported</option>
                  </select>
                </label>
                <div className="transcript">
                  <span className="eyebrow">ORIGINAL TRANSCRIPT PRESERVED</span>
                  <p>“{transcript}”</p>
                  <button
                    className="text-button"
                    onClick={() => {
                      setStage("capture");
                      setConfirmed(false);
                    }}
                  >
                    Edit original report
                  </button>
                </div>
                {extracted && (
                  <>
                    <div className="triage-note">
                      <ShieldCheck size={18} />
                      <p>
                        {extracted.incident_type} ·{" "}
                        {extracted.suggested_priority === "urgent"
                          ? "Urgent review suggested"
                          : "Standard review suggested"}
                        . This recommendation will be recalculated from your
                        confirmed details. Human review is required.
                      </p>
                    </div>
                    {extracted.possible_duplicates.length > 0 && (
                      <p className="muted">
                        Possible related reports:{" "}
                        {extracted.possible_duplicates.join(", ")}. Your report
                        will be preserved separately.
                      </p>
                    )}
                    {extracted.warnings.map((w) => (
                      <p className="muted" key={w}>
                        {w}
                      </p>
                    ))}
                  </>
                )}
                <button
                  className="secondary"
                  onClick={() =>
                    speak(
                      `${unknown ? "An unknown number of" : count || "An unknown number of"} people reportedly affected near ${location || "an unknown location"}. Medical assistance ${medical === "yes" ? "required" : medical === "no" ? "not reported" : "unknown"}. Should I submit this report?`,
                      lang,
                    )
                  }
                >
                  <Volume2 size={18} /> Read my summary
                </button>
                <label className="checkbox">
                  <input
                    type="checkbox"
                    checked={confirmed}
                    onChange={(e) => setConfirmed(e.target.checked)}
                  />{" "}
                  I reviewed the location, count, and reported details.
                </label>
                <div className="report-actions">
                  <button className="text-button" onClick={reset}>
                    Cancel report
                  </button>
                  <button
                    className="primary"
                    onClick={() => void submit()}
                    disabled={
                      busy ||
                      !confirmed ||
                      !location.trim() ||
                      (!count && !unknown)
                    }
                  >
                    {busy ? "Submitting…" : "Confirm & submit report"}
                  </button>
                </div>
                <button
                  className="text-button"
                  onClick={() => start("confirm")}
                >
                  <Mic size={16} /> Say “yes” to confirm and submit
                </button>
              </div>
            </>
          )}
          {voice.error && <div className="alert">{voice.error}</div>}
          {voice.failures >= 2 && (
            <div className="alert">
              Speech recognition failed twice. Continue using the text fields;
              your report is preserved.
            </div>
          )}
          {error && (
            <div className="alert error" role="alert">
              {error}
            </div>
          )}
        </section>
        <aside className="report-aside">
          <div className="panel">
            <ShieldCheck size={25} />
            <h3>You’re in control.</h3>
            <p>
              We’ll help organize your words into a report. You can correct
              every detail before submitting.
            </p>
            <ul>
              <li>Your original words are preserved</li>
              <li>GPS is always optional</li>
              <li>Unclear details stay unknown</li>
              <li>A responder reviews the report</li>
            </ul>
          </div>
          <div className="safety-note">
            <CircleHelp size={21} />
            <p>
              This prototype records reports only. It does not replace official
              emergency services or confirm that help is on the way.
            </p>
          </div>
          {draft.transcript && (
            <small className="saved">
              <CheckCircle2 size={14} /> Draft saved on this device
            </small>
          )}
        </aside>
      </div>
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
