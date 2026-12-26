"use client";

import { useActionState } from "react";
import { createWorker, updateWorker } from "./actions";

type State = { error?: string; success?: string };

export function WorkerForm({ worker }: { worker?: { id: string; name: string } }) {
  const [state, action, pending] = useActionState<State, FormData>(
    worker ? updateWorker : createWorker,
    {}
  );

  return (
    <form action={action} className="grid max-w-lg gap-3">
      {worker && <input type="hidden" name="id" value={worker.id} />}
      <label className="grid gap-1 text-sm font-medium">
        Name
        <input name="name" defaultValue={worker?.name ?? ""} required maxLength={200} className="rounded border border-slate-300 px-3 py-2 font-normal" />
      </label>
      {state.error && <p role="alert" className="text-sm text-red-700">{state.error}</p>}
      {state.success && <p role="status" className="text-sm text-green-700">{state.success}</p>}
      <div>
        <button type="submit" disabled={pending} className="rounded bg-slate-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-60">
          {pending ? "Saving..." : worker ? "Save worker" : "Add worker"}
        </button>
      </div>
    </form>
  );
}
