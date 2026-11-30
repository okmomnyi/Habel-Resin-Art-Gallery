"use client";

import { ThemeScript } from "@/components/ThemeScript";
import "./globals.css";

export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <html lang="en-KE" suppressHydrationWarning><body style={{ margin: 0, minHeight: "100vh", display: "grid", placeItems: "center", padding: "24px", fontFamily: "Arial, sans-serif", textAlign: "center" }}>
    <ThemeScript/>
    <main style={{ maxWidth: "520px" }}>
      <p className="gallery-label text-gallery-bronze">Habel Accessories · Original art</p>
      <h1 style={{ marginTop: "32px", fontFamily: "Georgia, serif", fontSize: "38px", fontWeight: 400 }}>We couldn’t load the store</h1>
      <p className="mt-4 leading-7 text-gallery-copy">Something went wrong on our side. Please try again in a moment.</p>
      <button onClick={reset} className="gallery-button mt-7">Try again</button>
    </main>
  </body></html>;
}
