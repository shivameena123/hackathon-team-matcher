import { useCallback, useEffect, useRef, useState } from "react";
import { apiRequest } from "../auth/api";
import "./taskBoard.css";

const columns = [
  { id: "todo", label: "To do" },
  { id: "doing", label: "Doing" },
  { id: "done", label: "Done" },
];
const startOfToday = () => { const today = new Date(); today.setHours(0, 0, 0, 0); return today; };
const localDateInput = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
const storedDateInput = (value) => value ? String(value).slice(0, 10) : "";
const dateText = (value) => value ? new Date(`${storedDateInput(value)}T12:00:00`).toLocaleDateString() : "";

function TaskDialog({ task, members, user, isLeader, onClose, onSave, saving, error }) {
  const [title, setTitle] = useState(task?.title || "");
  const [description, setDescription] = useState(task?.description || "");
  const [assigneeId, setAssigneeId] = useState(task?.assignee?.id || "");
  const [dueDate, setDueDate] = useState(storedDateInput(task?.dueDate));
  const dialogRef = useRef(null);
  const titleRef = useRef(null);
  useEffect(() => {
    titleRef.current?.focus();
    const onKeyDown = (event) => {
      if (event.key === "Escape") { event.preventDefault(); onClose(); return; }
      if (event.key !== "Tab" || !dialogRef.current) return;
      const targets = [...dialogRef.current.querySelectorAll("button:not(:disabled), input:not(:disabled), textarea:not(:disabled), select:not(:disabled)")];
      if (!targets.length) return;
      if (event.shiftKey && document.activeElement === targets[0]) { event.preventDefault(); targets.at(-1)?.focus(); }
      else if (!event.shiftKey && document.activeElement === targets.at(-1)) { event.preventDefault(); targets[0]?.focus(); }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  function submit(event) {
    event.preventDefault();
    onSave({ title, description, ...(isLeader || !task ? { assigneeId: assigneeId || null } : {}), dueDate: dueDate || null });
  }
  const selectableMembers = isLeader ? members : members.filter((member) => member.id === user.id);
  return <div className="task-dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <form className="task-dialog" role="dialog" aria-modal="true" aria-labelledby="task-dialog-title" ref={dialogRef} onSubmit={submit}>
      <header className="task-dialog-header"><div><p className="hackathon-eyebrow">TEAM TASK BOARD</p><h2 id="task-dialog-title">{task ? "Edit task" : "Add task"}</h2></div><button type="button" className="candidate-preview-close" aria-label="Close task form" onClick={onClose}>×</button></header>
      <label>Task title<input ref={titleRef} value={title} onChange={(event) => setTitle(event.target.value)} maxLength="100" required /></label>
      <label>Description<textarea value={description} onChange={(event) => setDescription(event.target.value)} maxLength="300" rows="3" /><small className="task-dialog-counter">{description.length}/300</small></label>
      {(isLeader || !task) ? <label>Assignee<select value={assigneeId} onChange={(event) => setAssigneeId(event.target.value)}><option value="">Unassigned</option>{selectableMembers.map((member) => <option key={member.id} value={member.id}>{member.fullName}{member.id === user.id ? " (you)" : ""}</option>)}</select></label> : <p className="task-dialog-current-assignee">Assignee: {task.assignee?.fullName || "Unassigned"}</p>}
      <label>Due date<input type="date" min={!task ? localDateInput(startOfToday()) : undefined} value={dueDate} onChange={(event) => setDueDate(event.target.value)} /></label>
      {error && <p className="task-dialog-error" role="alert">{error}</p>}
      <footer className="task-dialog-actions"><button type="button" className="hackathon-action secondary" onClick={onClose}>Cancel</button><button type="submit" className="hackathon-action primary" disabled={saving || !title.trim()}>{saving ? "Saving…" : task ? "Save changes" : "Add task"}</button></footer>
    </form>
  </div>;
}

function initials(name) { return String(name || "?").trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase()).join(""); }

function TaskCard({ task, user, isLeader, onStatus, onEdit, onDelete, busy }) {
  const canEdit = isLeader || task.createdBy?.id === user.id;
  const canChangeStatus = isLeader || !task.assignee || task.assignee.id === user.id;
  const overdue = task.dueDate && task.status !== "done" && new Date(`${storedDateInput(task.dueDate)}T00:00:00`) < startOfToday();
  return <article className="board-task-card">
    <div className="board-task-title-row"><h4>{task.title}</h4>{task.dueDate && <span className={`board-due-chip${overdue ? " overdue" : ""}`}>{overdue ? "Overdue · " : "Due · "}{dateText(task.dueDate)}</span>}</div>
    {task.description && <p className="board-task-description">{task.description}</p>}
    <div className="board-task-assignee"><span className="task-assignee-avatar" aria-hidden="true">{task.assignee ? initials(task.assignee.fullName) : "—"}</span><span>{task.assignee?.fullName || "Unassigned"}</span></div>
    <div className="board-task-actions">
      {canChangeStatus && task.status === "todo" && <button type="button" className="hackathon-action primary small" disabled={busy} onClick={() => onStatus(task, "doing")}>Start</button>}
      {canChangeStatus && task.status === "doing" && <><button type="button" className="hackathon-action secondary small" disabled={busy} onClick={() => onStatus(task, "todo")}>Move back</button><button type="button" className="hackathon-action primary small" disabled={busy} onClick={() => onStatus(task, "done")}>Mark done</button></>}
      {canChangeStatus && task.status === "done" && <button type="button" className="hackathon-action secondary small" disabled={busy} onClick={() => onStatus(task, "doing")}>Move back</button>}
      {canEdit && <button type="button" className="hackathon-action secondary small" disabled={busy} onClick={() => onEdit(task)}>Edit</button>}
      {canEdit && <button type="button" className="hackathon-action reject small" disabled={busy} onClick={() => onDelete(task)}>Delete</button>}
    </div>
  </article>;
}

export default function TaskBoard({ team, user, isLeader }) {
  const [tasks, setTasks] = useState(null);
  const [error, setError] = useState("");
  const [myTasksOnly, setMyTasksOnly] = useState(false);
  const [dialogTask, setDialogTask] = useState(undefined);
  const [dialogError, setDialogError] = useState("");
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState("");
  const load = useCallback(async () => {
    try { const result = await apiRequest(`/api/teams/${encodeURIComponent(team.id)}/tasks`); setTasks(result.items || []); setError(""); }
    catch (err) { setError(err.message || "Could not load this task board."); setTasks([]); }
  }, [team.id]);
  const closeDialog = useCallback(() => { setDialogTask(undefined); setDialogError(""); }, []);
  useEffect(() => { const timer = window.setTimeout(() => { void load(); }, 0); return () => window.clearTimeout(timer); }, [load]);

  async function saveTask(values) {
    setSaving(true); setDialogError("");
    try {
      const editing = Boolean(dialogTask?.id);
      await apiRequest(editing ? `/api/tasks/${encodeURIComponent(dialogTask.id)}` : `/api/teams/${encodeURIComponent(team.id)}/tasks`, { method: editing ? "PATCH" : "POST", body: JSON.stringify(values) });
      closeDialog(); await load();
    } catch (err) { setDialogError(err.message || "Could not save this task."); }
    finally { setSaving(false); }
  }
  async function changeStatus(task, status) {
    setBusyId(task.id); setError("");
    try { await apiRequest(`/api/tasks/${encodeURIComponent(task.id)}/status`, { method: "POST", body: JSON.stringify({ status }) }); if (status === "done") window.dispatchEvent(new CustomEvent("hackmatch:success-moment", { detail: "task-done" })); await load(); }
    catch (err) { setError(err.message || "Could not update this task."); }
    finally { setBusyId(""); }
  }
  async function deleteTask(task) {
    if (!window.confirm(`Delete “${task.title}”?`)) return;
    setBusyId(task.id); setError("");
    try { await apiRequest(`/api/tasks/${encodeURIComponent(task.id)}`, { method: "DELETE" }); await load(); }
    catch (err) { setError(err.message || "Could not delete this task."); }
    finally { setBusyId(""); }
  }
  const visibleTasks = (tasks || []).filter((task) => !myTasksOnly || task.assignee?.id === user.id);
  const doneCount = (tasks || []).filter((task) => task.status === "done").length;
  const members = [...(team.members || [])];
  if (team.leader && !members.some((member) => member.id === team.leader.id)) members.unshift(team.leader);
  const editTask = (task) => { setDialogError(""); setDialogTask(task); };

  return <section className="task-board-panel hackathon-card" aria-labelledby={`task-board-title-${team.id}`}>
    <div className="task-board-heading"><div><p className="hackathon-eyebrow">PLAN THE BUILD</p><h2 id={`task-board-title-${team.id}`}>Task board</h2></div><div className="task-board-heading-actions"><label className="task-my-toggle"><input type="checkbox" checked={myTasksOnly} onChange={(event) => setMyTasksOnly(event.target.checked)} /> My tasks</label><button type="button" className="hackathon-action primary" onClick={() => { setDialogError(""); setDialogTask(null); }}>＋ Add task</button></div></div>
    {tasks !== null && <div className="task-board-progress"><div className="task-progress-label"><strong>{doneCount} of {tasks.length} tasks done</strong><span>{tasks.length ? Math.round(doneCount / tasks.length * 100) : 0}%</span></div><div className="task-progress-track" role="progressbar" aria-label="Tasks completed" aria-valuemin="0" aria-valuemax={tasks.length} aria-valuenow={doneCount}><span style={{ width: `${tasks.length ? (doneCount / tasks.length) * 100 : 0}%` }} /></div></div>}
    {error && <div className="task-board-error" role="alert">{error}<button type="button" className="hackathon-action secondary small" onClick={load}>Retry</button></div>}
    {tasks === null ? <p className="task-board-state" role="status">Loading team tasks…</p> : !tasks.length ? <div className="task-board-empty"><h3>No tasks yet. Add the first one.</h3><p>Break your project into small steps your team can work on.</p></div> : !visibleTasks.length ? <div className="task-board-empty"><h3>No tasks assigned to you yet.</h3><p>Turn off “My tasks” to view the full team board.</p></div> : <div className="task-board-columns">{columns.map((column) => {
      const columnTasks = visibleTasks.filter((task) => task.status === column.id);
      return <section className={`task-board-column task-column-${column.id}`} key={column.id} aria-labelledby={`task-column-${team.id}-${column.id}`}><header><h3 id={`task-column-${team.id}-${column.id}`}>{column.label}</h3><span>{columnTasks.length}</span></header>{columnTasks.length ? <div className="task-column-list">{columnTasks.map((task) => <TaskCard key={task.id} task={task} user={user} isLeader={isLeader} busy={busyId === task.id} onStatus={changeStatus} onEdit={editTask} onDelete={deleteTask} />)}</div> : <p className="task-column-empty">No tasks here.</p>}</section>;
    })}</div>}
    {dialogTask !== undefined && <TaskDialog task={dialogTask} members={members} user={user} isLeader={isLeader} onClose={closeDialog} onSave={saveTask} saving={saving} error={dialogError} />}
  </section>;
}
