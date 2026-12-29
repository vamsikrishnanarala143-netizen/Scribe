import { useEffect, useRef, useState } from "react";
import { RotateCcw, UserRound } from "lucide-react";
import { api } from "./api";
import Recorder from "./Recorder";
import Review from "./Review";
import Visits from "./Visits";
import { Notice, PageTitle, PanelTitle } from "./Workspace";

const blank = { name: "", age: "", sex: "", allergies: "" };
const release = stream => stream?.getTracks().forEach(track => track.stop());

export default function Scribe({ active, onRecording, onHistory, trashed }) {
  const [patient, setPatient] = useState(blank);
  const [consent, setConsent] = useState(false);
  const [device, setDevice] = useState("");
  const [stage, setStage] = useState("idle");
  const [error, setError] = useState("");
  const [elapsed, setElapsed] = useState(0);
  const [result, setResult] = useState(null);
  const recorder = useRef(null);
  const mounted = useRef(true);
  const startedAt = useRef(0);
  const recordedMs = useRef(0);
  const recording = stage === "recording" || stage === "paused";

  useEffect(() => { onRecording(recording); }, [recording, onRecording]);
  useEffect(() => {
    if (stage !== "recording") return;
    const id = setInterval(() => {
      setElapsed(Math.floor((recordedMs.current + performance.now() - startedAt.current) / 1000));
    }, 250);
    return () => clearInterval(id);
  }, [stage]);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      const r = recorder.current;
      if (!r) return;
      r.onstop = r.onerror = null;
      if (r.state !== "inactive") r.stop();
      release(r.stream);
    };
  }, []);

  function reset() {
    setStage("idle");
    setResult(null);
    setPatient(blank);
    setConsent(false);
    setElapsed(0);
    setError("");
    window.scrollTo(0, 0);
  }

  async function transcribe(r, chunks) {
    release(r.stream);
    recorder.current = null;
    setStage("processing");
    try {
      const form = new FormData();
      form.append("audio", new Blob(chunks, { type: r.mimeType }), "visit");
      form.append("consent", "true");
      setResult(await api("/transcribe", { method: "POST", body: form }));
      setStage("review");
    } catch (err) {
      setStage("idle");
      setElapsed(0);
      setError(err.message);
    }
  }

  async function start(e) {
    e.preventDefault();
    if (stage !== "idle" || !consent) return;
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
      setError("This browser cannot record audio. Use a browser with microphone support over HTTPS.");
      return;
    }
    setError("");
    setStage("requesting");
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: device ? { deviceId: device } : true });
      if (!mounted.current) { release(stream); return; }
      const r = new MediaRecorder(stream);
      const chunks = [];
      r.ondataavailable = event => chunks.push(event.data);
      r.onstop = () => transcribe(r, chunks);
      r.onerror = () => {
        r.onstop = null;
        release(stream);
        recorder.current = null;
        setStage("idle");
        setElapsed(0);
        setError("Recording was interrupted. Check your microphone and try again.");
      };
      r.start();
      recorder.current = r;
      recordedMs.current = 0;
      startedAt.current = performance.now();
      setStage("recording");
    } catch (err) {
      release(stream);
      setStage("idle");
      setError(err.name === "NotAllowedError" ? "Allow microphone access in your browser to start recording."
        : "Couldn’t open the microphone. Check your audio input and try again.");
    }
  }

  function togglePause() {
    const r = recorder.current;
    if (r.state === "recording") {
      r.pause();
      recordedMs.current += performance.now() - startedAt.current;
      setElapsed(Math.floor(recordedMs.current / 1000));
      setStage("paused");
    } else if (r.state === "paused") {
      r.resume();
      startedAt.current = performance.now();
      setStage("recording");
    }
  }

  function stop() {
    const r = recorder.current;
    if (r.state === "inactive") return;
    if (r.state === "recording") recordedMs.current += performance.now() - startedAt.current;
    setElapsed(Math.floor(recordedMs.current / 1000));
    setStage("processing");
    r.stop();
  }

  function update(e) {
    setPatient({ ...patient, [e.target.name]: e.target.value });
  }

  if (result) return (
    <Review patient={{ ...patient, name: patient.name.trim(), sex: patient.sex || "Not specified" }}
      result={result} seconds={elapsed} onNew={reset} trashed={trashed} />
  );

  return (
    <>
      <PageTitle>{recording ? "Consultation in progress" : stage === "processing" ? "Preparing your draft" : "New consultation"}</PageTitle>
      <form className="consultation" onSubmit={start}>
        <fieldset className="panel patient" disabled={stage !== "idle"} aria-label="Patient details">
          <PanelTitle icon={UserRound} action={
            <button type="button" className="text-button clear" onClick={reset}
              disabled={!consent && !Object.values(patient).some(Boolean)}><RotateCcw /> Clear</button>
          }>Patient details</PanelTitle>
          <label>Patient name <span className="required">*</span>
            <input name="name" autoComplete="off" value={patient.name} onChange={update} placeholder="Enter full name"
              required pattern=".*\S.*" title="Enter the patient's name" />
          </label>
          <div className="demographics">
            <label>Age <span className="required">*</span>
              <span className="age-field">
                <input name="age" type="number" inputMode="numeric" min="0" required value={patient.age}
                  onChange={update} placeholder="Age" />
                <span>years</span>
              </span>
            </label>
            <fieldset className="sex-options">
              <legend>Sex</legend>
              <div>
                {["Female", "Male", "Other"].map(value => (
                  <label key={value}>
                    <input type="radio" name="sex" value={value} checked={patient.sex === value} onChange={update} />
                    <span>{value}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          </div>
          <label>Allergies <span className="optional">(optional)</span>
            <input name="allergies" autoComplete="off" value={patient.allergies} onChange={update} placeholder="List known allergies" />
          </label>
          <label className="check-row">
            <input type="checkbox" checked={consent} required onChange={e => setConsent(e.target.checked)} />
            Patient consented to recording
          </label>
        </fieldset>
        <Recorder recorder={recorder.current} elapsed={elapsed} device={device} onDevice={setDevice}
          togglePause={togglePause} stop={stop} stage={stage} />
      </form>
      <Notice message={error} />
      {active && stage === "idle" && <Visits onHistory={onHistory} />}
    </>
  );
}
