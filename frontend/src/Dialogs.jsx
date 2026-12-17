import { useEffect, useRef, useState } from "react";
import { BrainCircuit, CheckCheck, RotateCw, Sparkles, X } from "lucide-react";
import { levels, number, stamp } from "./api";

export function Modal({ children, close, busy }) {
  const ref = useRef(null);
  useEffect(() => {
    const node = ref.current;
    node.showModal();
    return () => node.close();
  }, []);
  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
    >
      <div className="p-6 sm:p-8">
        <button
          className="float-right icon"
          aria-label="Close"
          disabled={!!busy}
          onClick={close}
        >
          <X />
        </button>
        {children}
      </div>
    </dialog>
  );
}

function Field({ name, title, limit, rows, optional, value, hint }) {
  const Tag = rows ? "textarea" : "input";
  return (
    <label>
      {title}{" "}
      {optional && <span className="muted font-normal">(optional)</span>}
      <Tag
        name={name}
        required={!optional}
        rows={rows}
        maxLength={limit}
        defaultValue={value}
        placeholder={hint}
      />
    </label>
  );
}

export function Report({ draft, submit, busy }) {
  return (
    <>
      <h2>New incident</h2>
      <p className="muted mt-2">
        Remove credentials and private data before submitting.
      </p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const data = Object.fromEntries(new FormData(e.currentTarget));
          data.services = [
            ...new Set(
              data.services
                .split(",")
                .map((s) => s.trim())
                .filter(Boolean),
            ),
          ];
          submit(data);
        }}
      >
        <Field
          title="Incident title"
          name="title"
          limit={150}
          value={draft.title}
          hint="Briefly summarize the issue"
        />
        <div className="grid sm:grid-cols-[1fr_2fr] gap-4">
          <label>
            Severity
            <select name="severity" defaultValue={draft.severity || "Medium"}>
              {levels.map((level) => (
                <option key={level}>{level}</option>
              ))}
            </select>
          </label>
          <Field
            title="Affected services"
            name="services"
            value={draft.services}
            hint="Separate with commas"
          />
        </div>
        <Field
          title="Description"
          name="description"
          limit={6000}
          rows={4}
          value={draft.description}
          hint="Describe symptoms, timing and impact"
        />
        <Field
          title="Error logs"
          name="logs"
          limit={16000}
          rows={3}
          optional
          value={draft.logs}
        />
        <button className="primary" disabled={!!busy}>
          {busy || "Create incident"}
        </button>
      </form>
    </>
  );
}

function History({ runs }) {
  return runs.map((run, i) => (
    <details key={run.id} open={!i} className="panel p-4">
      <summary className="font-semibold cursor-pointer">
        Investigation {runs.length - i} · {stamp(run.created_at)}
      </summary>
      {run.warnings.map((w) => (
        <p className="warning" key={w}>
          {w}
        </p>
      ))}
      {run.analysis && (
        <div className="prose">
          <h3>Symptom analysis</h3>
          <p>{run.analysis.summary}</p>
          <h3>Possible root causes</h3>
          <ul className="list-disc pl-5">
            {run.analysis.hypotheses.map((s, j) => (
              <li key={j}>{s}</li>
            ))}
          </ul>
          <h3>Recommended checks</h3>
          <ol className="list-decimal pl-5">
            {run.analysis.steps.map((s, j) => (
              <li key={j}>{s}</li>
            ))}
          </ol>
        </div>
      )}
      <h3 className="flex gap-2 mt-5">
        <BrainCircuit /> Related memories ({run.memories.length})
      </h3>
      {run.memories.map((m, j) => (
        <blockquote className="mt-3 bg-indigo-50 p-3 rounded-lg" key={j}>
          <b>{m.source}</b>
          <p>{m.text}</p>
        </blockquote>
      ))}
      {!run.memories.length &&
        !run.warnings.some((w) => w.includes("Hindsight")) && (
          <p className="muted mt-2">No related memories returned.</p>
        )}
    </details>
  ));
}

export function Detail({ item, act, busy }) {
  const [verify, setVerify] = useState(false);
  return (
    <div className="space-y-5">
      <div className="text-indigo-600 text-xs font-bold">
        {number(item.id)} · {item.status}
      </div>
      <h2>{item.title}</h2>
      <div className="flex gap-3 items-center flex-wrap">
        <span className={"badge " + item.severity}>{item.severity}</span>
        {item.services.join(", ")}{" "}
        <span className="muted">{stamp(item.created_at)}</span>
      </div>
      <p className="whitespace-pre-wrap">{item.description}</p>
      {item.logs && <pre>{item.logs}</pre>}
      {item.resolved_at ? (
        <section className="bg-emerald-50 rounded-xl p-5 prose">
          <b>Verified resolution · {stamp(item.resolved_at)}</b>
          <h3>Root cause</h3>
          <p>{item.root_cause}</p>
          {item.failed_attempts && (
            <>
              <h3>Failed attempts</h3>
              <p>{item.failed_attempts}</p>
            </>
          )}
          <h3>Fix</h3>
          <p>{item.resolution}</p>
          {item.retained ? (
            <h3>Saved to Hindsight</h3>
          ) : (
            <>
              <p className="warning">
                Resolved in PostgreSQL. Hindsight storage is unconfirmed.
              </p>
              <button
                className="secondary mt-3"
                disabled={!!busy}
                onClick={() => act("retain")}
              >
                <RotateCw />
                {busy || "Retry memory sync"}
              </button>
            </>
          )}
        </section>
      ) : (
        <>
          <div className="flex flex-wrap gap-3">
            <button
              className="primary"
              disabled={!!busy}
              onClick={() => act("investigate")}
            >
              <Sparkles />
              {busy && !verify ? busy : "Investigate with AI"}
            </button>
            <button
              className="secondary"
              disabled={!!busy}
              onClick={() => setVerify(!verify)}
            >
              <CheckCheck />
              {verify ? "Cancel" : "Resolve incident"}
            </button>
          </div>
          {verify ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                act("resolve", {
                  ...Object.fromEntries(new FormData(e.currentTarget)),
                  verified: true,
                });
              }}
            >
              <Field
                title="Verified root cause"
                name="root_cause"
                rows={2}
                limit={3000}
              />
              <Field
                title="Failed attempts"
                name="failed_attempts"
                rows={2}
                optional
                limit={3000}
              />
              <Field
                title="Resolution and recovery checks"
                name="resolution"
                rows={3}
                limit={4000}
              />
              <label className="flex items-center gap-2">
                <input type="checkbox" required />I verified the cause and
                confirmed recovery.
              </label>
              <button disabled={!!busy} className="primary">
                {busy || "Resolve and save to Hindsight"}
              </button>
            </form>
          ) : (
            <p className="muted">
              Investigation sends symptoms, logs and recalled evidence to AI
              services. Verify suggestions before making changes.
            </p>
          )}
        </>
      )}
      <History runs={item.investigations} />
    </div>
  );
}
