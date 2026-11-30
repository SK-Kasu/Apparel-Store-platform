"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  BadgeCheck,
  CheckCircle2,
  KeyRound,
  Loader2,
  Power,
  Search,
  ShieldCheck,
  Trash2,
  UserCog,
  Users
} from "lucide-react";
import { AdminSidebar } from "@/components/admin-sidebar";

type StaffAccount = {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  role: string;
  isActive: boolean;
  isApproved: boolean;
  createdAt: string;
};

type Session = {
  authenticated: boolean;
  account: StaffAccount | null;
};

const ROLE_LABELS: Record<string, string> = {
  STAFF: "Store associate",
  INVENTORY_MANAGER: "Inventory manager",
  ADMIN: "Administrator"
};

async function readError(response: Response): Promise<string> {
  const payload = (await response.clone().json().catch(() => null)) as { error?: string } | null;

  if (payload?.error) return payload.error;

  const text = await response.text().catch(() => "");
  return text.trim() || `Request failed with status ${response.status}`;
}

function formatDate(value: string): string {
  const parsed = Date.parse(value);

  if (!Number.isFinite(parsed)) return value;

  return new Date(parsed).toLocaleDateString("en-KE", {
    day: "2-digit",
    month: "short",
    year: "numeric"
  });
}

export default function StaffPage() {
  const [staff, setStaff] = useState<StaffAccount[]>([]);
  const [session, setSession] = useState<Session | null>(null);
  const [sessionLoading, setSessionLoading] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [pendingId, setPendingId] = useState<string | null>(null);

  const loadStaff = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const response = await fetch("/api/admin/staff", { cache: "no-store" });

      if (!response.ok) throw new Error(await readError(response));

      const payload = (await response.json()) as { staff?: StaffAccount[] };
      setStaff(Array.isArray(payload.staff) ? payload.staff : []);
    } catch (loadError) {
      setError(
        loadError instanceof Error ? loadError.message : "Unable to load staff accounts."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  const loadSession = useCallback(async () => {
    setSessionLoading(true);

    try {
      const response = await fetch("/api/auth", { cache: "no-store" });

      if (!response.ok) {
        setSession({ authenticated: false, account: null });
        return;
      }

      setSession((await response.json()) as Session);
    } catch {
      setSession({ authenticated: false, account: null });
    } finally {
      setSessionLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSession();
  }, [loadSession]);

  useEffect(() => {
    if (!session?.authenticated) {
      setStaff([]);
      setLoading(false);
      return;
    }

    void loadStaff();
  }, [session, loadStaff]);

  const isAdmin = session?.authenticated === true && session.account?.role === "ADMIN";

  useEffect(() => {
    if (!notice) return;

    const timer = window.setTimeout(() => setNotice(null), 4000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const rows = staff.filter((account) => {
    const term = query.trim().toLowerCase();
    if (!term) return true;

    return [account.name, account.email, account.phone ?? "", account.role]
      .join(" ")
      .toLowerCase()
      .includes(term);
  });

  const patchAccount = async (account: StaffAccount, patch: Record<string, boolean>) => {
    if (!isAdmin) {
      setError("Administrator access is required to change staff accounts.");
      return;
    }

    setPendingId(account.id);
    setError(null);
    setNotice(null);

    try {
      const response = await fetch("/api/admin/staff", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id: account.id, ...patch })
      });

      if (!response.ok) throw new Error(await readError(response));

      setStaff((previous) =>
        previous.map((item) =>
          item.id === account.id ? { ...item, ...patch } : item
        )
      );

      const label = Object.keys(patch)[0];
      setNotice(`${account.name}: ${label} updated.`);
    } catch (patchError) {
      setError(
        patchError instanceof Error ? patchError.message : "Unable to update this account."
      );
      await loadStaff();
    } finally {
      setPendingId(null);
    }
  };

  const removeAccount = async (account: StaffAccount) => {
    if (!isAdmin) {
      setError("Administrator access is required to remove staff accounts.");
      return;
    }

    const confirmed = window.confirm(
      `Remove ${account.name} (${account.email}) from the staff register? This cannot be undone.`
    );

    if (!confirmed) return;

    setPendingId(account.id);
    setError(null);
    setNotice(null);

    try {
      const response = await fetch("/api/admin/staff", {
        method: "DELETE",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id: account.id })
      });

      if (!response.ok) throw new Error(await readError(response));

      setStaff((previous) => previous.filter((item) => item.id !== account.id));
      setNotice(`${account.name} removed from the staff register.`);
    } catch (deleteError) {
      setError(
        deleteError instanceof Error ? deleteError.message : "Unable to remove this account."
      );
    } finally {
      setPendingId(null);
    }
  };

  const signOut = async () => {
    await fetch("/api/auth", { method: "DELETE" });
    setSession({ authenticated: false, account: null });
    setNotice("Signed out of the workspace.");
  };

  return (
    <div className="admin-shell min-h-screen">
      <AdminSidebar />

      <div className="lg:pl-[280px]">
        <main className="mx-auto w-full max-w-[1500px] px-4 py-8 sm:px-6 lg:px-8 lg:py-10">
          <header className="flex flex-wrap items-end justify-between gap-5">
            <div>
              <p className="text-[9px] font-semibold uppercase tracking-[0.32em] text-[var(--inv-sand)]">
                Company accounts
              </p>
              <h1 className="mt-3 font-serif text-4xl leading-none tracking-tight text-[var(--inv-text)] sm:text-5xl">
                Staff Register
              </h1>
              <p className="mt-3 max-w-xl text-sm leading-relaxed text-[var(--inv-muted)]">
                Review registered workers, approve or suspend access, and remove accounts from the
                register.
              </p>
            </div>

            <div className="flex flex-wrap gap-3">
              <Link
                href="/admin/register"
                prefetch={true}
                className="flex h-12 items-center gap-2 rounded-full border border-[var(--inv-border)] px-5 text-[10px] font-semibold uppercase tracking-[0.2em] text-[var(--inv-muted)] transition hover:border-[var(--inv-sand)] hover:text-[var(--inv-sand)]"
              >
                Register worker
              </Link>
              {session?.authenticated ? (
                <span className="flex h-12 items-center gap-2 rounded-full border border-[var(--inv-sand)] bg-[var(--inv-sand-soft)] px-5 text-[10px] font-semibold uppercase tracking-[0.2em] text-[var(--inv-sand)]">
                  <ShieldCheck size={15} />
                  {isAdmin ? "Admin access" : "Staff access"}
                </span>
              ) : (
                <Link
                  href="/admin/login"
                  prefetch={true}
                  className="flex h-12 items-center gap-2 rounded-full bg-[var(--inv-sand)] px-5 text-[10px] font-semibold uppercase tracking-[0.2em] text-[#121212] transition hover:brightness-95"
                >
                  <ShieldCheck size={15} />
                  Sign in
                </Link>
              )}
            </div>
          </header>

          <section className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--inv-border)] bg-[var(--inv-panel)] px-5 py-4">
            <div className="flex items-center gap-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-full border border-[var(--inv-sand)] bg-[var(--inv-sand-soft)] text-[var(--inv-sand)]">
                <UserCog size={16} />
              </span>
              <p className="text-sm text-[var(--inv-text)]">
                {session?.authenticated && session.account ? (
                  <>
                    Signed in as{" "}
                    <span className="font-semibold">{session.account.name}</span>
                    <span className="ml-2 text-[10px] uppercase tracking-[0.18em] text-[var(--inv-sand)]">
                      {session.account.role}
                    </span>
                  </>
                ) : (
                  <span className="text-[var(--inv-muted)]">
                    Not signed in — sign in to act as the primary admin.
                  </span>
                )}
              </p>
            </div>

            {session?.authenticated ? (
              <button
                type="button"
                onClick={() => void signOut()}
                className="flex h-9 items-center gap-2 rounded-full border border-[var(--inv-border)] px-4 text-[10px] font-semibold uppercase tracking-[0.18em] text-[var(--inv-muted)] transition hover:border-[var(--inv-danger)] hover:text-[var(--inv-danger)]"
              >
                <Power size={13} />
                Sign out
              </button>
            ) : null}
          </section>

          {session?.authenticated && !isAdmin ? (
            <div className="mt-6 flex items-start gap-3 rounded-2xl border border-[var(--inv-sand)] bg-[var(--inv-sand-soft)] px-4 py-3 text-sm text-[var(--inv-text)]">
              <ShieldCheck size={17} className="mt-0.5 shrink-0 text-[var(--inv-sand)]" />
              <span>
                You can review the staff register, but administrator access is required to approve,
                deactivate, or remove accounts.
              </span>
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

          {notice ? (
            <div
              role="status"
              className="mt-6 flex items-start gap-3 rounded-2xl border border-[var(--inv-success)] bg-[var(--inv-success)]/10 px-4 py-3 text-sm text-[var(--inv-success)]"
            >
              <CheckCircle2 size={17} className="mt-0.5 shrink-0" />
              <span>{notice}</span>
            </div>
          ) : null}

          {sessionLoading ? (
            <div className="mt-8 flex items-center justify-center gap-2 rounded-[1.75rem] border border-[var(--inv-border)] bg-[var(--inv-panel)] px-5 py-16 text-sm text-[var(--inv-muted)]">
              <Loader2 size={17} className="animate-spin text-[var(--inv-sand)]" />
              Checking your session...
            </div>
          ) : !session?.authenticated ? (
            <section className="mt-8 rounded-[1.75rem] border border-[var(--inv-border)] bg-[var(--inv-panel)] px-6 py-14 text-center">
              <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-[var(--inv-sand)] bg-[var(--inv-sand-soft)] text-[var(--inv-sand)]">
                <KeyRound size={20} />
              </span>
              <p className="mt-5 font-serif text-2xl text-[var(--inv-text)]">
                Staff access required
              </p>
              <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-[var(--inv-muted)]">
                Sign in with an administrator account to review registered workers, approve access,
                or remove staff accounts.
              </p>
              <div className="mt-6 flex flex-wrap justify-center gap-3">
                <Link
                  href="/admin/login"
                  prefetch={true}
                  className="flex h-11 items-center gap-2 rounded-full bg-[var(--inv-sand)] px-5 text-[10px] font-semibold uppercase tracking-[0.2em] text-[#121212] transition hover:brightness-95"
                >
                  <ShieldCheck size={14} />
                  Sign in
                </Link>
                <Link
                  href="/admin/register"
                  prefetch={true}
                  className="flex h-11 items-center gap-2 rounded-full border border-[var(--inv-border)] px-5 text-[10px] font-semibold uppercase tracking-[0.2em] text-[var(--inv-muted)] transition hover:border-[var(--inv-sand)] hover:text-[var(--inv-sand)]"
                >
                  Register a worker
                </Link>
              </div>
            </section>
          ) : (
          <section className="mt-8 overflow-hidden rounded-[1.75rem] border border-[var(--inv-border)] bg-[var(--inv-panel)]">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--inv-border)] px-5 py-4">
              <div className="flex items-center gap-2">
                <Users size={16} className="text-[var(--inv-sand)]" />
                <h2 className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[var(--inv-text)]">
                  Registered workers
                </h2>
                <span className="rounded-full border border-[var(--inv-border)] bg-[var(--inv-panel-soft)] px-2.5 py-1 text-[10px] text-[var(--inv-muted)]">
                  {staff.length}
                </span>
              </div>

              <label className="flex h-10 w-full items-center gap-2 rounded-full border border-[var(--inv-border)] bg-[var(--inv-input)] px-4 sm:w-72">
                <Search size={15} className="text-[var(--inv-muted)]" />
                <span className="sr-only">Search staff</span>
                <input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Search name, email, or role"
                  className="w-full bg-transparent text-xs text-[var(--inv-text)] outline-none placeholder:text-[var(--inv-muted)]"
                />
              </label>
            </div>

            {loading ? (
              <div className="flex items-center justify-center gap-2 px-5 py-16 text-sm text-[var(--inv-muted)]">
                <Loader2 size={17} className="animate-spin text-[var(--inv-sand)]" />
                Loading staff accounts...
              </div>
            ) : rows.length === 0 ? (
              <div className="px-5 py-16 text-center">
                <Users size={26} className="mx-auto text-[var(--inv-sand)]" />
                <p className="mt-4 font-serif text-xl text-[var(--inv-text)]">
                  {query ? "No workers match that search" : "No staff accounts yet"}
                </p>
                <p className="mt-2 text-xs text-[var(--inv-muted)]">
                  {query
                    ? "Try another name, email, or role."
                    : "Register the first company worker to open the staff register."}
                </p>
                {!query ? (
                  <Link
                    href="/admin/register"
                    prefetch={true}
                    className="mt-5 inline-flex h-11 items-center rounded-full bg-[var(--inv-sand)] px-5 text-[10px] font-semibold uppercase tracking-[0.18em] text-[#121212] transition hover:brightness-95"
                  >
                    Register a worker
                  </Link>
                ) : null}
              </div>
            ) : (
              <>
                <div className="hidden overflow-x-auto md:block">
                  <table className="w-full min-w-[900px] border-collapse text-left">
                    <thead>
                      <tr className="border-b border-[var(--inv-border)] text-[9px] uppercase tracking-[0.2em] text-[var(--inv-muted)]">
                        <th className="px-5 py-4 font-semibold">Worker</th>
                        <th className="px-4 py-4 font-semibold">Phone</th>
                        <th className="px-4 py-4 font-semibold">Department</th>
                        <th className="px-4 py-4 font-semibold">Status</th>
                        <th className="px-4 py-4 font-semibold">Joined</th>
                        <th className="px-5 py-4 text-right font-semibold">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((account) => (
                        <tr
                          key={account.id}
                          className="border-b border-[var(--inv-border)] last:border-0 hover:bg-[var(--inv-panel-soft)]"
                        >
                          <td className="px-5 py-4">
                            <p className="text-sm font-medium text-[var(--inv-text)]">
                              {account.name}
                            </p>
                            <p className="mt-1 text-[11px] text-[var(--inv-muted)]">
                              {account.email}
                            </p>
                          </td>
                          <td className="px-4 py-4 font-mono text-[11px] text-[var(--inv-muted)]">
                            {account.phone ?? "—"}
                          </td>
                          <td className="px-4 py-4">
                            <span className="rounded-full border border-[var(--inv-border)] bg-[var(--inv-panel-soft)] px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--inv-text)]">
                              {account.role}
                            </span>
                            <p className="mt-1.5 text-[10px] text-[var(--inv-muted)]">
                              {ROLE_LABELS[account.role] ?? account.role}
                            </p>
                          </td>
                          <td className="px-4 py-4">
                            <div className="flex flex-wrap gap-1.5">
                              <span
                                className={`rounded-full border px-2.5 py-1 text-[10px] font-semibold ${
                                  account.isActive
                                    ? "border-[var(--inv-success)] bg-[var(--inv-success)]/10 text-[var(--inv-success)]"
                                    : "border-[var(--inv-danger)] bg-[var(--inv-danger)]/10 text-[var(--inv-danger)]"
                                }`}
                              >
                                {account.isActive ? "Active" : "Inactive"}
                              </span>
                              <span
                                className={`rounded-full border px-2.5 py-1 text-[10px] font-semibold ${
                                  account.isApproved
                                    ? "border-[var(--inv-success)] bg-[var(--inv-success)]/10 text-[var(--inv-success)]"
                                    : "border-[var(--inv-sand)] bg-[var(--inv-sand-soft)] text-[var(--inv-text)]"
                                }`}
                              >
                                {account.isApproved ? "Approved" : "Pending"}
                              </span>
                            </div>
                          </td>
                          <td className="px-4 py-4 text-xs text-[var(--inv-muted)]">
                            {formatDate(account.createdAt)}
                          </td>
                          <td className="px-5 py-4">
                            <div className="flex items-center justify-end gap-2">
                              <button
                                type="button"
                                aria-label={`Toggle active status for ${account.name}`}
                                onClick={() =>
                                  void patchAccount(account, { isActive: !account.isActive })
                                }
                                disabled={pendingId === account.id || !isAdmin}
                                className="flex h-8 items-center gap-1.5 rounded-full border border-[var(--inv-border)] px-3 text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--inv-muted)] transition hover:border-[var(--inv-sand)] hover:text-[var(--inv-sand)] disabled:opacity-50"
                              >
                                <Power size={12} />
                                {account.isActive ? "Deactivate" : "Activate"}
                              </button>
                              <button
                                type="button"
                                aria-label={`Toggle approval for ${account.name}`}
                                onClick={() =>
                                  void patchAccount(account, { isApproved: !account.isApproved })
                                }
                                disabled={pendingId === account.id || !isAdmin}
                                className="flex h-8 items-center gap-1.5 rounded-full border border-[var(--inv-border)] px-3 text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--inv-muted)] transition hover:border-[var(--inv-sand)] hover:text-[var(--inv-sand)] disabled:opacity-50"
                              >
                                <BadgeCheck size={12} />
                                {account.isApproved ? "Unapprove" : "Approve"}
                              </button>
                              <button
                                type="button"
                                aria-label={`Remove ${account.name}`}
                                title="Remove staff account"
                                onClick={() => void removeAccount(account)}
                                disabled={pendingId === account.id || !isAdmin}
                                className="flex h-8 w-8 items-center justify-center rounded-full border border-[var(--inv-border)] text-[var(--inv-muted)] transition hover:border-[var(--inv-danger)] hover:text-[var(--inv-danger)] disabled:opacity-50"
                              >
                                <Trash2 size={13} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="divide-y divide-[var(--inv-border)] md:hidden">
                  {rows.map((account) => (
                    <article key={account.id} className="px-4 py-5 sm:px-5">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-[var(--inv-text)]">
                            {account.name}
                          </p>
                          <p className="mt-1 break-all text-[11px] text-[var(--inv-muted)]">
                            {account.email}
                          </p>
                          <p className="mt-1 font-mono text-[11px] text-[var(--inv-muted)]">
                            {account.phone ?? "—"}
                          </p>
                        </div>
                        <span className="shrink-0 rounded-full border border-[var(--inv-border)] bg-[var(--inv-panel-soft)] px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--inv-text)]">
                          {account.role}
                        </span>
                      </div>

                      <div className="mt-3 flex flex-wrap gap-1.5">
                        <span
                          className={`rounded-full border px-2.5 py-1 text-[10px] font-semibold ${
                            account.isActive
                              ? "border-[var(--inv-success)] bg-[var(--inv-success)]/10 text-[var(--inv-success)]"
                              : "border-[var(--inv-danger)] bg-[var(--inv-danger)]/10 text-[var(--inv-danger)]"
                          }`}
                        >
                          {account.isActive ? "Active" : "Inactive"}
                        </span>
                        <span
                          className={`rounded-full border px-2.5 py-1 text-[10px] font-semibold ${
                            account.isApproved
                              ? "border-[var(--inv-success)] bg-[var(--inv-success)]/10 text-[var(--inv-success)]"
                              : "border-[var(--inv-sand)] bg-[var(--inv-sand-soft)] text-[var(--inv-text)]"
                          }`}
                        >
                          {account.isApproved ? "Approved" : "Pending"}
                        </span>
                        <span className="rounded-full border border-[var(--inv-border)] px-2.5 py-1 text-[10px] text-[var(--inv-muted)]">
                          Joined {formatDate(account.createdAt)}
                        </span>
                      </div>

                      <div className="mt-4 flex flex-wrap gap-2">
                        <button
                          type="button"
                          aria-label={`Toggle active status for ${account.name}`}
                          onClick={() => void patchAccount(account, { isActive: !account.isActive })}
                          disabled={pendingId === account.id || !isAdmin}
                          className="flex h-9 items-center gap-1.5 rounded-full border border-[var(--inv-border)] px-3.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--inv-muted)] disabled:opacity-50"
                        >
                          <Power size={12} />
                          {account.isActive ? "Deactivate" : "Activate"}
                        </button>
                        <button
                          type="button"
                          aria-label={`Toggle approval for ${account.name}`}
                          onClick={() =>
                            void patchAccount(account, { isApproved: !account.isApproved })
                          }
                          disabled={pendingId === account.id || !isAdmin}
                          className="flex h-9 items-center gap-1.5 rounded-full border border-[var(--inv-border)] px-3.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--inv-muted)] disabled:opacity-50"
                        >
                          <BadgeCheck size={12} />
                          {account.isApproved ? "Unapprove" : "Approve"}
                        </button>
                        <button
                          type="button"
                          aria-label={`Remove ${account.name}`}
                          onClick={() => void removeAccount(account)}
                          disabled={pendingId === account.id || !isAdmin}
                          className="flex h-9 items-center gap-1.5 rounded-full border border-[var(--inv-danger)] px-3.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--inv-danger)] disabled:opacity-50"
                        >
                          <Trash2 size={12} />
                          Remove
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              </>
            )}
          </section>
          )}
        </main>
      </div>
    </div>
  );
}
