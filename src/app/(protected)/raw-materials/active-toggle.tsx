"use client";

import { useActionState } from "react";
import { setMaterialActive } from "./actions";

type State = { error?: string; success?: string };

export function MaterialActiveToggle({ id, isActive }: { id: string; isActive: boolean }) {
  const [state, action, pending] = useActionState<State, FormData>(setMaterialActive, {});

  return (
    <form action={action} className="inline-flex items-center gap-2">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="active" value={isActive ? "false" : "true"} />
      <button
        type="submit"
        disabled={pending}
        className={`rounded border px-3 py-1 text-xs font-medium disabled:opacity-60 ${
          isActive ? "border-slate-300 text-slate-700" : "border-green-300 text-green-700"
        }`}
      >
        {pending ? "..." : isActive ? "Archive" : "Reactivate"}
      </button>
      {state.error && <span className="text-xs text-red-700">{state.error}</span>}
    </form>
  );
}
