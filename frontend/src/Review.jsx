import { useState } from "react";
import {
  ChevronDown, CircleCheck, Clock3, Download, FileText, Mic, Pill, Plus, Save,
  Trash2, TriangleAlert, UserRoundPlus,
} from "lucide-react";
import { api, downloadPdf } from "./api";
import { duration } from "./Recorder";
import { initials, Notice, PageTitle, PanelTitle } from "./Workspace";

const fields = [
  ["complaints", "Presenting complaints"], ["findings", "Clinical findings"],
  ["diagnosis", "Diagnosis"], ["tests", "Tests"], ["advice", "Advice"], ["follow_up", "Follow-up"],
];
const medicineFields = [["name", "Medicine"], ["dose", "Dose"], ["frequency", "Frequency"], ["food", "Food"], ["duration", "Duration"]];

export default function Review({ patient, result, seconds, onNew, trashed }) {
  const [draft, setDraft] = useState(result.draft);
  const [checked, setChecked] = useState(false);
  const [savedId, setSavedId] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const medicines = draft.medicines || [];

  function edit(patch) {
    setDraft({ ...draft, ...patch });
    setChecked(false);
    setError("");
  }

  async function submit() {
    setError("");
    setBusy(true);
    try {
      if (savedId) return await downloadPdf(savedId);
      if (!checked) return;
      const { flags, ...record } = draft;
      const { id } = await api("/visits", { method: "POST", body: { ...record, patient, transcript: result.transcript } });
      setSavedId(id);
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }

  function newPatient() {
    if (savedId || window.confirm("Discard this unsaved draft and start a new consultation?")) onNew();
  }

  if (savedId && trashed.has(savedId)) return (
    <div className="review">
      <PageTitle>Visit in Trash</PageTitle>
      <section className="panel approval">
        <p>Restore this visit from Trash in Visit history to download its PDF.</p>
        <button className="primary" onClick={newPatient}><UserRoundPlus /> New patient</button>
      </section>
    </div>
  );

  return (
    <div className="review">
      <PageTitle action={<button className="secondary" disabled={busy} onClick={newPatient}><UserRoundPlus /> New patient</button>}>
        {savedId ? "Visit saved" : "Review draft"}
      </PageTitle>
      <section className="panel review-patient">
        <span className="avatar">{initials(patient.name)}</span>
        <div>
          <h2>{patient.name}</h2>
          <p>{patient.age} years · {patient.sex}{patient.allergies && <> · Allergies: {patient.allergies}</>}</p>
        </div>
        <span className="duration"><Clock3 />{duration(seconds)}</span>
      </section>
      <details className="panel transcript" open>
        <summary><Mic /> Transcript <ChevronDown /></summary>
        <p>{result.transcript}</p>
      </details>
      {draft.flags?.filter(Boolean).map((flag, i) => <p className="flag" key={i}><TriangleAlert />{flag}</p>)}
      <section className="panel">
        <PanelTitle icon={FileText}>Clinical note</PanelTitle>
        <fieldset className="fields" disabled={busy || !!savedId}>
          {fields.map(([key, label]) => (
            <label key={key}>{label}
              <textarea rows={3} value={draft[key] || ""} onChange={e => edit({ [key]: e.target.value })} />
            </label>
          ))}
        </fieldset>
      </section>
      <section className="panel medicines">
        <PanelTitle icon={Pill} action={!savedId &&
          <button disabled={busy} className="text-button" onClick={() => edit({ medicines: [...medicines, {}] })}>
            <Plus /> Add medicine
          </button>}>Medicines</PanelTitle>
        {!medicines.length && <p>No medicines listed.</p>}
        {medicines.map((med, i) => (
          <fieldset className="medicine" key={i} disabled={busy || !!savedId}>
            <div className="medicine-fields">
              {medicineFields.map(([key, label]) => (
                <label key={key}>{label}
                  <input value={med[key] || ""} onChange={e => edit({ medicines: medicines.map((item, j) =>
                    i === j ? { ...item, [key]: e.target.value } : item) })} />
                </label>
              ))}
            </div>
            <div className="medicine-source">
              <p>{med.source ? "From transcript: " + med.source : "Added by doctor"}</p>
              {!savedId && <button className="text-button remove" onClick={() => edit({ medicines: medicines.filter((_, j) => j !== i) })}>
                <Trash2 /> Remove
              </button>}
            </div>
          </fieldset>
        ))}
      </section>
      <Notice message={error} />
      <section className="panel approval">
        {savedId ? <span className="success" role="status"><CircleCheck /> Visit saved to history</span>
          : <label className="check-row">
              <input type="checkbox" disabled={busy} checked={checked} onChange={e => setChecked(e.target.checked)} />
              I have checked the record, medicines and doses
            </label>}
        <button className="primary" onClick={submit} disabled={busy || (!savedId && !checked)}>
          {savedId ? <><Download />{busy ? "Downloading…" : "Download PDF"}</>
            : <><Save />{busy ? "Saving…" : "Approve and save"}</>}
        </button>
      </section>
    </div>
  );
}
