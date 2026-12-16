import type { Metadata } from "next";
import { Landing } from "@/features/landing/landing";
import { siteUrl } from "@/lib/site-url";

const title = "MCPRO | Pantau Progres Pembangunan Midland Properti";
const description = "Ikuti progres pembangunan unit Midland Properti dari fondasi hingga serah terima. Lihat persentase pekerjaan, tahapan proyek, dan foto lapangan di MCPRO.";
const image = {
  url: new URL("/mcpro-share.jpg", siteUrl),
  alt: "MCPRO – Pantau progres pembangunan lebih mudah.",
};

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: siteUrl },
  robots: { index: true, follow: true, "max-image-preview": "large" },
  openGraph: {
    type: "website",
    locale: "id_ID",
    siteName: "MCPRO",
    url: siteUrl,
    title,
    description,
    images: [{ ...image, width: 1200, height: 630, type: "image/jpeg" }],
  },
  twitter: {
    card: "summary_large_image",
    title,
    description,
    images: [image],
  },
};

export default function HomePage() {
  return <Landing />;
}
