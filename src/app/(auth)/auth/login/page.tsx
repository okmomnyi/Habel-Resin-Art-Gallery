import Link from "next/link";
import { AuthCard } from "@/components/identity/AuthCard";

export default function LoginPage() {
  return <div className="w-full"><AuthCard mode="login"/><div className="mt-5 flex justify-between text-sm text-muted"><Link className="underline underline-offset-4" href="/auth/forgot-password">Forgot password?</Link><Link className="underline underline-offset-4" href="/auth/register">Create account</Link></div></div>;
}
