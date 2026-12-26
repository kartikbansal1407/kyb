"use client";

import { useActionState } from "react";
import { createParty, updateParty } from "./actions";

type State = { error?: string; success?: string };
type PartyType = "SUPPLIER" | "CUSTOMER";

export interface PartyFormValues {
  id: string;
  type: PartyType;
  name: string;
  phone: string;
  gstin: string;
  address: string;
  state: string;
  openingBalanceGst: string;
  openingBalanceNonGst: string;
  openingBalanceSide: "THEY_OWE_ME" | "I_OWE_THEM";
  openingBalanceDate: string;
}

export function PartyForm({
  party,
  today
}: {
  party?: PartyFormValues;
  today: string;
}) {
  const [state, action, pending] = useActionState<State, FormData>(
    party ? updateParty : createParty,
    {}
  );

  return (
    <form action={action} className="grid max-w-2xl gap-3">
      {party && <input type="hidden" name="id" value={party.id} />}
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="grid gap-1 text-sm font-medium">
          Type
          {party ? (
            <>
              <input type="hidden" name="type" value={party.type} />
              <span className="rounded border border-border bg-secondary px-3 py-2 font-normal text-secondary-foreground">
                {party.type === "CUSTOMER" ? "Customer" : "Supplier"}
              </span>
            </>
          ) : (
            <select name="type" defaultValue="CUSTOMER" className="rounded border border-slate-300 px-3 py-2 font-normal">
              <option value="CUSTOMER">Customer</option>
              <option value="SUPPLIER">Supplier</option>
            </select>
          )}
        </label>
        <label className="grid gap-1 text-sm font-medium">
          Name
          <input name="name" defaultValue={party?.name ?? ""} required maxLength={200} className="rounded border border-slate-300 px-3 py-2 font-normal" />
        </label>
        <label className="grid gap-1 text-sm font-medium">
          Phone
          <input name="phone" defaultValue={party?.phone ?? ""} required maxLength={30} className="rounded border border-slate-300 px-3 py-2 font-normal" />
        </label>
        <label className="grid gap-1 text-sm font-medium">
          GSTIN (optional)
          <input name="gstin" defaultValue={party?.gstin ?? ""} maxLength={50} className="rounded border border-slate-300 px-3 py-2 font-normal" />
        </label>
        <label className="grid gap-1 text-sm font-medium">
          State
          <input name="state" defaultValue={party?.state ?? ""} required maxLength={100} className="rounded border border-slate-300 px-3 py-2 font-normal" />
        </label>
        <label className="grid gap-1 text-sm font-medium sm:col-span-2">
          Address
          <textarea name="address" defaultValue={party?.address ?? ""} required maxLength={1000} rows={2} className="rounded border border-slate-300 px-3 py-2 font-normal" />
        </label>
      </div>

      <fieldset className="grid gap-3 rounded border border-border p-3 sm:grid-cols-2">
        <legend className="px-1 text-sm font-semibold">Opening balance</legend>
        <label className="grid gap-1 text-sm font-medium">
          Opening GST balance
          <input name="openingBalanceGst" defaultValue={party?.openingBalanceGst ?? "0"} required inputMode="decimal" className="rounded border border-slate-300 px-3 py-2 font-normal" />
        </label>
        <label className="grid gap-1 text-sm font-medium">
          Opening non-GST balance
          <input name="openingBalanceNonGst" defaultValue={party?.openingBalanceNonGst ?? "0"} required inputMode="decimal" className="rounded border border-slate-300 px-3 py-2 font-normal" />
        </label>
        <label className="grid gap-1 text-sm font-medium">
          Opening balance side
          <select name="openingBalanceSide" defaultValue={party?.openingBalanceSide ?? "THEY_OWE_ME"} className="rounded border border-slate-300 px-3 py-2 font-normal">
            <option value="THEY_OWE_ME">They owe me</option>
            <option value="I_OWE_THEM">I owe them</option>
          </select>
        </label>
        <label className="grid gap-1 text-sm font-medium">
          Opening balance date
          <input type="date" name="openingBalanceDate" defaultValue={party?.openingBalanceDate ?? today} required className="rounded border border-slate-300 px-3 py-2 font-normal" />
        </label>
      </fieldset>

      {state.error && <p role="alert" className="text-sm text-red-700">{state.error}</p>}
      {state.success && <p role="status" className="text-sm text-green-700">{state.success}</p>}
      <div>
        <button type="submit" disabled={pending} className="rounded bg-slate-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-60">
          {pending ? "Saving..." : party ? "Save party" : "Add party"}
        </button>
      </div>
    </form>
  );
}
