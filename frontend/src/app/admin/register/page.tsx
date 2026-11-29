"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import {
  AlertCircle,
  ArrowUpRight,
  CheckCircle2,
  Loader2,
  ShieldCheck,
  UserPlus
} from "lucide-react";
import { AdminSidebar } from "@/components/admin-sidebar";

const ROLE_OPTIONS = [
  { value: "STAFF", label: "STAFF — store associate" },
  { value: "INVENTORY_MANAGER", label: "INVENTORY_MANAGER — stock lead" },
  { value: "ADMIN", label: "ADMIN — primary administrator" }
] as const;

type FormState = {
  name: string;
  email: string;
  phone: string;
  role: string;
  password: string;
  confirmPassword: string;
};

function emptyForm(): FormState {
  return {
    name: "",
    email: "",
    phone: "",
    role: "STAFF",
    password: "",
    confirmPassword: ""
  };
}

async function readError(response: Response): Promise<string> {
  const payload = (await response.clone().json().catch(() => null)) as { error?: string } | null;

  if (payload?.error) return payload.error;

  const text = await response.text().catch(() => "");
  return text.trim() || `Request failed with status ${response.status}`;
}

export default function RegisterPage() {
  const [form, setForm] = useState<FormState>(emptyForm);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [registered, setRegistered] = useState<{ name: string; email: string } | null>(null);

  const updateField = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((previous) => ({ ...previous, [key]: value }));
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitting(true);
    setError(null);

    const phone = form.phone.trim();

    if (!/^\+254\d{9}$/.test(phone)) {
      setError("Phone number must look like +254712345678.");
      setSubmitting(false);
      return;
    }

    if (form.password.length < 6) {
      setError("Password must be at least 6 characters.");
      setSubmitting(false);
      return;
    }

    if (form.password !== form.confirmPassword) {
      setError("Passwords do not match.");
      setSubmitting(false);
      return;
    }

    try {
      const response = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name: form.name.trim(),
          email: form.email.trim(),
          phone,
          role: form.role,
          password: form.password,
          confirmPassword: form.confirmPassword
        })
      });

      if (!response.ok) throw new Error(await readError(response));

      const payload = (await response.json()) as { account?: { name: string; email: string } };

      setRegistered({
        name: payload.account?.name ?? form.name.trim(),
        email: payload.account?.email ?? form.email.trim()
      });
      setForm(emptyForm());
    } catch (submitError) {
      setError(
        submitError instanceof Error ? submitError.message : "Unable to register right now."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const inputClass =
    "h-11 w-full rounded-xl border border-[var(--inv-border)] bg-[var(--inv-input)] px-3.5 text-sm text-[var(--inv-text)] outline-none transition placeholder:text-[var(--inv-muted)] focus:border-[var(--inv-sand)]";

  return (
    <div className="admin-shell min-h-screen">
      <AdminSidebar />

      <div className="lg:pl-[280px]">
        <main className="mx-auto w-full max-w-2xl px-4 py-8 sm:px-6 lg:px-8 lg:py-12">
          <p className="text-[9px] font-semibold uppercase tracking-[0.32em] text-[var(--inv-sand)]">
            Radiant Regalia Collection · All under one roof
          </p>
          <h1 className="mt-3 font-serif text-4xl leading-none tracking-tight text-[var(--inv-text)] sm:text-5xl">
            Staff Registration
          </h1>
          <p className="mt-3 max-w-xl text-sm leading-relaxed text-[var(--inv-muted)]">
            Register a company worker with their work email, phone number, department, and a
            secure password. Accounts are stored in the company staff register.
          </p>

          {registered ? (
            <div
              role="status"
              className="mt-8 rounded-[1.5rem] border border-[var(--inv-success)] bg-[var(--inv-success)]/10 p-6"
            >
              <div className="flex items-start gap-3">
                <CheckCircle2 size={20} className="mt-0.5 shrink-0 text-[var(--inv-success)]" />
                <div>
                  <p className="font-serif text-xl text-[var(--inv-text)]">
                    {registered.name} is registered
                  </p>
                  <p className="mt-1 text-sm text-[var(--inv-muted)]">
                    Sign-in credentials: {registered.email}
                  </p>
                </div>
              </div>
              <div className="mt-5 flex flex-wrap gap-3">
                <Link
                  href="/admin/login"
                  prefetch={true}
                  className="flex h-11 items-center gap-2 rounded-full bg-[var(--inv-sand)] px-5 text-[10px] font-semibold uppercase tracking-[0.2em] text-[#121212] transition hover:brightness-95"
                >
                  Sign in
                  <ArrowUpRight size={13} />
                </Link>
                <Link
                  href="/admin/staff"
                  prefetch={true}
                  className="flex h-11 items-center gap-2 rounded-full border border-[var(--inv-border)] px-5 text-[10px] font-semibold uppercase tracking-[0.2em] text-[var(--inv-muted)] transition hover:border-[var(--inv-sand)] hover:text-[var(--inv-sand)]"
                >
                  View staff accounts
                </Link>
              </div>
            </div>
          ) : null}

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
            className="mt-8 rounded-[1.5rem] border border-[var(--inv-border)] bg-[var(--inv-panel)] p-6 sm:p-8"
          >
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-full border border-[var(--inv-sand)] bg-[var(--inv-sand-soft)] text-[var(--inv-sand)]">
                <UserPlus size={17} />
              </span>
              <div>
                <h2 className="font-serif text-xl text-[var(--inv-text)]">Create a worker account</h2>
                <p className="mt-0.5 text-[11px] text-[var(--inv-muted)]">
                  Fields marked with an asterisk are required.
                </p>
              </div>
            </div>

            <div className="mt-6 space-y-5">
              <label className="block">
                <span className="text-[9px] font-semibold uppercase tracking-[0.22em] text-[var(--inv-muted)]">
                  Full name *
                </span>
                <input
                  required
                  value={form.name}
                  onChange={(event) => updateField("name", event.target.value)}
                  placeholder="Amina Wanjiku"
                  autoComplete="name"
                  className={`mt-2 ${inputClass}`}
                />
              </label>

              <div className="grid gap-5 sm:grid-cols-2">
                <label className="block">
                  <span className="text-[9px] font-semibold uppercase tracking-[0.22em] text-[var(--inv-muted)]">
                    Work email *
                  </span>
                  <input
                    required
                    type="email"
                    value={form.email}
                    onChange={(event) => updateField("email", event.target.value)}
                    placeholder="amina@radiantregalia.co.ke"
                    autoComplete="email"
                    className={`mt-2 ${inputClass}`}
                  />
                </label>

                <label className="block">
                  <span className="text-[9px] font-semibold uppercase tracking-[0.22em] text-[var(--inv-muted)]">
                    Phone number *
                  </span>
                  <input
                    required
                    type="tel"
                    value={form.phone}
                    onChange={(event) => updateField("phone", event.target.value)}
                    placeholder="+254712345678"
                    pattern="\+254[0-9]{9}"
                    title="Format: +254XXXXXXXXX"
                    autoComplete="tel"
                    className={`mt-2 ${inputClass}`}
                  />
                </label>
              </div>

              <label className="block">
                <span className="text-[9px] font-semibold uppercase tracking-[0.22em] text-[var(--inv-muted)]">
                  Department / role *
                </span>
                <select
                  value={form.role}
                  onChange={(event) => updateField("role", event.target.value)}
                  className={`mt-2 ${inputClass}`}
                >
                  {ROLE_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>

              <div className="grid gap-5 sm:grid-cols-2">
                <label className="block">
                  <span className="text-[9px] font-semibold uppercase tracking-[0.22em] text-[var(--inv-muted)]">
                    Password *
                  </span>
                  <input
                    required
                    type="password"
                    minLength={6}
                    value={form.password}
                    onChange={(event) => updateField("password", event.target.value)}
                    placeholder="At least 6 characters"
                    autoComplete="new-password"
                    className={`mt-2 ${inputClass}`}
                  />
                </label>

                <label className="block">
                  <span className="text-[9px] font-semibold uppercase tracking-[0.22em] text-[var(--inv-muted)]">
                    Confirm password *
                  </span>
                  <input
                    required
                    type="password"
                    minLength={6}
                    value={form.confirmPassword}
                    onChange={(event) => updateField("confirmPassword", event.target.value)}
                    placeholder="Repeat the password"
                    autoComplete="new-password"
                    className={`mt-2 ${inputClass}`}
                  />
                </label>
              </div>
            </div>

            <div className="mt-7 flex flex-wrap items-center justify-between gap-4 border-t border-[var(--inv-border)] pt-6">
              <p className="flex items-center gap-2 text-[11px] text-[var(--inv-muted)]">
                <ShieldCheck size={14} className="text-[var(--inv-sand)]" />
                Passwords are hashed with Node.js scrypt.
              </p>
              <button
                type="submit"
                disabled={submitting}
                className="flex h-11 items-center gap-2 rounded-full bg-[var(--inv-sand)] px-6 text-[10px] font-semibold uppercase tracking-[0.2em] text-[#121212] transition hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {submitting ? <Loader2 size={14} className="animate-spin" /> : <UserPlus size={14} />}
                {submitting ? "Registering" : "Register account"}
              </button>
            </div>
          </form>

          <p className="mt-6 text-sm text-[var(--inv-muted)]">
            Already have an account?{" "}
            <Link
              href="/admin/login"
              prefetch={true}
              className="font-semibold text-[var(--inv-sand)] underline decoration-[var(--inv-sand)]/40 underline-offset-4"
            >
              Sign in here
            </Link>
          </p>
        </main>
      </div>
    </div>
  );
}
