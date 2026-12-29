import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft, ArrowRight, CircleCheck, ClipboardList, Download, Eye, EyeOff,
  History, LoaderCircle, RotateCcw, Search, Trash2, X,
} from "lucide-react";
import { api, downloadPdf } from "./api";
import { initials, Loading, Notice, PageTitle, PanelTitle, useResource } from "./Workspace";

const visitDate = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" });
const formatDate = value => visitDate.format(new Date(value + "T00:00:00"));
const storageKey = id => "scribe:trash:" + id;

function ConfirmRemoval({ visit, local, onClose, onConfirm, busy, error }) {
  const dialog = useRef(null);
  useEffect(() => {
    const el = dialog.current;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog ref={dialog} className="guide trash-dialog" aria-labelledby="trash-title" aria-describedby="trash-detail"
      onCancel={e => { e.preventDefault(); if (!busy) onClose(); }}>
      <div>
        <h2 id="trash-title"><span className="panel-icon"><Trash2 /></span>Move visit to Trash?</h2>
        <p className="trash-patient"><strong>{visit.patient_name}</strong> · {formatDate(visit.visit_date)}</p>
        <p id="trash-detail">{local
          ? "This hides the visit and PDF from history on this browser only. The clinic record stays saved."
          : "This removes the visit and PDF from history for everyone using this clinic login."}</p>
        <p>You can restore it from Trash. Files already downloaded stay on your device.</p>
        <Notice message={error} />
        <div className="row-actions">
          <button className="secondary" disabled={busy} onClick={onClose}>Cancel</button>
          <button className="primary danger" disabled={busy} onClick={onConfirm}>
            {busy ? "Moving…" : "Move to Trash"}
          </button>
        </div>
      </div>
    </dialog>
  );
}

function VisitList({ recent, search, date, reset, trash, onChange }) {
  const filters = new URLSearchParams({ q: search, date });
  if (trash) filters.set("trash", "true");
  const { data, error, loading, retry } = useResource("/visits?" + filters, search ? 250 : 0);
  const [downloading, setDownloading] = useState("");
  const [selected, setSelected] = useState(null);
  const [changing, setChanging] = useState("");
  const [actionError, setActionError] = useState("");
  const [message, setMessage] = useState("");
  const filtered = search || date;
  const local = !!data?.length && !Object.hasOwn(data[0], "trashed_at");

  useEffect(() => {
    setActionError("");
    setMessage("");
  }, [search, date, trash]);

  useEffect(() => {
    if (!local) return;
    function sync(e) {
      if (e.key === null || e.key.startsWith("scribe:trash:")) retry();
    }
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, [local, retry]);

  async function download(id) {
    setDownloading(id);
    setActionError("");
    try { await downloadPdf(id); }
    catch (e) { setActionError(e.message); }
    finally { setDownloading(""); }
  }

  function closeDialog() {
    setSelected(null);
    setActionError("");
  }

  async function changeVisibility(visit) {
    if (changing) return;
    setChanging(visit.id);
    setActionError("");
    setMessage("");
    try {
      if (local) {
        if (trash) localStorage.removeItem(storageKey(visit.id));
        else localStorage.setItem(storageKey(visit.id), "1");
      } else {
        await api("/visits/" + visit.id + "/trash", { method: "PUT", body: { trashed: !trash } });
      }
      onChange(visit.id, !trash);
      setSelected(null);
      setMessage((trash ? "Visit restored" : "Visit moved to Trash") + (local ? " on this browser." : "."));
      retry();
    } catch (e) {
      setActionError(local ? "Browser storage is unavailable. The visit has not changed." : e.message);
    } finally { setChanging(""); }
  }

  if (loading) return <Loading>Loading visits…</Loading>;
  if (error) return <Notice message={error} retry={retry} />;
  let rows = data;
  if (local) {
    try { rows = data.filter(v => (localStorage.getItem(storageKey(v.id)) === "1") === trash); }
    catch { return <Notice message="Enable browser storage to use visit history on this device." retry={retry} />; }
  }

  return (
    <>
      {message && <div className="success history-feedback" role="status"><CircleCheck />{message}</div>}
      {!selected && <Notice message={actionError} />}
      {trash && local && <p className="local-trash">Trash on this browser only. Clearing site data makes these visits visible again.</p>}
      {!rows.length ? (
        <div className="empty">
          <span className="empty-art">{filtered ? <Search /> : trash ? <Trash2 /> : <ClipboardList />}</span>
          <div>
            <h3>{filtered ? "No matching visits" : trash ? "Trash is empty" : "No visits yet"}</h3>
            <p>{filtered ? "Try another name, diagnosis or date." : trash
              ? "Deleted visits will appear here for you to restore." : "Approved consultations will appear here."}</p>
          </div>
          {filtered && <button className="text-button" onClick={reset}>Clear filters</button>}
        </div>
      ) : (
        <table className={"visits-table" + (recent ? "" : " history-table")}
          aria-label={recent ? "Recent visits" : trash ? "Visits in Trash" : "Saved visits"}>
          <thead><tr><th>Patient</th><th>Diagnosis</th><th>Visit date</th><th>{recent ? "Report" : "Actions"}</th></tr></thead>
          <tbody>
            {(recent ? rows.slice(0, 3) : rows).map(v => (
              <tr key={v.id}>
                <td><div className="patient-name"><span className="avatar">{initials(v.patient_name)}</span>{v.patient_name}</div></td>
                <td>{v.diagnosis || "Not mentioned"}</td>
                <td><time dateTime={v.visit_date}>{formatDate(v.visit_date)}</time></td>
                <td>
                  <div className="visit-actions">
                    {trash ? (
                      <button className="pdf-button" disabled={!!changing} onClick={() => changeVisibility(v)}
                        aria-label={"Restore visit for " + v.patient_name}>
                        {changing === v.id ? <LoaderCircle className="spin" /> : <RotateCcw />}Restore
                      </button>
                    ) : <>
                      <button className="pdf-button" disabled={!!downloading} onClick={() => download(v.id)}
                        aria-label={"Download PDF for " + v.patient_name}>
                        {downloading === v.id ? <LoaderCircle className="spin" /> : <Download />}PDF
                      </button>
                      {!recent && <button className="pdf-button delete-visit" disabled={!!downloading || !!changing}
                        title="Delete visit and PDF" aria-label={"Delete visit and PDF for " + v.patient_name}
                        onClick={() => { setMessage(""); setActionError(""); setSelected(v); }}>
                        <Trash2 /><span>Delete</span>
                      </button>}
                    </>}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {selected && <ConfirmRemoval visit={selected} local={local} onClose={closeDialog}
        onConfirm={() => changeVisibility(selected)} busy={!!changing} error={actionError} />}
    </>
  );
}

export default function Visits({ onHistory, onChange }) {
  const recent = !!onHistory;
  const [search, setSearch] = useState("");
  const [date, setDate] = useState("");
  const [trash, setTrash] = useState(false);
  const [hidden, setHidden] = useState(() => sessionStorage.hideRecent === "yes");
  function toggle() {
    sessionStorage.hideRecent = hidden ? "no" : "yes";
    setHidden(!hidden);
  }
  function reset() { setSearch(""); setDate(""); }

  return (
    <>
      {!recent && <PageTitle action={
        <button className="secondary trash-switch" onClick={() => { reset(); setTrash(!trash); }}>
          {trash ? <><ArrowLeft />History</> : <><Trash2 />Trash</>}
        </button>
      }>{trash ? "Trash" : "Visit history"}</PageTitle>}
      <section className="panel visits">
        {recent ? (
          <PanelTitle icon={History} action={
            <div className="row-actions">
              <button className="icon-button" aria-label={hidden ? "Show recent visits" : "Hide recent visits"}
                title={hidden ? "Show recent visits" : "Hide recent visits"} onClick={toggle}>
                {hidden ? <Eye /> : <EyeOff />}
              </button>
              <button className="text-button" onClick={onHistory}>View all <ArrowRight /></button>
            </div>
          }>Recent visits</PanelTitle>
        ) : (
          <div className="filters">
            <div className="search">
              <Search />
              <input type="search" aria-label="Search visits" placeholder="Patient or diagnosis"
                value={search} onChange={e => setSearch(e.target.value)} />
            </div>
            <input type="date" aria-label="Visit date" value={date} onChange={e => setDate(e.target.value)} />
            {(search || date) && <button className="text-button" onClick={reset}><X /> Clear</button>}
          </div>
        )}
        {(!recent || !hidden) && <VisitList key={trash} recent={recent} search={search} date={date}
          reset={reset} trash={trash} onChange={onChange} />}
      </section>
    </>
  );
}
