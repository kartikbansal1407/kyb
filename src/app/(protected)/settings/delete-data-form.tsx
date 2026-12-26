"use client";

import { useActionState } from "react";
import { deleteAllDataAction } from "./actions";

type State = { error?: string; success?: string };

export function DeleteDataForm() {
  const [state, action, pending] = useActionState<State, FormData>(deleteAllDataAction, {});

  return (
    <form action={action} className="grid max-w-md gap-3">
      <label className="grid gap-1 text-sm font-medium text-red-700">
        Confirm
        <input
          name="confirm"
          required
          placeholder='Type "DELETE ALL DATA"'
          className="rounded border border-slate-300 px-3 py-2 font-normal"
        />
        <p className="text-xs text-muted-foreground">
          This permanently deletes all business records, settings, and every backup and export file. This cannot be undone.
        </p>
      </label>
      {state.error && <p role="alert" className="text-sm text-red-700">{state.error}</p>}
      {state.success && <p role="status" className="text-sm text-green-700">{state.success}</p>}
      <div>
        <button
          type="submit"
          disabled={pending}
          className="rounded bg-surface text-red-700 border-red-700 hover:bg-red-50 px-4 py-2 text-sm font-medium disabled:opacity-60"
        >
          {pending ? "Deleting…" : "Delete all data and backups"}
        </button>
      </div>
    </form>
  );
}
