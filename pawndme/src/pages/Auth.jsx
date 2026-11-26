import { useState } from "react";
import { ActionForm, Field } from "../components/PageControls";
import { api } from "../services/api";

const titles = {
  "/login": "Log In",
  "/register": "Sign Up",
  "/forgot-password": "Forgot Password",
  "/reset-password": "Reset Password",
  "/password-updated": "Password updated successfully",
};

export function isAuthPage(path) {
  return Object.hasOwn(titles, path);
}

export default function Auth({ path, query, onLogin }) {
  const [role, setRole] = useState(() => new URLSearchParams(query).get("role") === "shelter_staff" ? "shelter_staff" : "");
  const [details, setDetails] = useState(null);
  const [showPassword, setShowPassword] = useState(false);
  const [message, setMessage] = useState("");
  const params = new URLSearchParams(query);
  const register = path === "/register";
  const forgot = path === "/forgot-password";
  const reset = path === "/reset-password";
  const login = path === "/login";
  const loginLink = "#/login" + (params.has("next") ? `?${new URLSearchParams({ next: params.get("next") })}` : "");

  async function submit(data) {
    const body = { ...details, ...Object.fromEntries(data) };
    if (((register && !details) || reset) && body.password !== body.confirm_password) {
      throw new Error("Passwords do not match.");
    }
    delete body.confirm_password;
    if (register) body.account_type = role;
    if (register && role === "shelter_staff" && !details) {
      setDetails(body);
      setShowPassword(false);
      return;
    }
    if (reset) {
      body.uid = params.get("uid");
      body.token = params.get("token");
    }
    const response = await api(`/auth${path}/`, { method: "POST", body });
    if (forgot) setMessage(response.detail);
    else if (reset) location.hash = "/password-updated";
    else {
      onLogin(response);
      const next = params.get("next");
      location.hash = next?.startsWith("/") && !next.startsWith("//") ? next :
        response.user.account_type === "shelter_staff" ? "/account" : "/";
    }
  }

  // Reminds the user which account type they picked on the first step
  const roleBadge = register && role && <p className="role-badge">
    Account type: <strong>{role === "shelter_staff" ? "Shelter" : "Adopter"}</strong>
    <button type="button" onClick={() => { setDetails(null); setRole(""); }}>Change</button>
  </p>;

  if (register && !role) return <section className="auth-page">
    <h1>Create an Account</h1>
    <ActionForm onAction={(data) => setRole(data.get("role"))}>
      <label className="role-option"><span><strong>Adopter</strong><small>I want to find and adopt a pet.</small></span>
        <input type="radio" name="role" value="adopter" required /></label>
      <label className="role-option"><span><strong>Shelter</strong><small>I work at a shelter and want to manage adoptions.</small></span>
        <input type="radio" name="role" value="shelter_staff" required /></label>
      <button className="primary-btn">Continue</button>
    </ActionForm>
    <p><a href={loginLink}>← Back to Log In</a></p>
  </section>;

  if (register && details) return <section className="auth-page">
    <h1>Tell Us About Your Shelter</h1>
    {roleBadge}
    <ActionForm onAction={submit}>
      <Field label="Shelter name" name="shelter_name" required maxLength={100} />
      <Field label="Location" name="shelter_city" required maxLength={100} />
      <Field label="Contact phone" name="shelter_phone" type="tel" required maxLength={30} />
      <Field label="Short description (optional)" name="shelter_description" multiline maxLength={200} />
      <button className="primary-btn">Create Account</button>
    </ActionForm>
    <button className="outline-btn" onClick={() => setDetails(null)}>Back to account details</button>
  </section>;

  return (
    <section className="auth-page">
      <h1>{titles[path]}</h1>
      {roleBadge}
      {path === "/password-updated" ? <a className="primary-btn" href={loginLink}>Back to Log In</a> :
        reset && (!params.get("uid") || !params.get("token")) ? (
          <p>This reset link is incomplete. <a href="#/forgot-password">Request a new link.</a></p>
        ) : message ? <p role="status">{message}</p> : (
          <ActionForm onAction={submit}>
            {register && <Field label="Full Name" name="full_name" autoComplete="name" required maxLength={150} />}
            {!reset && <Field label="Email" name="email" type="email" autoComplete="email" required />}
            {!forgot && <>
              <Field label="Password" name="password" type={showPassword ? "text" : "password"}
                minLength={login ? undefined : 8} autoComplete={login ? "current-password" : "new-password"} required />
              {(register || reset) && <Field label="Confirm Password" name="confirm_password"
                type={showPassword ? "text" : "password"} autoComplete="new-password" required />}
              <label className="show-password"><input type="checkbox" checked={showPassword}
                onChange={(event) => setShowPassword(event.target.checked)} /> Show password</label>
            </>}
            {login && <a className="auth-inline-link" href="#/forgot-password">Forgot Password?</a>}
            <button className="primary-btn">{forgot ? "Send Reset Link" : titles[path]}</button>
          </ActionForm>
        )}
      {login ? <p>Don’t have an account? <a href={`#/register${query ? `?${query}` : ""}`}>Sign up</a></p> :
        path !== "/password-updated" && <p><a href={loginLink}>← Back to Log In</a></p>}    </section>
  );
}
