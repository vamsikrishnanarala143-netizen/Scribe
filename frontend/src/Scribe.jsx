import { useEffect, useRef, useState } from "react";
import { api, downloadPdf } from "./api";

const EMPTY = { name: "", age: "", sex: "Female", allergies: "" };
const FIELDS = ["complaints", "findings", "diagnosis", "tests", "advice", "follow_up"];
const MED = ["name", "dose", "frequency", "food", "duration"];

export default function Scribe() {
  const [p, setP] = useState(EMPTY);
  const [consent, setConsent] = useState(false);
  const [rec, setRec] = useState(false);
  const [secs, setSecs] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);
  const [checked, setChecked] = useState(false);
  const [savedId, setSavedId] = useState("");
  const recorder = useRef();

  useEffect(() => {
    if (!rec) return;
    const t = setInterval(() => setSecs((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [rec]);
  useEffect(() => () => {
    const r = recorder.current;
    if (r?.state === "recording") { r.onstop = null; r.stop(); r.stream.getTracks().forEach((t) => t.stop()); }
  }, []);

  const run = async (fn) => {
    setBusy(true); setError("");
    try { await fn(); } catch (e) { setError(e.message); }
    setBusy(false);
  };

  const start = () => run(async () => {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const r = new MediaRecorder(stream);
    const chunks = [];
    r.ondataavailable = (e) => chunks.push(e.data);
    r.onstop = () => run(async () => {
      stream.getTracks().forEach((t) => t.stop());
      const form = new FormData();
      form.append("audio", new Blob(chunks, { type: r.mimeType }), "visit");
      form.append("consent", "true");
      setResult(await api("/transcribe", { method: "POST", body: form }));
    });
    r.start(); recorder.current = r;
    setResult(null); setSavedId(""); setChecked(false); setSecs(0); setRec(true);
  });
  const stop = () => { setRec(false); recorder.current.stop(); };

  const d = result?.draft;
  const edit = (patch) => { setResult({ ...result, draft: { ...d, ...patch } }); setChecked(false); setSavedId(""); };
  const meds = d?.medicines || [];
  const editMed = (i, k, v) => edit({ medicines: meds.map((m, j) => (j === i ? { ...m, [k]: v } : m)) });

  const approve = () => run(async () => {
    const { flags, ...record } = d;
    const { id } = await api("/visits", { method: "POST", body: { ...record, patient: p, transcript: result.transcript } });
    setSavedId(id);
  });

  return (
    <>
      <h1>Scribe</h1>
      <fieldset disabled={rec || busy || !!result} style={{ border: 0, padding: 0 }}>
        <div className="row">
          {["name", "age", "allergies"].map((k) => (
            <label key={k}>{k[0].toUpperCase() + k.slice(1)}
              <input value={p[k]} onChange={(e) => setP({ ...p, [k]: e.target.value })} /></label>
          ))}
          <label>Sex<select value={p.sex} onChange={(e) => setP({ ...p, sex: e.target.value })}>
            <option>Female</option><option>Male</option><option>Other</option></select></label>
        </div>
        <label><input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />Patient consented to recording</label>
      </fieldset>
      {rec ? <button onClick={stop}>Stop ({Math.floor(secs / 60)}:{String(secs % 60).padStart(2, "0")})</button>
        : !result && <button disabled={busy || !consent || !p.name || !p.age} onClick={start}>Start recording</button>}
      {result && <button disabled={busy} onClick={() => { setResult(null); setP(EMPTY); setConsent(false); setSavedId(""); }}>New patient</button>}
      {busy && <p role="status">Working…</p>}
      {error && <p className="warn" role="alert">{error}</p>}
      {d && (
        <>
          <details open><summary>Transcript</summary><p>{result.transcript}</p></details>
          {d.flags?.filter(Boolean).map((f) => <p className="warn" key={f}>{f}</p>)}
          {FIELDS.map((k) => (
            <label key={k}>{k.replace("_", "-")}
              <textarea value={d[k] || ""} onChange={(e) => edit({ [k]: e.target.value })} /></label>
          ))}
          <h2>Medicines</h2>
          {meds.map((m, i) => (
            <div className="med" key={i}>
              <div className="row">{MED.map((k) => (
                <input key={k} aria-label={k} placeholder={k} value={m[k] || ""} onChange={(e) => editMed(i, k, e.target.value)} />
              ))}</div>
              <p>Heard: {m.source || "Added by doctor"}</p>
              <button onClick={() => edit({ medicines: meds.filter((_, j) => j !== i) })}>Remove</button>
            </div>
          ))}
          <button onClick={() => edit({ medicines: [...meds, {}] })}>Add medicine</button>
          <label><input type="checkbox" checked={checked} onChange={(e) => setChecked(e.target.checked)} />I have checked the record, medicines and doses</label>
          {savedId
            ? <button onClick={() => run(() => downloadPdf(savedId))}>Download PDF</button>
            : <button disabled={!checked || busy} onClick={approve}>Approve and save</button>}
        </>
      )}
    </>
  );
}
