"use client";

import { useActionState } from "react";
import { updateBusinessDetails } from "./actions";
import { Input, Textarea } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

type State = { error?: string; success?: string };

export function BusinessForm({
  initial
}: {
  initial: {
    businessName: string;
    address: string;
    gstin: string;
    state: string;
    invoicePrefix: string;
  };
}) {
  const [state, action, pending] = useActionState<State, FormData>(updateBusinessDetails, {});

  return (
    <form action={action} className="grid max-w-2xl gap-4">
      <Input
        label="Business name"
        name="businessName"
        defaultValue={initial.businessName}
        required
        maxLength={200}
      />
      <Textarea
        label="Address"
        name="address"
        defaultValue={initial.address}
        rows={3}
        maxLength={1000}
      />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Input
          label="GSTIN (optional)"
          name="gstin"
          defaultValue={initial.gstin}
          maxLength={20}
        />
        <Input
          label="State"
          name="state"
          defaultValue={initial.state}
          required
          maxLength={100}
        />
      </div>
      <Input
        label="Invoice prefix"
        name="invoicePrefix"
        defaultValue={initial.invoicePrefix}
        required
        maxLength={20}
      />
      {state.error && (
        <p role="alert" className="rounded-lg border border-danger-border bg-danger-light px-3 py-2 text-sm text-danger">
          {state.error}
        </p>
      )}
      {state.success && (
        <p role="status" className="rounded-lg border border-success-border bg-success-light px-3 py-2 text-sm text-success">
          {state.success}
        </p>
      )}
      <div>
        <Button type="submit" variant="primary" loading={pending}>
          {pending ? "Saving…" : "Save business details"}
        </Button>
      </div>
    </form>
  );
}
