"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { AlertCircle, KeyRound, Loader2 } from "lucide-react";
import { AdminSidebar } from "@/components/admin-sidebar";

async function readError(response: Response): Promise<string> {
  const payload = (await response.clone().json().catch(() => null)) as { error?: string } | null;

  if (payload?.error) return payload.error;

  const text = await response.text().catch(() => "");
  return text.trim() || `Request failed with status ${response.status}`;
}

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitting(true);
    setError(null);

    try {
      const response = await fetch("/api/auth", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email, password })
      });

      if (!response.ok) throw new Error(await readError(response));

      router.push("/admin/staff");
      router.refresh();
    } catch (submitError) {
      setError(
        submitError instanceof Error ? submitError.message : "Unable to sign in right now."
      );
      setSubmitting(false);
    }
  };

  const inputClass =
    "h-11 w-full rounded-xl border border-[var(--inv-border)] bg-[var(--inv-input)] px-3.5 text-sm text-[var(--inv-text)] outline-none transition placeholder:text-[var(--inv-muted)] focus:border-[var(--inv-sand)]";

  return (
    <div className="admin-shell min-h-screen">
      <AdminSidebar />

      <div className="lg:pl-[280px]">
        <main className="mx-auto w-full max-w-md px-4 py-8 sm:px-6 lg:px-8 lg:py-14">
          <p className="text-[9px] font-semibold uppercase tracking-[0.32em] text-[var(--inv-sand)]">
            Company accounts
          </p>
          <h1 className="mt-3 font-serif text-4xl leading-none tracking-tight text-[var(--inv-text)] sm:text-5xl">
            Staff Sign In
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-[var(--inv-muted)]">
            Use your work email to open a secure session on this device.
          </p>

          {error ? (
            <div
              role="alert"
              className="mt-6 flex items-start gap-3 rounded-2xl border border-[var(--inv-danger)] bg-[var(--inv-danger)]/10 px-4 py-3 text-sm text-[var(--inv-danger)]"
            >
              <AlertCircle size={17} className="mt-0.5 shrink-0" />
              <span>{error}</span>
            </div>
          ) : null}

          <form
            onSubmit={(event) => void handleSubmit(event)}
            className="mt-8 rounded-[1.5rem] border border-[var(--inv-border)] bg-[var(--inv-panel)] p-6 sm:p-7"
          >
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-full border border-[var(--inv-sand)] bg-[var(--inv-sand-soft)] text-[var(--inv-sand)]">
                <KeyRound size={17} />
              </span>
              <h2 className="font-serif text-xl text-[var(--inv-text)]">Open your session</h2>
            </div>

            <div className="mt-6 space-y-5">
              <label className="block">
                <span className="text-[9px] font-semibold uppercase tracking-[0.22em] text-[var(--inv-muted)]">
                  Work email *
                </span>
                <input
                  required
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="amina@radiantregalia.co.ke"
                  autoComplete="email"
                  className={`mt-2 ${inputClass}`}
                />
              </label>

              <label className="block">
                <span className="text-[9px] font-semibold uppercase tracking-[0.22em] text-[var(--inv-muted)]">
                  Password *
                </span>
                <input
                  required
                  type="password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="Your account password"
                  autoComplete="current-password"
                  className={`mt-2 ${inputClass}`}
                />
              </label>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="mt-7 flex h-11 w-full items-center justify-center gap-2 rounded-full bg-[var(--inv-sand)] text-[10px] font-semibold uppercase tracking-[0.2em] text-[#121212] transition hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting ? <Loader2 size={14} className="animate-spin" /> : <KeyRound size={14} />}
              {submitting ? "Signing in" : "Sign in"}
            </button>
          </form>

          <p className="mt-6 text-sm text-[var(--inv-muted)]">
            New to the atelier workspace?{" "}
            <Link
              href="/admin/register"
              prefetch={true}
              className="font-semibold text-[var(--inv-sand)] underline decoration-[var(--inv-sand)]/40 underline-offset-4"
            >
              Register an account
            </Link>
          </p>
        </main>
      </div>
    </div>
  );
}
