"use client";

import { isAxiosError } from "axios";
import toast from "react-hot-toast";
import { apiClient } from "@/lib/apiClient";
import type { ExportFormat } from "./types";

export async function downloadReport(format: ExportFormat, filters: Record<string, string | undefined> = {}, endpoint = "/reports/export") {
  try {
    const response = await apiClient.get<Blob>(endpoint, { params: { ...filters, format }, responseType: "blob" });
    const header = String(response.headers["content-disposition"] ?? "");
    const filename = header.match(/filename="?([^";]+)"?/i)?.[1] ?? `laporan-progres.${format === "excel" ? "xlsx" : "pdf"}`;
    const url = URL.createObjectURL(response.data);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename.replace(/[/\\]/g, "-");
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
    toast.success("Laporan siap diunduh.");
  } catch (error) {
    let message = "Laporan gagal diunduh. Coba lagi.";
    if (isAxiosError(error) && error.response?.data instanceof Blob) {
      try {
        const envelope = JSON.parse(await error.response.data.text());
        if (typeof envelope.message === "string") message = envelope.message;
      } catch {
        // Keep the download error when the upstream returns a non-JSON body.
      }
    }
    toast.error(message);
  }
}
