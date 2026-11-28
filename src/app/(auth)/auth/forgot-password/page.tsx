import Link from "next/link";
import { AuthCard } from "@/components/identity/AuthCard";

export default function ForgotPasswordPage() {
  return <div className="w-full"><AuthCard mode="forgot"/><p className="mt-5 text-center text-sm text-muted"><Link className="underline underline-offset-4" href="/auth/login">Back to sign in</Link></p></div>;
}
