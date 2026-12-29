import { useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { AudioLines, CircleHelp, History, LogOut, Mic, NotebookPen, Stethoscope, UserRound, X } from "lucide-react";
import mark from "./clinic.svg";
import "./styles.css";
import Login from "./Login";
import Scribe from "./Scribe";
import Visits from "./Visits";
import Doctor from "./Doctor";
import { initials, useResource } from "./Workspace";

const pages = [
  { id: "scribe", label: "Scribe", icon: AudioLines },
  { id: "history", label: "Visit history", icon: History },
  { id: "doctor", label: "Doctor profile", icon: Stethoscope },
];

function Guide({ dialog }) {
  return (
    <dialog ref={dialog} aria-labelledby="guide-title" className="guide"
      onClick={e => { if (e.target === dialog.current) dialog.current.close(); }}>
      <div>
        <header className="panel-head">
          <h2 id="guide-title">How to use Clinic Scribe</h2>
          <button className="icon-button" aria-label="Close guide" onClick={() => dialog.current.close()}><X /></button>
        </header>
        <h3><UserRound /> Enter patient details</h3>
        <p>Use fictional details and recordings only. Add a name and age, then confirm consent before recording.</p>
        <h3><Mic /> Record the consultation</h3>
        <p>Allow microphone access when prompted. Pause for interruptions. Stop to send audio for transcription and create a draft.</p>
        <h3><NotebookPen /> Review and save</h3>
        <p>Compare the draft with the transcript. Check medicines, doses and any flagged details. Approve the visit to save it and download the PDF.</p>
        <p className="guide-note">You can check your history or profile while reviewing a draft. Refreshing or signing out discards unsaved drafts.</p>
      </div>
    </dialog>
  );
}

function Workspace({ onLogout }) {
  const [page, setPage] = useState("scribe");
  const [recording, setRecording] = useState(false);
  const [trashed, setTrashed] = useState(new Set());
  const profile = useResource("/doctor");
  const guide = useRef(null);
  const doctor = profile.data?.name?.trim();

  function onVisitChange(id, removed) {
    setTrashed(previous => {
      const next = new Set(previous);
      if (removed) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  function navigate(next) {
    setPage(next);
    window.scrollTo(0, 0);
  }

  return (
    <div className="workspace">
      <header className="topbar">
        <div className="topbar-inner">
          <button className="brand" onClick={() => navigate("scribe")}>
            <img src={mark} width="38" height="38" alt="" />
            <span>Clinic <strong>Scribe</strong></span>
          </button>
          <nav aria-label="Workspace">
            {pages.map(({ id, label, icon: Icon }) => (
              <button key={id} aria-label={label} aria-current={page === id ? "page" : undefined} onClick={() => navigate(id)}>
                <Icon />{label}
                {id === "scribe" && recording && <span className="live-dot" aria-label="Recording session in progress" />}
              </button>
            ))}
          </nav>
          <div className="topbar-actions">
            <button className="icon-button" aria-label="How to use Clinic Scribe" title="How to use Clinic Scribe"
              onClick={() => guide.current.showModal()}><CircleHelp /></button>
            <button className="account" aria-label="Open doctor profile" onClick={() => navigate("doctor")}>
              <span className="avatar">{doctor ? initials(doctor.replace(/^dr\.?\s+/i, "")) : <UserRound />}</span>
              <span className="account-name">{doctor || "Doctor"}</span>
            </button>
            <button className="icon-button" aria-label="Log out" title="Log out" onClick={onLogout}><LogOut /></button>
          </div>
        </div>
      </header>
      <main className="workspace-main">
        {/* Keep the active recorder and draft when visiting other pages. */}
        <div hidden={page !== "scribe"}>
          <Scribe active={page === "scribe"} onRecording={setRecording} onHistory={() => navigate("history")}
            trashed={trashed} />
        </div>
        {page === "history" && <Visits onChange={onVisitChange} />}
        {page === "doctor" && <Doctor profile={profile} />}
      </main>
      <Guide dialog={guide} />
    </div>
  );
}

function App() {
  const [auth, setAuth] = useState(!!sessionStorage.token);
  function logOut() {
    sessionStorage.removeItem("token");
    setAuth(false);
  }
  return auth ? <Workspace onLogout={logOut} /> : <Login onDone={() => setAuth(true)} />;
}

createRoot(document.getElementById("root")).render(<App />);
