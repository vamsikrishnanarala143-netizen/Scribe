import { useState } from "react";
import { ArrowRight, ClipboardList, Download, Eye, EyeOff, History, LoaderCircle, Search, X } from "lucide-react";
import { downloadPdf } from "./api";
import { initials, Loading, Notice, PageTitle, PanelTitle, useResource } from "./Workspace";

const visitDate = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" });

function VisitList({ recent, search, date, reset }) {
  const filters = new URLSearchParams({ q: search, date });
  const { data, error, loading, retry } = useResource("/visits?" + filters, search ? 250 : 0);
  const [downloading, setDownloading] = useState("");
  const [pdfError, setPdfError] = useState("");
  const filtered = search || date;

  async function download(id) {
    setDownloading(id);
    setPdfError("");
    try { await downloadPdf(id); }
    catch (e) { setPdfError(e.message); }
    finally { setDownloading(""); }
  }

  if (loading) return <Loading>Loading visits…</Loading>;
  if (error) return <Notice message={error} retry={retry} />;
  if (!data.length) return (
    <div className="empty">
      <span className="empty-art">{filtered ? <Search /> : <ClipboardList />}</span>
      <div>
        <h3>{filtered ? "No matching visits" : "No visits yet"}</h3>
        <p>{filtered ? "Try another name, diagnosis or date." : "Approved consultations will appear here."}</p>
      </div>
      {filtered && <button className="text-button" onClick={reset}>Clear filters</button>}
    </div>
  );

  return (
    <>
      <Notice message={pdfError} />
      <table className="visits-table" aria-label={recent ? "Recent visits" : "Saved visits"}>
        <thead><tr><th>Patient</th><th>Diagnosis</th><th>Visit date</th><th>Report</th></tr></thead>
        <tbody>
          {(recent ? data.slice(0, 3) : data).map(v => (
            <tr key={v.id}>
              <td><div className="patient-name"><span className="avatar">{initials(v.patient_name)}</span>{v.patient_name}</div></td>
              <td>{v.diagnosis || "Not mentioned"}</td>
              <td><time dateTime={v.visit_date}>{visitDate.format(new Date(v.visit_date + "T00:00:00"))}</time></td>
              <td>
                <button className="pdf-button" disabled={!!downloading} onClick={() => download(v.id)}
                  aria-label={"Download PDF for " + v.patient_name}>
                  {downloading === v.id ? <LoaderCircle className="spin" /> : <Download />}PDF
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

export default function Visits({ onHistory }) {
  const recent = !!onHistory;
  const [search, setSearch] = useState("");
  const [date, setDate] = useState("");
  const [hidden, setHidden] = useState(() => sessionStorage.hideRecent === "yes");
  function toggle() {
    sessionStorage.hideRecent = hidden ? "no" : "yes";
    setHidden(!hidden);
  }
  function reset() { setSearch(""); setDate(""); }

  return (
    <>
      {!recent && <PageTitle>Visit history</PageTitle>}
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
        {(!recent || !hidden) && <VisitList recent={recent} search={search} date={date} reset={reset} />}
      </section>
    </>
  );
}
