import { useCallback, useEffect, useState } from "react";
import { CalendarDays, CircleAlert, LoaderCircle, RotateCw } from "lucide-react";
import { api } from "./api";

const calendar = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" });

export function PageTitle({ children, action }) {
  return (
    <div className="page-title">
      <h1>{children}</h1>
      {action || <div className="today"><CalendarDays />{calendar.format(new Date())}</div>}
    </div>
  );
}

export function PanelTitle({ icon: Icon, children, action }) {
  return (
    <header className="panel-head">
      <h2><span className="panel-icon"><Icon /></span>{children}</h2>
      {action}
    </header>
  );
}

export function Notice({ message, retry }) {
  if (!message) return null;
  return (
    <div className="notice" role="alert">
      <CircleAlert /><span>{message}</span>
      {retry && <button type="button" className="text-button" onClick={retry}><RotateCw />Retry</button>}
    </div>
  );
}

export function Loading({ children }) {
  return <div className="loading" role="status"><LoaderCircle className="spin" />{children}</div>;
}

export function initials(name) {
  return name.trim().split(/\s+/).slice(0, 2).map(word => word[0]).join("").toUpperCase();
}

export function useResource(path, delay = 0) {
  const [state, setState] = useState({ loading: true });
  const [version, setVersion] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setState({ loading: true });
    const timer = setTimeout(() => {
      api(path, { signal: controller.signal })
        .then(data => setState({ data }))
        .catch(err => { if (!controller.signal.aborted) setState({ error: err.message }); });
    }, delay);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [path, delay, version]);
  const retry = useCallback(() => setVersion(v => v + 1), []);
  return { ...state, retry, update: data => setState({ data }) };
}
