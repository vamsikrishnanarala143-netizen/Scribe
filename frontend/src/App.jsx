import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { api, downloadPdf } from "./api";
import Scribe from "./Scribe";
import "./styles.css";

function Login({ onDone }) {
  const [f, setF] = useState({ username: "", password: "" });
  const [error, setError] = useState("");
  const submit = async (e) => {
    e.preventDefault();
    try { sessionStorage.token = (await api("/login", { method: "POST", body: f })).token; onDone(); }
    catch (err) { setError(err.message); }
  };
  return (
    <main><h1>Clinic Scribe</h1>
      <form onSubmit={submit}>
        {["username", "password"].map((k) => (
          <label key={k}>{k}<input type={k === "password" ? k : "text"} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} /></label>
        ))}
        <button>Log in</button>
      </form>
      <p>Demo only. Use fictional patient details and recordings.</p>
      {error && <p className="warn">{error}</p>}
    </main>
  );
}

function History() {
  const [q, setQ] = useState("");
  const [date, setDate] = useState("");
  const [rows, setRows] = useState([]);
  const [error, setError] = useState("");
  useEffect(() => {
    let live = true;
    api(`/visits?${new URLSearchParams({ q, date })}`)
      .then((r) => live && setRows(r)).catch((e) => live && setError(e.message));
    return () => { live = false; };
  }, [q, date]);
  return (
    <><h1>History</h1>
      <div className="row">
        <input placeholder="Patient name or diagnosis" value={q} onChange={(e) => setQ(e.target.value)} />
        <input type="date" aria-label="Visit date" value={date} onChange={(e) => setDate(e.target.value)} />
      </div>
      {error && <p className="warn">{error}</p>}
      {!rows.length && <p>No visits found.</p>}
      {rows.map((v) => (
        <div className="med" key={v.id}>
          <p><b>{v.patient_name}</b>, {v.visit_date}<br />{v.diagnosis}</p>
          <button onClick={() => downloadPdf(v.id).catch((e) => setError(e.message))}>Download PDF</button>
        </div>
      ))}
    </>
  );
}

function About() {
  const [d, setD] = useState(null);
  const [msg, setMsg] = useState("");
  useEffect(() => { api("/doctor").then(setD).catch((e) => setMsg(e.message)); }, []);
  if (!d) return <p>{msg || "Loading…"}</p>;
  return (
    <><h1>About Doctor</h1>
      {["name", "qualification", "registration", "clinic", "address", "phone", "timings"].map((k) => (
        <label key={k}>{k}<input value={d[k] || ""} onChange={(e) => { setD({ ...d, [k]: e.target.value }); setMsg(""); }} /></label>
      ))}
      <button onClick={() => api("/doctor", { method: "PUT", body: d }).then(() => setMsg("Saved")).catch((e) => setMsg(e.message))}>Save</button>
      <p role="status">{msg}</p>
    </>
  );
}

const PAGES = { Scribe, History, "About Doctor": About };
function App() {
  const [auth, setAuth] = useState(!!sessionStorage.token);
  const [page, setPage] = useState("Scribe");
  if (!auth) return <Login onDone={() => setAuth(true)} />;
  return (
    <div className="app">
      <nav>
        {Object.keys(PAGES).map((n) => <button key={n} className={n === page ? "on" : ""} onClick={() => setPage(n)}>{n}</button>)}
        <button onClick={() => { sessionStorage.clear(); setAuth(false); }}>Log out</button>
      </nav>
      {/* Scribe stays mounted so an unsaved draft survives page switches */}
      <main>
        <div hidden={page !== "Scribe"}><Scribe /></div>
        {page === "History" && <History />}
        {page === "About Doctor" && <About />}
      </main>
    </div>
  );
}
createRoot(document.getElementById("root")).render(<App />);
