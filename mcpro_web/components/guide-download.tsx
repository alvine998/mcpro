import { Download } from "lucide-react";

export function GuideDownload() {
  return <a className="guide-download" href="/Panduan-MCPRO.pdf" download
    aria-label="Unduh panduan MCPRO (PDF)" title="Unduh panduan MCPRO (PDF)">
    <Download size={17} aria-hidden="true" />
    <span>Unduh panduan (PDF)</span>
  </a>;
}
