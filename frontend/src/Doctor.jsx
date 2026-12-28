import { useState } from "react";
import { Building2, Check, FileText, Save, Stethoscope } from "lucide-react";
import { api } from "./api";
import { Loading, Notice, PageTitle, PanelTitle } from "./Workspace";

function DoctorForm({ profile }) {
  const [details, setDetails] = useState(profile.data);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");

  async function save(e) {
    e.preventDefault();
    setSaving(true);
    setSaved(false);
    setError("");
    try {
      profile.update(await api("/doctor", { method: "PUT", body: details }));
      setSaved(true);
    } catch (err) { setError(err.message); }
    finally { setSaving(false); }
  }

  function field(key, label, placeholder, wide = false) {
    return (
      <label className={wide ? "wide" : ""}>
        {label}
        <input type={key === "phone" ? "tel" : "text"} value={details[key] || ""} placeholder={placeholder}
          onChange={e => { setDetails({ ...details, [key]: e.target.value }); setSaved(false); }} />
      </label>
    );
  }

  return (
    <div className="profile-layout">
      <form className="panel doctor-form" onSubmit={save}>
        <PanelTitle icon={Stethoscope}>Professional details</PanelTitle>
        <fieldset className="fields" disabled={saving}>
          {field("name", "Doctor name", "Full name including title", true)}
          {field("qualification", "Qualifications", "Degrees and specialty")}
          {field("registration", "Registration number", "Registration ID")}
        </fieldset>
        <PanelTitle icon={Building2}>Clinic information</PanelTitle>
        <fieldset className="fields" disabled={saving}>
          {field("clinic", "Clinic name", "Name of practice", true)}
          {field("address", "Clinic address", "Street, city and postal code", true)}
          {field("phone", "Phone number", "Contact number")}
          {field("timings", "Consultation hours", "Days and times")}
        </fieldset>
        <Notice message={error} />
        <div className="row-actions">
          <button className="primary" disabled={saving}><Save />{saving ? "Saving…" : "Save profile"}</button>
          {saved && <span className="success" role="status"><Check /> Profile saved</span>}
        </div>
      </form>
      <aside className="panel profile-preview">
        <PanelTitle icon={FileText}>PDF header preview</PanelTitle>
        <div className="paper">
          <strong>{details.clinic || "Clinic"}</strong>
          <span>{[details.name, details.qualification].filter(Boolean).join(", ") || "Doctor name"}</span>
          {details.registration && <span>Reg. No. {details.registration}</span>}
          <small>{[details.address, details.phone, details.timings].filter(Boolean).join(" · ")}</small>
          <div className="paper-lines" aria-hidden="true" />
        </div>
        <p>Your saved profile appears on future visit PDFs. Previous visits keep their original details.</p>
      </aside>
    </div>
  );
}

export default function Doctor({ profile }) {
  return (
    <>
      <PageTitle>Doctor profile</PageTitle>
      {profile.loading ? <Loading>Loading profile…</Loading> : profile.error
        ? <Notice message={profile.error} retry={profile.retry} />
        : <DoctorForm profile={profile} />}
    </>
  );
}
