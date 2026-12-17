import { useEffect, useState } from "react";
import {
  Activity,
  ArrowUpRight,
  BrainCircuit,
  CheckCircle2,
  ChevronRight,
  CircleDot,
  Database,
  Layers,
  LayoutDashboard,
  ListFilter,
  Menu,
  Plus,
  RefreshCw,
  Search,
  Server,
  Sparkles,
  TriangleAlert,
  X,
  Boxes,
  Radio,
} from "lucide-react";
import { example, levels, number, request, stamp } from "./api";
import { Detail, Modal, Report } from "./Dialogs";

const pages = ["Dashboard", "Incidents", "Memory"];
const nav = [LayoutDashboard, Layers, BrainCircuit];
const statuses = ["All statuses", "Open", "Investigating", "Resolved"];

function Signal() {
  return (
    <svg
      viewBox="0 0 640 180"
      preserveAspectRatio="none"
      className="absolute right-0 top-0 w-3/5 h-full pointer-events-none"
      aria-hidden
    >
      {Array.from({ length: 32 }, (_, i) => (
        <path
          key={i}
          d={`M0 180 C150 ${180 - i * 5} 175 ${-65 + i * 8} 328 ${82 + i * 3} S520 ${170 - i * 8} 670 ${15 + i * 5}`}
          stroke={i % 4 ? "#a9b7ff" : "#ccfcff"}
          fill="none"
          opacity={0.23 + i / 155}
          strokeWidth="0.85"
        />
      ))}
    </svg>
  );
}

function Connections({ health }) {
  return (
    <section className="panel p-5">
      <h3 className="mb-5">Integrations</h3>
      {[
        [Database, "PostgreSQL", health?.postgres, "Connected", "Unavailable"],
        [Sparkles, health?.model || "Ollama", health?.ollama, "Ready", "Unavailable"],
        [BrainCircuit, "Hindsight", health?.hindsight, "Connected", "Offline"],
      ].map(([Icon, name, ok, on, off]) => (
        <div key={name} className="flex items-center gap-3 mt-4 font-medium">
          <span className="p-2 rounded-lg bg-slate-100 text-slate-600">
            <Icon />
          </span>
          {name}
          <span
            className={
              "ml-auto text-xs flex gap-1.5 items-center " +
              (ok ? "text-emerald-700" : "text-slate-500")
            }
          >
            <i
              className={
                "dot " +
                (ok
                  ? "bg-emerald-500"
                  : health
                    ? "bg-amber-400"
                    : "bg-slate-300")
              }
            />
            {health === null ? "Checking" : ok ? on : off}
          </span>
        </div>
      ))}
    </section>
  );
}

function Feed({ items, page, open, create, loading, filter, setFilter }) {
  const [search, setSearch] = useState("");
  const memory = page === 2;
  const filtered = items.filter(
    (item) =>
      (!memory || item.resolved_at || item.status === "Resolved") &&
      (!filter ||
        [
          item.status,
          item.severity,
          item.retained ? "Saved" : "Pending",
        ].includes(filter)) &&
      [item.title, number(item.id), ...item.services]
        .join(" ")
        .toLowerCase()
        .includes(search.trim().toLowerCase()),
  );
  return (
    <section className="panel overflow-hidden">
      <div className="p-5 flex flex-wrap gap-4 items-center justify-between border-b border-slate-100">
        <h3>
          {["Recent incidents", "All incidents", "Verified resolutions"][page]}
        </h3>
        {!page && (
          <button className="link" onClick={() => open()}>
            View all <ArrowUpRight />
          </button>
        )}
      </div>
      <div className="flex flex-wrap gap-3 p-5">
        <div className="relative flex-1 min-w-36">
          <Search className="absolute top-3 left-3 text-slate-400" />
          <input
            aria-label="Search incidents"
            placeholder="Search incidents..."
            className="!pl-10"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <div className="relative">
          <ListFilter className="absolute top-3 left-3 pointer-events-none" />
          <select
            className="pl-9 w-auto"
            aria-label="Filter incidents"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          >
            {(memory
              ? ["All sync states", "Saved", "Pending"]
              : [...statuses, ...levels]
            ).map((v, i) => (
              <option key={v} value={i ? v : ""}>
                {v}
              </option>
            ))}
          </select>
        </div>
      </div>
      {filtered.slice(0, page ? undefined : 6).map((item) => (
        <button key={item.id} onClick={() => open(item.id)} className="row">
          <span className={"badge " + item.severity}>{item.severity}</span>
          <span className="min-w-0 flex-1">
            <b className="block truncate">{item.title}</b>
            <span className="muted block truncate">
              {number(item.id)} · {item.services.join(", ")}
            </span>
          </span>
          <span className="text-right text-xs">
            <b>
              {memory ? (item.retained ? "Saved" : "Pending") : item.status}
            </b>
            <span className="muted block">{stamp(item.created_at)}</span>
          </span>
          <ChevronRight className="hidden sm:block text-slate-400" />
        </button>
      ))}
      {!filtered.length && (
        <div className="text-center flex flex-col items-center px-5 py-12">
          <div className="radar">{memory ? <BrainCircuit /> : <Radio />}</div>
          <h3 className="mt-6">
            {loading
              ? "Loading incidents…"
              : search || filter
                ? "No matches"
                : memory
                  ? "No verified resolutions yet"
                  : "No incidents yet"}
          </h3>
          <p className="muted mt-2">
            {search || filter
              ? "Try another search or filter."
              : memory
                ? "Resolved incidents and their Hindsight sync status will appear here."
                : "Report an incident to start your first investigation."}
          </p>
          {!memory && !loading && !items.length && (
            <button className="link mt-5" onClick={() => create({})}>
              <Plus /> Create incident
            </button>
          )}
        </div>
      )}
    </section>
  );
}

export default function App() {
  const [page, setPage] = useState(0);
  const [menu, setMenu] = useState(false);
  const [filter, setFilter] = useState("");
  const [items, setItems] = useState([]);
  const [health, setHealth] = useState(null);
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [loadError, setLoadError] = useState("");
  async function refresh() {
    setLoading(true);
    request("health")
      .then(setHealth)
      .catch(() => setHealth(false));
    try {
      setItems(await request());
      setLoadError("");
    } catch (e) {
      setLoadError(e.message);
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    const timer = setTimeout(refresh, 0);
    return () => clearTimeout(timer);
  }, []);
  function navigate(i, value = "") {
    setFilter(value);
    setPage(i);
    setMenu(false);
    setError("");
  }
  function create(draft) {
    setError("");
    setModal({ draft });
  }
  async function run(path, data, label) {
    setBusy(label);
    setError("");
    try {
      const item = await request(path, data);
      setModal({ item });
      if (data) refresh();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy("");
    }
  }
  const active = items.filter((i) => i.status !== "Resolved");
  const stats = [
    ["Total incidents", items.length, Boxes, "blue", ""],
    ["Active incidents", active.length, Activity, "orange", "active"],
    [
      "Critical",
      active.filter((i) => i.severity === "Critical").length,
      TriangleAlert,
      "red",
      "critical",
    ],
    [
      "Resolved",
      items.length - active.length,
      CheckCircle2,
      "green",
      "Resolved",
    ],
  ];
  const subset = ["active", "critical"].includes(filter);
  return (
    <div>
      {menu && (
        <button
          aria-label="Dismiss menu"
          className="fixed inset-0 z-20 bg-black/30"
          onClick={() => setMenu(false)}
        />
      )}
      <aside className={menu ? "flex" : "hidden lg:flex"}>
        <div className="flex items-center gap-3 text-xl tracking-tight font-bold px-2 text-white">
          <span className="brand">
            <Activity />
          </span>
          IncidentMind
          <button className="lg:hidden ml-auto" onClick={() => setMenu(false)}>
            <X />
          </button>
        </div>
        <div className="text-[10px] tracking-[.18em] font-semibold mt-12 mb-3 px-3 text-slate-400">
          WORKSPACE
        </div>
        {nav.map((Icon, i) => (
          <button
            key={i}
            className={"nav " + (page === i ? "selected" : "")}
            onClick={() => navigate(i)}
          >
            <Icon />
            {pages[i]}
          </button>
        ))}
        <div className="mt-auto border-t border-white/10 pt-5 px-2 flex items-center gap-3">
          <span className="rounded-full bg-indigo-400/20 p-2.5 text-indigo-200">
            <Server />
          </span>
          <div>
            <b className="text-white">Local workspace</b>
            <p className="text-xs mt-1">Incident response</p>
          </div>
        </div>
      </aside>
      <main className="lg:ml-[232px]">
        <header className="flex items-center gap-3 bg-white border-b border-slate-200 px-5 sm:px-9 h-[70px]">
          <button
            aria-label="Menu"
            className="lg:hidden"
            onClick={() => setMenu(true)}
          >
            <Menu />
          </button>
          <span className="muted hidden sm:block">Workspace</span>
          <ChevronRight className="hidden sm:block text-slate-400" />
          <b>{pages[page]}</b>
          <button
            aria-label="Refresh dashboard"
            title="Refresh dashboard"
            className="ml-auto icon"
            onClick={refresh}
          >
            <RefreshCw className={loading ? "animate-spin" : ""} />
          </button>
          <span className="h-6 border-l mx-2" />
          <button className="primary" onClick={() => create({})}>
            <Plus />
            New incident
          </button>
        </header>
        <div className="max-w-[1500px] mx-auto p-4 sm:p-8 space-y-6">
          {!page ? (
            <>
              <section className="hero">
                <Signal />
                <div className="relative">
                  <div className="flex items-center gap-2 text-indigo-100 text-xs font-medium">
                    <CircleDot />{" "}
                    {new Date().toLocaleDateString(undefined, {
                      weekday: "long",
                      month: "long",
                      day: "numeric",
                      year: "numeric",
                    })}
                  </div>
                  <h1 className="mt-4">Incident overview</h1>
                  <p className="mt-2 text-indigo-100">
                    Track incidents, investigate with AI and learn from past
                    resolutions.
                  </p>
                </div>
              </section>
              <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-5">
                {stats.map(([label, count, Icon, color, value]) => (
                  <button
                    key={label}
                    className="panel stat"
                    onClick={() => navigate(1, value)}
                  >
                    <span className={"tile " + color}>
                      <Icon />
                    </span>
                    <span>
                      <span className="muted font-medium">{label}</span>
                      <strong className="block text-2xl mt-1">
                        {loading || loadError ? "—" : count}
                      </strong>
                    </span>
                  </button>
                ))}
              </div>
            </>
          ) : (
            <div>
              <h1>{page === 1 ? "Incidents" : "Incident memory"}</h1>
              <p className="muted mt-2">
                {page === 1
                  ? "Review reports and investigation history."
                  : "View verified outcomes and retry pending Hindsight writes."}
              </p>
            </div>
          )}
          {(loadError || (!modal && error)) && (
            <p role="alert" className="warning">
              {loadError || error}
            </p>
          )}
          {subset && (
            <button className="link" onClick={() => setFilter("")}>
              {filter === "critical" ? "Critical active" : "Active"} incidents{" "}
              <X />
            </button>
          )}
          <div className="grid xl:grid-cols-[minmax(0,1fr)_300px] gap-6 items-start">
            <Feed
              key={page}
              page={page}
              items={
                subset
                  ? active.filter(
                      (i) => filter === "active" || i.severity === "Critical",
                    )
                  : items
              }
              loading={loading || !!loadError}
              filter={subset ? "" : filter}
              setFilter={setFilter}
              open={(id) =>
                id ? run("/" + id, undefined, "Loading…") : navigate(1)
              }
              create={create}
            />
            <div className="space-y-5">
              <Connections health={health} />
              <section className="panel p-5 bg-gradient-to-br from-indigo-50 to-white">
                <Sparkles className="text-indigo-600 mb-4" size={23} />
                <h3>Try an investigation</h3>
                <p className="muted my-3">
                  Start with an editable report about database connection
                  exhaustion.
                </p>
                <button className="link" onClick={() => create(example)}>
                  Use example <ArrowUpRight />
                </button>
              </section>
            </div>
          </div>
        </div>
      </main>
      {modal && (
        <Modal
          busy={busy}
          close={() => {
            setModal(null);
            setError("");
          }}
        >
          {modal.item ? (
            <Detail
              item={modal.item}
              busy={busy}
              act={(action, data = {}) =>
                run(
                  "/" + modal.item.id + "/" + action,
                  data,
                  action === "investigate"
                    ? "Investigating…"
                    : "Saving to Hindsight…",
                )
              }
            />
          ) : (
            <Report
              draft={modal.draft}
              busy={busy}
              submit={(data) => run("", data, "Creating…")}
            />
          )}
          {error && (
            <p role="alert" className="warning">
              {error}
            </p>
          )}
        </Modal>
      )}
    </div>
  );
}
