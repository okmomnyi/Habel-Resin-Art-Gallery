import type { Metadata } from "next";
import { Cormorant_Garamond, Manrope } from "next/font/google";
import { AppThemeBar } from "@/components/ThemeToggle";
import { ThemeScript } from "@/components/ThemeScript";
import { CookiePreferences } from "@/components/CookiePreferences";
import "./globals.css";

const display = Cormorant_Garamond({ subsets: ["latin"], variable: "--font-display", display: "swap" });
const body = Manrope({ subsets: ["latin"], variable: "--font-body", display: "swap" });

export const metadata: Metadata = {
  title: {
    default: "Habel Resin Art Gallery | Original Art",
    template: "%s | Habel Resin Art Gallery",
  },
  applicationName: "Habel Resin Art Gallery",
  description: "Original resin art and contemporary pieces, made with care in Kenya.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en-KE" suppressHydrationWarning>
      <body suppressHydrationWarning className={`${display.variable} ${body.variable}`}>
        <ThemeScript/>
        <AppThemeBar/>
        {children}
        <CookiePreferences/>
      </body>
    </html>
  );
}
