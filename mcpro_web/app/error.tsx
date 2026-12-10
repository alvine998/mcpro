"use client";

export default function ErrorPage({ reset }: { reset: () => void }) {
  return <main className="workspace-loading">
    <div className="panel forbidden-panel" role="alert">
      <h1>Layanan tidak tersedia</h1>
      <p>Halaman gagal dimuat. Coba lagi dalam beberapa saat.</p>
      <button className="button button-primary" onClick={reset}>Coba lagi</button>
    </div>
  </main>;
}
