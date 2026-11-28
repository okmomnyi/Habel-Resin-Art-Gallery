import Link from "next/link";
import { AuthCard } from "@/components/identity/AuthCard";

export default function RegisterPage() {
  return <div className="w-full"><AuthCard mode="register"/><p className="mt-5 text-center text-sm text-muted">Already have an account? <Link className="underline underline-offset-4" href="/auth/login">Sign in</Link></p></div>;
}
