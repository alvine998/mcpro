import Link from "next/link";

export default function NotFound() {
  return <main className="workspace-loading">
    <div className="panel forbidden-panel">
      <h1>Halaman tidak ditemukan</h1>
      <p>Periksa kembali alamat halaman yang Anda buka.</p>
      <Link href="/" className="button button-primary">Kembali ke ringkasan</Link>
    </div>
  </main>;
}
