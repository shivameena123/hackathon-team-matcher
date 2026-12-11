import { useEffect, useState } from "react";
import { apiRequest } from "../auth/api";
import { useAuth } from "../auth/useAuth";
import { addUniqueSkill, normalizedSkillKey } from "../auth/profileSkills";
import "./hackathons.css";

const emptyForm = { title: "", organizerName: "", description: "", themes: [], requiredSkills: [], problemStatements: [], mode: "", location: "", city: "", state: "", country: "", startDate: "", endDate: "", registrationDeadline: "", teamSizeMin: "", teamSizeMax: "", registrationLink: "" };
const keyFor = (value, isSkill) => isSkill ? normalizedSkillKey(value) : value.trim().toLowerCase();

function ChipField({ label, value, onChange, error, className = "" }) {
  const [entry, setEntry] = useState("");
  const isSkill = label === "Required skills";
  const add = (raw = entry) => {
    const display = raw.trim().replace(/\s+/g, " ");
    if (isSkill) {
      const next = addUniqueSkill(value, display);
      if (next !== value) onChange(next);
    } else if (display && !value.some((item) => keyFor(item, false) === keyFor(display, false))) onChange([...value, display]);
    setEntry("");
  };
  return <div className={`hackathon-form-field ${className}`}>
    <label>{label}</label>
    <div className="hackathon-chip-entry"><input value={entry} onChange={(event) => setEntry(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); add(); } }} placeholder={`Type and press Enter`} aria-label={`Add ${label.toLowerCase()}`} /><button type="button" className="hackathon-action secondary small" onClick={() => add()} disabled={!entry.trim()}>Add</button></div>
    <div className="event-chips">{value.map((item) => <span className={`event-chip ${label === "Themes" ? "theme-chip" : "skill-chip"}`} key={`${keyFor(item, isSkill)}-${item}`}>{item}<button type="button" aria-label={`Remove ${item}`} onClick={() => onChange(value.filter((valueItem) => valueItem !== item))}>×</button></span>)}{!value.length && <span className="empty-chip-copy">No {label.toLowerCase()} added.</span>}</div>
    {className.includes("ai-missing") && <small className="ai-check-hint">Please check</small>}
    {error && <small className="form-field-error">{error}</small>}
  </div>;
}

function dateInput(value) { return value ? String(value).slice(0, 10) : ""; }

function ProblemStatementRow({ problem, index, update, remove }) {
  const [skillEntry, setSkillEntry] = useState("");
  const addSkill = () => {
    const suggestedSkills = addUniqueSkill(problem.suggestedSkills || [], skillEntry);
    update(index, { ...problem, suggestedSkills });
    setSkillEntry("");
  };
  return <article className="problem-statement-editor-card">
    <div className="problem-statement-editor-heading"><strong>Problem {index + 1}</strong><button type="button" className="hackathon-action reject small" onClick={() => remove(index)}>Remove</button></div>
    <label className="hackathon-form-field">Title<input required minLength="1" maxLength="120" value={problem.title} onChange={(event) => update(index, { ...problem, title: event.target.value })} placeholder="e.g. Improve public transport access" /></label>
    <label className="hackathon-form-field">Description<textarea rows="3" maxLength="1000" value={problem.description || ""} onChange={(event) => update(index, { ...problem, description: event.target.value })} placeholder="What challenge should teams solve?" /></label>
    <div className="hackathon-form-field"><label htmlFor={`problem-skills-${index}`}>Suggested skills <small>(optional, up to 10)</small></label><div className="hackathon-chip-entry"><input id={`problem-skills-${index}`} value={skillEntry} onChange={(event) => setSkillEntry(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); addSkill(); } }} placeholder="Type a skill and press Enter" /><button type="button" className="hackathon-action secondary small" onClick={addSkill} disabled={!skillEntry.trim() || (problem.suggestedSkills || []).length >= 10}>Add</button></div><div className="event-chips">{(problem.suggestedSkills || []).map((skill) => <span className="event-chip skill-chip" key={skill}>{skill}<button type="button" aria-label={`Remove ${skill}`} onClick={() => update(index, { ...problem, suggestedSkills: problem.suggestedSkills.filter((item) => item !== skill) })}>×</button></span>)}</div></div>
  </article>;
}

function ProblemStatementsEditor({ value, onChange, error }) {
  const update = (index, problem) => onChange(value.map((item, itemIndex) => itemIndex === index ? problem : item));
  const add = () => onChange([...value, { clientKey: `${Date.now()}-${Math.random()}`, title: "", description: "", suggestedSkills: [] }]);
  const remove = (index) => onChange(value.filter((_, itemIndex) => itemIndex !== index));
  return <section className="problem-statements-editor field-span" aria-labelledby="problem-statements-heading">
    <div className="problem-statements-editor-title"><div><h3 id="problem-statements-heading">Problem statements</h3><p>Add the separate challenges listed by this hackathon. Each team chooses one challenge; students can join only one team per hackathon.</p></div><button type="button" className="hackathon-action secondary small" onClick={add} disabled={value.length >= 20}>Add problem ({value.length}/20)</button></div>
    {error && <small className="form-field-error">{error}</small>}
    {value.length ? <div className="problem-statements-editor-list">{value.map((problem, index) => <ProblemStatementRow key={problem.id || problem.clientKey || index} problem={problem} index={index} update={update} remove={remove} />)}</div> : <p className="empty-chip-copy">No problem statements. Teams can still be created for the whole hackathon.</p>}
  </section>;
}

export default function HackathonFormPage({ navigate, editId = "" }) {
  const { user } = useAuth();
  const [form, setForm] = useState(emptyForm);
  const [sourceMode, setSourceMode] = useState("manual");
  const [emailText, setEmailText] = useState("");
  const [extracting, setExtracting] = useState(false);
  const [missingFields, setMissingFields] = useState([]);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(Boolean(editId));
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState("");
  const [pageError, setPageError] = useState("");

  useEffect(() => {
    if (!editId) return;
    let active = true;
    apiRequest(`/api/hackathons/${encodeURIComponent(editId)}`).then(({ hackathon }) => {
      if (!active) return;
      setForm({ ...emptyForm, ...hackathon, startDate: dateInput(hackathon.startDate), endDate: dateInput(hackathon.endDate), registrationDeadline: dateInput(hackathon.registrationDeadline), teamSizeMin: String(hackathon.teamSizeMin), teamSizeMax: String(hackathon.teamSizeMax), mode: hackathon.mode === "in-person" ? "offline" : hackathon.mode });
      setSourceMode(hackathon.source === "email" ? "email" : "manual");
    }).catch((error) => { if (active) setPageError(error.message || "Could not load this submission."); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [editId]);

  const change = (key, value) => {
    setForm((current) => ({ ...current, [key]: value }));
    setErrors((current) => ({ ...current, [key]: "" }));
    setMissingFields((current) => current.filter((field) => field !== key));
    setMessage("");
  };

  async function extractDetails() {
    setExtracting(true); setPageError(""); setErrors({}); setMissingFields([]);
    try {
      const { fields } = await apiRequest("/api/hackathons/extract", { method: "POST", body: JSON.stringify({ emailText }) });
      const next = { ...emptyForm };
      const missing = [];
      for (const field of Object.keys(emptyForm)) {
        const value = fields[field];
        if (value === null || value === undefined) { missing.push(field); continue; }
        if (field === "startDate" || field === "endDate" || field === "registrationDeadline") next[field] = dateInput(value);
        else if (field === "teamSizeMin" || field === "teamSizeMax") next[field] = String(value);
        else if (field === "themes" || field === "requiredSkills" || field === "problemStatements") next[field] = Array.isArray(value) ? value : [];
        else next[field] = value;
      }
      setForm(next); setMissingFields(missing); setMessage("Please check the details before submitting.");
    } catch (error) { setPageError(error.message || "Could not extract the details."); }
    finally { setExtracting(false); }
  }

  async function submit(event) {
    event.preventDefault(); setSaving(true); setErrors({}); setPageError(""); setMessage("");
    const payload = {
      ...form,
      teamSizeMin: form.teamSizeMin === "" ? "" : Number(form.teamSizeMin),
      teamSizeMax: form.teamSizeMax === "" ? "" : Number(form.teamSizeMax),
      ...(editId ? {} : { source: sourceMode, ...(sourceMode === "email" ? { originalEmailText: emailText } : {}) }),
    };
    try {
      if (editId) {
        await apiRequest(`/api/hackathons/${encodeURIComponent(editId)}`, { method: "PUT", body: JSON.stringify(payload) });
        navigate("/hackathons/mine", { message: "Your pending submission was updated." });
      } else {
        await apiRequest("/api/hackathons", { method: "POST", body: JSON.stringify(payload) });
        navigate("/hackathons/mine", { message: user?.role === "admin" ? "Published." : "Submitted! Your hackathon will appear after admin approval." });
      }
    } catch (error) {
      if (error.field) setErrors({ [error.field]: error.message });
      else setPageError(error.message || "Could not save the hackathon.");
    } finally { setSaving(false); }
  }

  if (loading) return <main className="hackathon-page"><p className="hackathon-state">Loading submission…</p></main>;
  if (pageError && editId && form === emptyForm) return <main className="hackathon-page"><p className="hackathon-error" role="alert">{pageError}</p></main>;
  return <main className="hackathon-page"><div className="hackathon-page-inner hackathon-form-page">
    <button type="button" className="hackathon-back" onClick={() => navigate("/hackathons/mine")}>← My Submissions</button>
    <div className="hackathon-page-title"><div><p className="hackathon-eyebrow">{editId ? "UPDATE A PENDING EVENT" : "ADD AN EVENT"}</p><h1>{editId ? "Edit Hackathon" : "Add a Hackathon"}</h1><p>Share accurate details so teams know what to expect.</p></div></div>
    {!editId && <div className="fill-switch" role="group" aria-label="Choose how to fill the form"><button type="button" className={sourceMode === "manual" ? "selected" : ""} aria-pressed={sourceMode === "manual"} onClick={() => setSourceMode("manual")}>Fill manually</button><button type="button" className={sourceMode === "email" ? "selected" : ""} aria-pressed={sourceMode === "email"} onClick={() => setSourceMode("email")}>Fill from email</button></div>}
    {!editId && sourceMode === "email" && <section className="email-extract-card"><label className="hackathon-form-field">Paste the hackathon email<textarea rows="6" maxLength={8000} value={emailText} onChange={(event) => setEmailText(event.target.value)} placeholder="Paste the email announcement here…" /></label><div className="email-extract-actions"><span>{emailText.length}/8000 characters</span><button className="hackathon-action primary" type="button" disabled={extracting || !emailText.trim()} onClick={extractDetails}>{extracting ? "Extracting…" : "Extract details"}</button></div></section>}
    {message && <p className="hackathon-success" role="status">{message}</p>}{pageError && <p className="hackathon-error" role="alert">{pageError}</p>}
    <form className="hackathon-form-card" onSubmit={submit} noValidate>
      <div className="hackathon-form-heading"><span className="profile-step">01</span><div><h2>Hackathon details</h2><p>The form is editable. Check every field before you send it.</p></div></div>
      <div className="hackathon-form-grid">
        <label className={`hackathon-form-field ${missingFields.includes("title") ? "ai-missing" : ""}`}>Title<input value={form.title} onChange={(event) => change("title", event.target.value)} maxLength={121} required />{missingFields.includes("title") && <small>Please check</small>}{errors.title && <small className="form-field-error">{errors.title}</small>}</label>
        <label className={`hackathon-form-field ${missingFields.includes("organizerName") ? "ai-missing" : ""}`}>Organizer name <span>(optional)</span><input value={form.organizerName} onChange={(event) => change("organizerName", event.target.value)} maxLength={121} />{missingFields.includes("organizerName") && <small>Please check</small>}{errors.organizerName && <small className="form-field-error">{errors.organizerName}</small>}</label>
        <label className={`hackathon-form-field field-span ${missingFields.includes("description") ? "ai-missing" : ""}`}>Description<textarea rows="4" value={form.description} onChange={(event) => change("description", event.target.value)} maxLength={2001} />{missingFields.includes("description") && <small>Please check</small>}{errors.description && <small className="form-field-error">{errors.description}</small>}</label>
        <ChipField label="Themes" value={form.themes} onChange={(value) => change("themes", value)} error={errors.themes} className={missingFields.includes("themes") ? "ai-missing" : ""} />
        <ChipField label="Required skills" value={form.requiredSkills} onChange={(value) => change("requiredSkills", value)} error={errors.requiredSkills} className={missingFields.includes("requiredSkills") ? "ai-missing" : ""} />
        <ProblemStatementsEditor value={form.problemStatements || []} onChange={(value) => change("problemStatements", value)} error={errors.problemStatements} />
        <label className={`hackathon-form-field ${missingFields.includes("mode") ? "ai-missing" : ""}`}>Mode<select value={form.mode} onChange={(event) => change("mode", event.target.value)} required><option value="">Choose mode</option><option value="online">Online</option><option value="offline">Offline</option><option value="hybrid">Hybrid</option></select>{missingFields.includes("mode") && <small>Please check</small>}{errors.mode && <small className="form-field-error">{errors.mode}</small>}</label>
        <label className={`hackathon-form-field ${missingFields.includes("location") ? "ai-missing" : ""}`}>Location {form.mode === "online" && <span>(not needed for online events)</span>}<input value={form.location} onChange={(event) => change("location", event.target.value)} maxLength={161} />{missingFields.includes("location") && <small>Please check</small>}{errors.location && <small className="form-field-error">{errors.location}</small>}</label>
        {form.mode !== "online" && <><label className="hackathon-form-field">City <span>(optional)</span><input maxLength={80} value={form.city} onChange={(event) => change("city", event.target.value)} placeholder="City" /></label><label className="hackathon-form-field">State <span>(optional)</span><input maxLength={80} value={form.state} onChange={(event) => change("state", event.target.value)} placeholder="State or region" /></label><label className="hackathon-form-field">Country <span>(optional)</span><input maxLength={80} value={form.country} onChange={(event) => change("country", event.target.value)} placeholder="Country" /></label></>}
        <label className={`hackathon-form-field ${missingFields.includes("startDate") ? "ai-missing" : ""}`}>Start date<input type="date" value={form.startDate} onChange={(event) => change("startDate", event.target.value)} required />{missingFields.includes("startDate") && <small>Please check</small>}{errors.startDate && <small className="form-field-error">{errors.startDate}</small>}</label>
        <label className={`hackathon-form-field ${missingFields.includes("endDate") ? "ai-missing" : ""}`}>End date<input type="date" value={form.endDate} onChange={(event) => change("endDate", event.target.value)} required />{missingFields.includes("endDate") && <small>Please check</small>}{errors.endDate && <small className="form-field-error">{errors.endDate}</small>}</label>
        <label className={`hackathon-form-field ${missingFields.includes("registrationDeadline") ? "ai-missing" : ""}`}>Registration deadline <span>(optional)</span><input type="date" value={form.registrationDeadline} onChange={(event) => change("registrationDeadline", event.target.value)} />{missingFields.includes("registrationDeadline") && <small>Please check</small>}{errors.registrationDeadline && <small className="form-field-error">{errors.registrationDeadline}</small>}</label>
        <label className={`hackathon-form-field ${missingFields.includes("teamSizeMin") ? "ai-missing" : ""}`}>Minimum team size<input type="number" min="1" value={form.teamSizeMin} onChange={(event) => change("teamSizeMin", event.target.value)} required />{missingFields.includes("teamSizeMin") && <small>Please check</small>}{errors.teamSizeMin && <small className="form-field-error">{errors.teamSizeMin}</small>}</label>
        <label className={`hackathon-form-field ${missingFields.includes("teamSizeMax") ? "ai-missing" : ""}`}>Maximum team size<input type="number" min="1" value={form.teamSizeMax} onChange={(event) => change("teamSizeMax", event.target.value)} required />{missingFields.includes("teamSizeMax") && <small>Please check</small>}{errors.teamSizeMax && <small className="form-field-error">{errors.teamSizeMax}</small>}</label>
        <label className={`hackathon-form-field field-span ${missingFields.includes("registrationLink") ? "ai-missing" : ""}`}>Official registration link<input type="url" value={form.registrationLink} onChange={(event) => change("registrationLink", event.target.value)} placeholder="https://…" />{missingFields.includes("registrationLink") && <small>Please check</small>}{errors.registrationLink && <small className="form-field-error">{errors.registrationLink}</small>}</label>
      </div>
      <div className="hackathon-form-submit"><span>{user?.role === "admin" ? "Your event will be published immediately." : "Student submissions are reviewed by an admin before they appear."}</span><button className="hackathon-action primary" type="submit" disabled={saving}>{saving ? "Saving…" : editId ? "Save changes" : user?.role === "admin" ? "Publish Hackathon" : "Submit Hackathon"}</button></div>
    </form>
  </div></main>;
}
