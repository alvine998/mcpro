"use client";

import { useState, type FormEvent } from "react";
import { Mail, ShieldCheck, UserRound } from "lucide-react";
import { Field, PageHeading, Panel } from "@/components/ui";
import { roleNames } from "@/lib/access";
import { mutate } from "@/lib/apiClient";
import type { Profile as UserProfile } from "@/lib/models";

export function ProfilePage({ user }: { user: UserProfile }) {
  const [phone, setPhone] = useState(user.phone ?? "");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      await mutate("put", "/users/me", { phone: phone.trim() });
    } catch {
      // The API mutation displays its message in the toast.
    } finally {
      setBusy(false);
    }
  }

  return <div className="stack">
    <PageHeading title="Profil saya" description="Kelola informasi akun dan nomor HP Anda." />
    <div className="grid-two">
      <Panel title="Informasi akun">
        <dl className="profile-details">
          <div><UserRound size={19} /><div><dt>Nama</dt><dd>{user.name}</dd></div></div>
          <div><Mail size={19} /><div><dt>Email</dt><dd>{user.email}</dd></div></div>
          <div><ShieldCheck size={19} /><div><dt>Peran</dt><dd>{roleNames[user.role]}</dd></div></div>
        </dl>
      </Panel>
      <Panel title="Kontak">
        <form className="stack" onSubmit={submit}>
          <Field label="Nomor HP" help="Masukkan nomor yang dapat dihubungi, termasuk kode negara jika perlu.">
            <input type="tel" name="phone" placeholder="Contoh 081234567890" autoComplete="tel" required value={phone} onChange={(event) => setPhone(event.target.value)} />
          </Field>
          <button className="button button-primary align-start" disabled={busy} type="submit">{busy ? "Menyimpan…" : "Simpan nomor HP"}</button>
        </form>
      </Panel>
    </div>
  </div>;
}
