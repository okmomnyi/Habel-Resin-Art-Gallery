"use client";

export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <html lang="en-KE"><body style={{ margin: 0, minHeight: "100vh", display: "grid", placeItems: "center", padding: "24px", background: "#f7f5ef", color: "#252923", fontFamily: "Arial, sans-serif", textAlign: "center" }}>
    <main style={{ maxWidth: "520px" }}>
      <p style={{ fontSize: "11px", letterSpacing: "0.22em", textTransform: "uppercase", color: "#71847a" }}>Atelier · Original art</p>
      <h1 style={{ marginTop: "32px", fontFamily: "Georgia, serif", fontSize: "38px", fontWeight: 400 }}>We couldn’t load the store</h1>
      <p style={{ marginTop: "16px", fontSize: "14px", lineHeight: 1.7, color: "#64645e" }}>Something went wrong on our side. Please try again in a moment.</p>
      <button onClick={reset} style={{ marginTop: "28px", border: 0, padding: "14px 22px", background: "#252923", color: "white", cursor: "pointer", textTransform: "uppercase", letterSpacing: "0.12em" }}>Try again</button>
    </main>
  </body></html>;
}
