import Link from "next/link";

export default function AuthLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <main className="min-h-screen bg-ivory px-5 py-8 sm:px-8">
      <Link href="/" className="mx-auto block w-fit font-serif text-2xl tracking-wide">Atelier</Link>
      <div className="mx-auto flex min-h-[78vh] max-w-5xl items-center justify-center py-10">{children}</div>
    </main>
  );
}
