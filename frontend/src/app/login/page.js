"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowLeft, ArrowRight, KeyRound, LockKeyhole, Phone, UserRound } from "lucide-react";
import { api, friendlyError } from "@/lib/api";
import Notice from "@/components/Notice";

export default function LoginPage() {
  const [authMode, setAuthMode] = useState("otp");
  const [phone, setPhone] = useState("");
  const [otp, setOtp] = useState("");
  const [loginId, setLoginId] = useState("");
  const [password, setPassword] = useState("");
  const [step, setStep] = useState("phone");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [developmentCode, setDevelopmentCode] = useState("");

  function continueToDashboard(result) {
    if (!result?.token) throw new Error("The service did not return a sign-in token. Please try again.");
    window.localStorage.setItem("techie_token", result.token);
    if (result.user) window.localStorage.setItem("techie_user", JSON.stringify(result.user));
    const user = result.user || {};
    const role = String(user.role || "").toUpperCase();
    const schoolCode = user.school_code || user.schoolCode || user.school?.school_code;
    const next = new URLSearchParams(window.location.search).get("next");
    const safeNext = next && next.startsWith("/") && !next.startsWith("//") ? next : "";
    window.location.href = role === "VENDOR" ? "/vendor/dashboard"
      : role === "SCHOOL_ADMIN" ? "/school-admin/dashboard"
        : role === "SUPER_ADMIN" ? "/admin/dashboard"
          : safeNext || (schoolCode ? `/school/${encodeURIComponent(schoolCode)}` : "/");
  }

  async function requestCode(event) {
    event.preventDefault(); setError(""); setNotice(""); setDevelopmentCode(""); setBusy(true);
    try {
      const result = await api("/auth/request-otp", { method: "POST", body: { phone } });
      setStep("otp");
      setDevelopmentCode(result?.developmentCode || "");
      setNotice(result?.message || "If this number can sign in, a verification code has been requested.");
    } catch (e) { setError(friendlyError(e)); }
    finally { setBusy(false); }
  }

  async function verifyCode(event) {
    event.preventDefault(); setError(""); setBusy(true);
    try {
      const result = await api("/auth/verify-otp", { method: "POST", body: { phone, otp } });
      continueToDashboard(result);
    } catch (e) { setError(friendlyError(e)); }
    finally { setBusy(false); }
  }

  async function loginWithPassword(event) {
    event.preventDefault(); setError(""); setBusy(true);
    try {
      const result = await api("/auth/login", { method: "POST", body: { loginId, password } });
      continueToDashboard(result);
    } catch (e) { setError(friendlyError(e)); }
    finally { setBusy(false); }
  }

  function changeAuthMode(mode) {
    setAuthMode(mode);
    setStep("phone");
    setError("");
    setNotice("");
  }

  return <main className="page-bg login-wrap"><div className="shell narrow">
    <div style={{ marginBottom: 17 }}><Link href="/" className="inline-link" style={{ display: "inline-flex", alignItems: "center", gap: 7, fontSize: 13 }}><ArrowLeft size={15} /> Back home</Link></div>
    <section className="card">
      <span className="eyebrow">{step === "phone" ? "Welcome to Techie School" : "One quick check"}</span>
      <h1 className="page-title" style={{ marginTop: 10 }}>{authMode === "password" ? "Sign in with your login ID." : step === "phone" ? "Sign in with your phone." : "Enter your code."}</h1>
      <p className="page-subtitle">{authMode === "password" ? "Use the login ID and password provided by your administrator." : step === "phone" ? "We’ll send a one-time code to help you continue." : `Enter the verification code sent to ${phone}.`}</p>
      <Notice>{error}</Notice><Notice type="success">{notice}</Notice>
      <div role="group" aria-label="Choose sign-in method" style={{ display: "flex", gap: 8, marginTop: 20 }}>
        <button type="button" className={`button ${authMode === "otp" ? "button-primary" : "button-outline"}`} aria-pressed={authMode === "otp"} onClick={() => changeAuthMode("otp")} style={{ flex: 1 }}>Phone OTP</button>
        <button type="button" className={`button ${authMode === "password" ? "button-primary" : "button-outline"}`} aria-pressed={authMode === "password"} onClick={() => changeAuthMode("password")} style={{ flex: 1 }}>Login ID &amp; password</button>
      </div>
      {authMode === "password" ? <form onSubmit={loginWithPassword}>
        <div className="field-group"><label className="form-label" htmlFor="login-id">Login ID</label><div style={{ position: "relative" }}><UserRound size={17} style={{ position: "absolute", left: 13, top: 14, color: "#80908a" }} /><input id="login-id" className="field" style={{ paddingLeft: 40 }} type="text" autoComplete="username" required maxLength={50} value={loginId} onChange={(e) => setLoginId(e.target.value)} placeholder="Enter your login ID" /></div></div>
        <div className="field-group"><label className="form-label" htmlFor="password">Password</label><div style={{ position: "relative" }}><LockKeyhole size={17} style={{ position: "absolute", left: 13, top: 14, color: "#80908a" }} /><input id="password" className="field" style={{ paddingLeft: 40 }} type="password" autoComplete="current-password" required maxLength={128} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Enter your password" /></div></div>
        <button className="button button-primary" disabled={busy} style={{ width: "100%" }}>{busy ? "Signing in…" : "Sign in"} <ArrowRight size={16} /></button>
      </form> : step === "phone" ? <form onSubmit={requestCode}>
        <div className="field-group"><label className="form-label" htmlFor="phone">Phone number</label><div style={{ position: "relative" }}><Phone size={17} style={{ position: "absolute", left: 13, top: 14, color: "#80908a" }} /><input id="phone" className="field" style={{ paddingLeft: 40 }} type="tel" autoComplete="tel" required value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+1 555 123 4567" /></div></div>
        <button className="button button-primary" disabled={busy} style={{ width: "100%" }}>{busy ? "Requesting…" : "Send verification code"} <ArrowRight size={16} /></button>
      </form> : <form onSubmit={verifyCode}>
        <div className="field-group"><label className="form-label" htmlFor="otp">Verification code</label><div style={{ position: "relative" }}><KeyRound size={17} style={{ position: "absolute", left: 13, top: 14, color: "#80908a" }} /><input id="otp" className="field" style={{ paddingLeft: 40, letterSpacing: 4 }} type="text" inputMode="numeric" autoComplete="one-time-code" maxLength={8} required value={otp} onChange={(e) => setOtp(e.target.value)} placeholder="••••••" /></div>{developmentCode && <p className="field-hint">Development code: <strong>{developmentCode}</strong></p>}</div>
        <button className="button button-primary" disabled={busy} style={{ width: "100%" }}>{busy ? "Verifying…" : "Verify and continue"} <ArrowRight size={16} /></button>
        <button type="button" className="button button-outline" style={{ width: "100%", marginTop: 10 }} onClick={() => { setStep("phone"); setError(""); setNotice(""); }}>Change phone number</button>
      </form>}
      <p className="field-hint" style={{ marginTop: 20 }}>By continuing, you’re using the Techie School service connected to this app.</p>
    </section>
  </div></main>;
}
