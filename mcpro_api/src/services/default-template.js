const defaultTemplateId = '77ce7736-0518-4eab-8427-f2b5d55e0471';
const stages = [
  ['Persiapan & Pondasi', 15, ['Pembersihan lahan', 'Pasang bowplank', 'Galian', 'Pondasi', 'Sloof']],
  ['Struktur', 20, ['Kolom', 'Balok', 'Plat lantai/ring balk']],
  ['Dinding & Plester', 15, ['Pasang bata', 'Plester', 'Aci']],
  ['Atap', 10, ['Rangka atap', 'Penutup', 'Talang', 'Plafon rangka']],
  ['MEP', 10, ['Instalasi listrik', 'Air bersih', 'Sanitasi', 'Titik lampu']],
  ['Finishing', 20, ['Lantai keramik', 'Cat', 'Plafon', 'Sanitair', 'Pintu & jendela']],
  ['QC & Serah Terima', 10, ['Pembersihan', 'Inspeksi defect', 'Perbaikan', 'Berita acara']],
];
module.exports = { defaultTemplateId, stages };
