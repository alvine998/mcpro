import type { Metadata } from "next";
import "@fontsource-variable/inter";
import "@fontsource-variable/manrope";
import "./globals.css";
import { NavigationProgress } from "@/components/navigation-progress";
import { Toasts } from "@/components/toasts";

export const metadata: Metadata = {
  title: "Midland Build Tracker",
  description: "Dashboard progres pembangunan dan operasional Midland Properti.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return <html lang="id"><body><NavigationProgress />{children}<Toasts /></body></html>;
}
