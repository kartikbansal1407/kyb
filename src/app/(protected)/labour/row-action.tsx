"use client";

import { useActionState } from "react";
import { deleteLabourPayment, restoreLabourPayment } from "./actions";

type State = { error?: string; success?: string };

export function LabourRowAction({ id, deleted }: { id: string; deleted: boolean }) {
  const [state, action, pending] = useActionState<State, FormData>(
    deleted ? restoreLabourPayment : deleteLabourPayment,
    {}
  );

  return (
    <form action={action} className="inline-flex items-center gap-2">
      <input type="hidden" name="id" value={id} />
      <button
        type="submit"
        disabled={pending}
        className={`rounded border px-3 py-1 text-xs font-medium disabled:opacity-60 ${
          deleted ? "border-green-300 text-green-700" : "border-red-300 text-red-700"
        }`}
      >
        {pending ? "..." : deleted ? "Restore" : "Delete"}
      </button>
      {state.error && <span className="text-xs text-red-700">{state.error}</span>}
    </form>
  );
}
