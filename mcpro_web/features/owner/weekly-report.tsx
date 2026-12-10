"use client";

import { useState, type FormEvent } from "react";
import { Field, ListState, Panel } from "@/components/ui";
import { mutate, useData } from "@/lib/apiClient";
import { timezoneLabel } from "@/lib/format";
import type { ProjectTimezone } from "@/lib/models";
import { type WeeklySchedule } from "./models";
import styles from "./owner.module.css";

const days = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
const timezones: ProjectTimezone[] = ["Asia/Jakarta", "Asia/Makassar", "Asia/Jayapura"];

function ScheduleForm({ initial, email, phone, onSave }: {
  initial: WeeklySchedule; email: string; phone: string; onSave: () => void;
}) {
  const [value, setValue] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [validation, setValidation] = useState("");
  const destinations = [
    { code: "email" as const, label: "Email", address: email },
    { code: "whatsapp" as const, label: "WhatsApp", address: phone },
  ];

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setValidation("");
    if (value.enabled && !value.channels.length) {
      setValidation("Pilih minimal satu kanal pengiriman.");
      return;
    }
    if (value.enabled && value.channels.includes("whatsapp") && !phone) {
      setValidation("Tambahkan nomor HP di profil untuk mengirim laporan lewat WhatsApp.");
      return;
    }

    setSaving(true);
    try {
      const saved = await mutate<WeeklySchedule>("put", "/owner/weekly-report/schedule", value);
      setValue(saved ?? value);
      onSave();
    } catch {
      // The API client displays the operation error.
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="stack" onSubmit={handleSubmit}>
      <label className={styles.checkLine}>
        <input type="checkbox" checked={value.enabled} onChange={(event) => setValue({ ...value, enabled: event.target.checked })} />
        <span>Aktifkan pengiriman otomatis setiap minggu</span>
      </label>
      <div className="form-grid">
        <Field label="Hari pengiriman">
          <select value={value.dayOfWeek} onChange={(event) => setValue({ ...value, dayOfWeek: Number(event.target.value) })}>
            {days.map((day, index) => <option key={day} value={index}>{day}</option>)}
          </select>
        </Field>
        <Field label="Jam pengiriman" help={!value.time ? "Pilih jam, misalnya 09.00." : undefined}>
          <input type="time" required value={value.time} onChange={(event) => setValue({ ...value, time: event.target.value })} />
        </Field>
        <Field label="Zona waktu pengiriman">
          <select value={value.timezone} onChange={(event) => setValue({ ...value, timezone: event.target.value as ProjectTimezone })}>
            {timezones.map((timezone) => <option key={timezone} value={timezone}>{timezoneLabel(timezone)}</option>)}
          </select>
        </Field>
      </div>
      <fieldset className={styles.destinations}>
        <legend>Kanal pengiriman</legend>
        {destinations.map(({ code, label, address }) => (
          <label key={code} className={styles.checkLine}>
            <input type="checkbox" checked={value.channels.includes(code)}
              onChange={(event) => setValue({
                ...value,
                channels: event.target.checked ? [...value.channels, code] : value.channels.filter((item) => item !== code),
              })} />
            <span>{label} <small>{address || "Belum diisi di profil"}</small></span>
          </label>
        ))}
      </fieldset>
      {validation && <p className={styles.danger} role="alert">{validation}</p>}
      <div>
        <button type="submit" className="button button-primary" disabled={saving}>{saving ? "Menyimpan…" : "Simpan jadwal"}</button>
      </div>
    </form>
  );
}

export function WeeklyReport({ email, phone }: { email: string; phone: string }) {
  const schedule = useData<WeeklySchedule>("/owner/weekly-report/schedule");
  return (
    <Panel title="Pengiriman laporan mingguan">
      <ListState loading={schedule.loading} error={schedule.error} empty={!schedule.data} onRetry={schedule.reload}>
        {schedule.data && <ScheduleForm initial={schedule.data} email={email} phone={phone} onSave={schedule.reload} />}
      </ListState>
    </Panel>
  );
}
