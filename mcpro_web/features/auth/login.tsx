"use client";

import { useState, type FormEvent } from "react";
import { ArrowLeft, ArrowRight, KeyRound, LockKeyhole, Mail } from "lucide-react";
import { Brand } from "@/components/brand";
import { GuideDownload } from "@/components/guide-download";
import { Field } from "@/components/ui";
import { roleNames, webRoles } from "@/lib/access";
import { mutate } from "@/lib/apiClient";

export function Login({ demo, password, expired, initialEmail }: { demo: boolean; password: boolean; expired: boolean; initialEmail: string }) {
  const [email, setEmail] = useState(initialEmail);
  const [sentTo, setSentTo] = useState("");
  const [otp, setOtp] = useState("");
  const [secret, setSecret] = useState("");
  const [mode, setMode] = useState<"otp" | "password">("otp");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      if (mode === "password") {
        await mutate("post", "/auth/login-internal", { email: email.trim(), password: secret });
        window.location.replace("/overview");
      } else if (sentTo) {
        await mutate("post", "/auth/verify-otp", { email: sentTo, otpCode: otp });
        window.location.replace("/overview");
      } else {
        await mutate("post", "/auth/request-otp", { email: email.trim() });
        setSentTo(email.trim());
      }
    } catch {
      // The API mutation displays its message in the toast.
    } finally {
      setBusy(false);
    }
  }

  async function resend() {
    setBusy(true);
    try {
      await mutate("post", "/auth/request-otp", { email: sentTo });
    } catch {
      // The API mutation displays its message in the toast.
    } finally {
      setBusy(false);
    }
  }

  return <main className="login-layout">
    <section className="login-visual" aria-label="Midland Build Tracker">
      <Brand />
      <div className="login-intro">
        <p className="eyebrow">Midland Properti</p>
        <p className="login-display">Pantau pembangunan setiap unit.</p>
        <p>Progres lapangan, verifikasi, dan laporan proyek dalam satu ruang kerja.</p>
      </div>
    </section>
    <section className="login-content">
      <div className="login-form-wrap">
        <div className="brand-mobile"><Brand /></div>
        <span className="login-key"><KeyRound size={23} /></span>
        <h1>{sentTo ? "Verifikasi email" : "Masuk ke dashboard"}</h1>
        <p className="login-description">{sentTo
          ? <>Masukkan kode yang dikirim ke <strong>{sentTo}</strong>.</>
          : mode === "password" ? "Gunakan akun internal Midland Properti." : "Gunakan email internal untuk menerima kode OTP."}</p>
        {expired && <div className="inline-alert" role="status">Sesi Anda telah berakhir. Silakan masuk kembali.</div>}
        <form onSubmit={submit} className="stack">
          {!sentTo && <Field label="Email">
            <span className="login-input"><Mail size={17} /><input type="email" name="email" placeholder="nama@perusahaan.co.id" required autoComplete="email"
              value={email} onChange={(event) => setEmail(event.target.value)} /></span>
          </Field>}
          {mode === "password" && <Field label="Kata sandi">
            <span className="login-input"><LockKeyhole size={17} /><input type="password" name="password" placeholder="Masukkan kata sandi" required
              autoComplete="current-password" value={secret} onChange={(event) => setSecret(event.target.value)} /></span>
          </Field>}
          {sentTo && <Field label="Kode OTP" help={demo ? "Kode OTP demo 123456." : "Gunakan kode 6 digit dari email Anda."}>
            <input autoFocus name="otp" type="text" placeholder="Masukkan 6 digit OTP" required minLength={6} maxLength={6} pattern="[0-9]{6}"
              inputMode="numeric" autoComplete="one-time-code" value={otp}
              onChange={(event) => setOtp(event.target.value.replace(/\D/g, "").slice(0, 6))} />
          </Field>}
          <button className="button button-primary login-submit" type="submit" disabled={busy}>
            {busy ? "Memproses…" : sentTo ? "Verifikasi & masuk" : mode === "password" ? "Masuk" : "Kirim kode OTP"}
            <ArrowRight size={18} />
          </button>
        </form>
        {sentTo && <div className="login-links">
          <button type="button" className="text-button" disabled={busy} onClick={() => { setSentTo(""); setOtp(""); }}><ArrowLeft size={15} /> Ubah email</button>
          <button type="button" className="text-button" disabled={busy} onClick={resend}>Kirim ulang</button>
        </div>}
        {password && !sentTo && <button type="button" className="text-button login-switch" onClick={() => {
          setMode(mode === "otp" ? "password" : "otp");
          setSecret("");
        }}>{mode === "otp" ? "Masuk dengan kata sandi" : "Masuk dengan OTP email"}</button>}
        <GuideDownload />
        {demo && !sentTo && <div className="demo-roles">
          <p>Akun demo</p>
          <div>{webRoles.map((role) => <button className="button button-ghost" key={role} type="button"
            onClick={() => setEmail(`${role}@midland.demo`)}>{roleNames[role]}</button>)}</div>
        </div>}
      </div>
    </section>
  </main>;
}
