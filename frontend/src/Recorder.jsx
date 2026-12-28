import { useEffect, useRef, useState } from "react";
import {
  AudioLines, ChevronDown, CircleDot, LoaderCircle, Mic, Pause, Play, Square,
} from "lucide-react";

// Reuse one set of curves. Only their height changes as the microphone level changes.
const curves = Array.from({ length: 32 }, (_, i) => {
  const t = i / 31;
  const points = [];
  for (let x = 0; x <= 600; x += 3) {
    const envelope = 0.2 + 0.8 * Math.sin(x * Math.PI / 300) ** 2;
    const wave = 43 * Math.sin(x / 38 + t * 2.8)
      + 23 * Math.cos(x / 23 - t * 1.4) + 15 * Math.cos(x / 11 + t * 1.8);
    points.push(x + "," + (envelope * wave).toFixed(2));
  }
  return <polyline key={i} points={points.join(" ")} stroke={i % 9 ? "#33ebc8" : "#81ffde"}
    strokeOpacity={i % 9 ? .26 : .6} strokeWidth={i % 9 ? .85 : 1.2} />;
});

function Waveform({ stream }) {
  const mesh = useRef(null);
  useEffect(() => {
    if (!stream || !window.AudioContext || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const group = mesh.current;
    let audio, frame;
    try {
      audio = new AudioContext();
      const analyser = audio.createAnalyser();
      analyser.fftSize = 512;
      const samples = new Uint8Array(analyser.fftSize);
      audio.createMediaStreamSource(stream).connect(analyser);
      let amplitude = 1;
      function meter() {
        analyser.getByteTimeDomainData(samples);
        let peak = 0;
        for (const sample of samples) peak = Math.max(peak, Math.abs(sample - 128));
        amplitude = amplitude * .7 + Math.min(1.1, .18 + peak / 32) * .3;
        group.setAttribute("transform", "scale(1 " + amplitude.toFixed(3) + ")");
        frame = requestAnimationFrame(meter);
      }
      meter();
    } catch {
      // Allow recording even if the browser doesn't support a live meter.
      audio?.close();
      return;
    }
    return () => {
      cancelAnimationFrame(frame);
      group.removeAttribute("transform");
      audio.close();
    };
  }, [stream]);

  return (
    <svg className="sound-wave" viewBox="0 -90 600 180" preserveAspectRatio="none" fill="none" aria-hidden="true">
      <g ref={mesh}>{curves}</g>
    </svg>
  );
}

function Microphone({ device, onDevice, disabled }) {
  const [devices, setDevices] = useState([]);
  useEffect(() => {
    const media = navigator.mediaDevices;
    if (!media?.enumerateDevices) return;
    async function refresh() {
      try {
        const all = await media.enumerateDevices();
        setDevices(all.filter(d => d.kind === "audioinput" && d.deviceId && d.deviceId !== "default"));
      } catch { setDevices([]); }
    }
    refresh();
    media.addEventListener("devicechange", refresh);
    return () => media.removeEventListener("devicechange", refresh);
  }, []);

  return (
    <div className="mic-source">
      <Mic />
      {devices.length ? <>
        <select aria-label="Microphone" disabled={disabled} value={device} onChange={e => onDevice(e.target.value)}>
          <option value="">Default microphone</option>
          {devices.map((d, i) => <option key={d.deviceId} value={d.deviceId}>{d.label || "Microphone " + (i + 1)}</option>)}
        </select>
        <ChevronDown />
      </> : <span>Default microphone</span>}
    </div>
  );
}

export function duration(seconds) {
  return [Math.floor(seconds / 60), seconds % 60].map(n => String(n).padStart(2, "0")).join(":");
}

export default function Recorder({ recorder, elapsed, device, onDevice, togglePause, stop, stage }) {
  const paused = stage === "paused";
  const recording = stage === "recording";
  const working = stage === "processing" || stage === "requesting";
  const status = { idle: "Standby", paused: "Paused", recording: "Recording", requesting: "Connecting", processing: "Processing" };
  return (
    <section className={"recorder " + stage} aria-label="Consultation recorder">
      <header className="panel-head">
        <h2><AudioLines />Voice recorder</h2>
        <span className="status" role="status">{status[stage]}</span>
      </header>
      <div className="wave">
        <Waveform stream={recording ? recorder?.stream : null} />
        <span className="mic-orb">
          {working ? <LoaderCircle className="spin" /> : paused ? <Pause /> : <Mic />}
        </span>
      </div>
      <div className="elapsed" role="timer">{duration(elapsed)}</div>
      <Microphone device={device} onDevice={onDevice} disabled={stage !== "idle"} />
      <div className="recorder-controls">
        {recording || paused ? <>
          <button type="button" className="pause" onClick={togglePause}>
            {paused ? <><Play /> Resume</> : <><Pause /> Pause</>}
          </button>
          <button type="button" className="stop" onClick={stop}><Square fill="currentColor" /> Stop recording</button>
        </> : (
          <button className="start" type="submit" disabled={working}>
            {working ? <><LoaderCircle className="spin" />{stage === "processing" ? "Creating draft…" : "Waiting for microphone…"}</>
              : <><CircleDot /> Start recording</>}
          </button>
        )}
      </div>
    </section>
  );
}
