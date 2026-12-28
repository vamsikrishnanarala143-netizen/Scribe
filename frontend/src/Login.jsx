import { useState } from "react";
import { ArrowRight, CircleAlert, Eye, EyeOff, LoaderCircle, LockKeyhole, ShieldCheck, Stethoscope } from "lucide-react";
import { api } from "./api";
import mark from "./clinic.svg";
import "./login.css";

export default function Login({ onDone }) {
  const [visible, setVisible] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function submit(event) {
    event.preventDefault();
    if (pending) return;
    const body = Object.fromEntries(new FormData(event.currentTarget));
    setError("");
    setPending(true);
    try {
      const { token } = await api("/login", { method: "POST", body });
      sessionStorage.token = token;
      onDone();
    } catch (err) {
      setError(err instanceof TypeError ? "Couldn’t reach the server. Please try again." : err.message);
      setPending(false);
    }
  }

  return (
    <main className="login-page">
      <section className="login-card" aria-labelledby="login-title">
        <header>
          <div className="login-brand">
            <img src={mark} width="42" height="42" alt="" />
            <span>Clinic <strong>Scribe</strong></span>
          </div>
          <h1 id="login-title">Doctor login</h1>
          <p>Sign in to your clinical workspace</p>
        </header>

        <form onSubmit={submit} onInput={() => setError("")}>
          <div>
            <label htmlFor="doctor-username">Doctor username</label>
            <div className="login-field">
              <Stethoscope aria-hidden="true" />
              <input id="doctor-username" name="username" type="text" autoComplete="username"
                placeholder="Enter your username" autoCapitalize="none" spellCheck={false} required readOnly={pending} />
            </div>
          </div>

          <div>
            <label htmlFor="doctor-password">Doctor password</label>
            <div className="login-field">
              <LockKeyhole aria-hidden="true" />
              <input id="doctor-password" name="password" type={visible ? "text" : "password"}
                placeholder="Enter your password" autoComplete="current-password" autoCapitalize="none"
                spellCheck={false} required readOnly={pending} />
              <button className="login-reveal" type="button" onClick={() => setVisible(!visible)}
                aria-label={visible ? "Hide password" : "Show password"} aria-controls="doctor-password">
                {visible ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
              </button>
            </div>
          </div>

          {error && <p className="login-error" role="alert"><CircleAlert aria-hidden="true" />{error}</p>}
          <button className="login-submit" type="submit" disabled={pending} aria-live="polite">
            {pending
              ? <><LoaderCircle className="login-spinner" aria-hidden="true" /> Signing in…</>
              : <>Sign in <ArrowRight aria-hidden="true" /></>}
          </button>
        </form>

        <p className="login-notice">
          <ShieldCheck aria-hidden="true" />
          Use fictional patient details and recordings only.
        </p>
      </section>
    </main>
  );
}
