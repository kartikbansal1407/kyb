"use client";

import { useActionState } from "react";
import { changePassword } from "./actions";

type State = { error?: string; success?: string };

export function PasswordForm() {
  const [state, action, pending] = useActionState<State, FormData>(changePassword, {});

  return (
    <form action={action} className="grid max-w-md gap-3">
      <label className="grid gap-1 text-sm font-medium">
        Current password
        <input name="currentPassword" type="password" autoComplete="current-password" required className="rounded border border-slate-300 px-3 py-2 font-normal" />
      </label>
      <label className="grid gap-1 text-sm font-medium">
        New password (at least 12 characters)
        <input name="newPassword" type="password" autoComplete="new-password" required minLength={12} className="rounded border border-slate-300 px-3 py-2 font-normal" />
      </label>
      <label className="grid gap-1 text-sm font-medium">
        Retype new password
        <input name="confirmPassword" type="password" autoComplete="new-password" required minLength={12} className="rounded border border-slate-300 px-3 py-2 font-normal" />
      </label>
      {state.error && <p role="alert" className="text-sm text-red-700">{state.error}</p>}
      {state.success && <p role="status" className="text-sm text-green-700">{state.success}</p>}
      <div>
        <button type="submit" disabled={pending} className="rounded bg-slate-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-60">
          {pending ? "Changing..." : "Change password"}
        </button>
      </div>
    </form>
  );
}
