import type { Metadata } from "next";
import { Cormorant_Garamond, Manrope } from "next/font/google";
import { ThemeToggle } from "@/components/ThemeToggle";
import { ThemeScript } from "@/components/ThemeScript";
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
      <head><ThemeScript/></head>
      <body suppressHydrationWarning className={`${display.variable} ${body.variable}`}>
        <div className="bg-masthead text-white"><div className="mx-auto flex max-w-[1440px] items-center justify-between gap-3 px-5 sm:px-8 lg:px-12 xl:px-16">
          <span className="text-sm font-medium">Habel Resin Art Gallery · Kenya</span><ThemeToggle />
        </div></div>
        {children}
      </body>
    </html>
  );
}
