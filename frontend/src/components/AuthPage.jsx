import { useState } from "react";
import { useAuth } from "../auth/useAuth";

export default function AuthPage({ mode, navigate, returnTo }) {
  const signup = mode === "signup";
  const { login, register } = useAuth();
  const [values, setValues] = useState({ name: "", email: "", password: "", collegeYear: "" });
  const [errors, setErrors] = useState({});
  const [showPassword, setShowPassword] = useState(false);
  const [saving, setSaving] = useState(false);

  function update(event) { setValues({ ...values, [event.target.name]: event.target.value }); setErrors({ ...errors, [event.target.name]: "", form: "" }); }
  async function submit(event) {
    event.preventDefault();
    const next = {};
    if (signup && !values.name.trim()) next.name = "Enter your full name.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email)) next.email = "Enter a valid email address.";
    if (signup && (values.password.length < 8 || !/[A-Za-z]/.test(values.password) || !/[0-9]/.test(values.password))) next.password = "Use 8+ characters with at least one letter and one number.";
    if (!signup && !values.password) next.password = "Enter your password.";
    if (Object.keys(next).length) { setErrors(next); return; }
    setSaving(true);
    try {
      if (signup) { await register({ name: values.name, email: values.email, password: values.password, ...(values.collegeYear ? { collegeYear: values.collegeYear } : {}) }); navigate("/login", { replace: true, message: "Account created. You can now log in." }); }
      else { await login(values.email, values.password); navigate(returnTo || "/profile", { replace: true }); }
    } catch (error) { setErrors(error.field ? { [error.field]: error.message } : { form: error.message }); }
    finally { setSaving(false); }
  }

  return <main className="auth-page"><form className="auth-card" onSubmit={submit} noValidate>
    <div className="auth-brand"><span className="brand-mark" aria-hidden="true">✣</span> HackMatch</div>
    <h1>{signup ? "Create your account" : "Welcome back"}</h1>
    <p className="auth-intro">{signup ? "Join students building great hackathon teams." : "Log in to continue to your profile."}</p>
    {signup && <label className="auth-field">Full name<input name="name" autoComplete="name" value={values.name} onChange={update} aria-invalid={Boolean(errors.name)} />{errors.name && <small>{errors.name}</small>}</label>}
    <label className="auth-field">Email address<input name="email" type="email" autoComplete="email" value={values.email} onChange={update} aria-invalid={Boolean(errors.email)} />{errors.email && <small>{errors.email}</small>}</label>
    {signup && <label className="auth-field">College year <span className="optional">(optional)</span><select name="collegeYear" value={values.collegeYear} onChange={update}><option value="">Choose year</option>{[1,2,3,4,5,6,7,8].map((year) => <option key={year} value={year}>{year}{year === 1 ? "st" : year === 2 ? "nd" : year === 3 ? "rd" : "th"} year</option>)}</select>{errors.collegeYear && <small>{errors.collegeYear}</small>}</label>}
    <label className="auth-field">Password<div className="password-wrap"><input name="password" type={showPassword ? "text" : "password"} autoComplete={signup ? "new-password" : "current-password"} value={values.password} onChange={update} aria-invalid={Boolean(errors.password)} /><button type="button" className="show-password" onClick={() => setShowPassword(!showPassword)} aria-label={showPassword ? "Hide password" : "Show password"}>{showPassword ? "Hide" : "Show"}</button></div>{errors.password && <small>{errors.password}</small>}</label>
    {errors.form && <p className="auth-error" role="alert">{errors.form}</p>}
    <button className="btn btn-primary auth-submit" type="submit" disabled={saving}>{saving ? "Please wait…" : signup ? "Create account" : "Log in"}</button>
    <p className="auth-switch">{signup ? "Already have an account?" : "New to HackMatch?"} <button type="button" onClick={() => navigate(signup ? "/login" : "/signup")}>{signup ? "Log in" : "Sign up"}</button></p>
  </form></main>;
}
