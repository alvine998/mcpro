import { useState } from "react";
import styles from "./landing.module.css";

const stages = [
  ["Fondasi", "Pengawas mendokumentasikan galian dan pengecoran fondasi sebelum pekerjaan tertutup tanah."],
  ["Struktur", "Foto kolom, balok, dan pelat lantai membantu tim memeriksa perkembangan rangka bangunan."],
  ["Dinding dan atap", "Tim mencocokkan laporan pemasangan dinding, bukaan jendela, dan penutup atap dengan foto unit."],
  ["Penyelesaian", "Tim meninjau hasil pengecatan, pemasangan pintu, dan kondisi akhir unit sebelum serah terima."],
];

function Elevation({ stage }: { stage: number }) {
  return <svg viewBox="0 0 480 320" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
    <defs>
      <pattern id="slats" width="6" height="6" patternUnits="userSpaceOnUse">
        <path d="M1 0V6" stroke="#f0c878" />
      </pattern>
    </defs>
    <g opacity=".4" strokeDasharray="5 5" strokeWidth="1">
      <path d="M32 60H452M32 159H452M79 28V306M393 28V306M221 28V306" />
      <path d="M80 264V60H393V264M221 60V264" />
    </g>
    <path d="M20 264H460M80 35H393M75 40L85 30M388 40L398 30M50 60V264M45 65L55 55M45 269L55 259" />
    <g stroke="#f0c878">
      <path d="M67 264H406V275H67ZM68 275L60 292H100L92 275M209 275L201 292H241L233 275M381 275L373 292H413L405 275" fill="#83652e" />
    </g>
    <g className={stage < 1 ? styles.ghost : styles.built}>
      {[74,215,387].map(x => <rect key={x} x={x} y="60" width="12" height="204" fill="#347c6b" />)}
      <path fill="#347c6b" d="M66 153H407V165H66ZM66 54H407V66H66Z" />
    </g>
    <g className={stage < 2 ? styles.ghost : styles.built}>
      <path fill="#185c50" fillRule="evenodd" d="M86 66H215V153H86ZM103 86H193V153H103ZM227 66H387V153H227ZM250 86H361V153H250ZM86 165H215V264H86ZM121 186H179V264H121ZM227 165H387V264H227ZM250 186H361V264H250Z" />
      <path fill="#c0dfcf" d="M53 45H419V54H53ZM56 147H422V156H56Z" />
    </g>
    <g className={stage < 3 ? styles.ghost : styles.built}>
      <path fill="#438d82" d="M103 86H193V147H103ZM250 86H361V147H250ZM250 186H361V264H250Z" />
      <path d="M148 86V147M305 86V147M305 186V264M127 98L113 112M137 98L113 122M344 199L322 221M344 209L322 231" />
      <path fill="url(#slats)" d="M202 54H239V147H202ZM121 186H179V264H121Z" />
      <path strokeWidth="4" d="M166 218V235" />
      <path d="M96 264V257H201V264M235 147V120H380V147M235 126H380" />
      {[260,285,310,335,360].map(x => <path key={x} d={`M${x} 126v21`} />)}
      <path fill="#69aa89" d="M395 264a18 18 0 0 1 18-24 16 16 0 0 1 30 9q12 3 8 15Z" />
    </g>
  </svg>;
}

export function Stages() {
  const [stage, setStage] = useState(2);
  return <section id="tahapan" className={styles.stages}>
    <div className={styles.wrap}>
      <div className={styles.reveal}>
        <p className={styles.kicker}>Tahapan pembangunan</p>
        <h2>Ikuti perubahan <em>setiap unit.</em></h2>
        <div className={styles.steps}>
          {stages.map(([label], i) => <button key={label} aria-pressed={stage === i} onClick={() => setStage(i)}>
            <span>0{i + 1}</span>{label}
          </button>)}
        </div>
        <p className={styles.detail} aria-live="polite"><span key={stage}>{stages[stage][1]}</span></p>
      </div>
      <figure className={styles.reveal}>
        <Elevation stage={stage} />
        <figcaption>Ilustrasi unit A-12 <span>0{stage + 1} / 04</span></figcaption>
      </figure>
    </div>
  </section>;
}
