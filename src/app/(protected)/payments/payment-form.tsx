"use client";

import { useEffect, useState } from "react";
import { useActionState } from "react";
import Link from "next/link";
import { normalPaymentDirection } from "@/lib/party-logic";
import { useFormDraft } from "@/lib/use-form-draft";
import { savePayment } from "./actions";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/input";
import { Card, CardHead } from "@/components/ui/card";

type State = { error?: string; success?: string };
type PartyType = "SUPPLIER" | "CUSTOMER";
type Direction = "IN" | "OUT";
type Bucket = "GST" | "NON_GST";

interface PartyOption {
  id: string;
  name: string;
  type: PartyType;
}

export interface InitialPayment {
  id: string;
  partyId: string;
  date: string;
  amount: string;
  direction: Direction;
  bucket: Bucket;
  isRefund: boolean;
  note: string;
}

export function PaymentForm({
  parties,
  today,
  initial
}: {
  parties: PartyOption[];
  today: string;
  initial?: InitialPayment;
}) {
  const [state, action, pending] = useActionState<State, FormData>(savePayment, {});
  const initialParty = parties.find((entry) => entry.id === initial?.partyId) ?? parties[0];
  const [partyId, setPartyId] = useState(initial?.partyId ?? parties[0]?.id ?? "");
  const [date, setDate] = useState(initial?.date ?? today);
  const [amount, setAmount] = useState(initial?.amount ?? "");
  const [direction, setDirection] = useState<Direction>(
    initial?.direction ?? (initialParty ? normalPaymentDirection(initialParty.type) : "IN")
  );
  const [bucket, setBucket] = useState<Bucket>(initial?.bucket ?? "GST");
  const [isRefund, setIsRefund] = useState(initial?.isRefund ?? false);
  const [note, setNote] = useState(initial?.note ?? "");

  const snapshot = { partyId, date, amount, direction, bucket, isRefund, note };
  const { pendingDraft, restore, discard, clearDraft } = useFormDraft(
    initial ? `payment-${initial.id}` : "payment-new",
    snapshot,
    (restored) => {
      setPartyId(restored.partyId);
      setDate(restored.date);
      setAmount(restored.amount);
      setDirection(restored.direction);
      setBucket(restored.bucket);
      setIsRefund(restored.isRefund);
      setNote(restored.note);
    }
  );

  useEffect(() => {
    if (state.success) clearDraft();
  }, [state.success, clearDraft]);

  const party = parties.find((entry) => entry.id === partyId);
  const normalDirection = party ? normalPaymentDirection(party.type) : "IN";
  const directionIsNormal = direction === normalDirection;

  function selectParty(nextId: string) {
    setPartyId(nextId);
    const next = parties.find((entry) => entry.id === nextId);
    if (next) setDirection(normalPaymentDirection(next.type));
  }

  const payload = {
    ...(initial ? { id: initial.id } : {}),
    partyId,
    date,
    amount: amount.trim(),
    direction,
    bucket,
    isRefund,
    note: note.trim()
  };

  return (
    <form action={action} className="grid gap-4">
      <input type="hidden" name="payload" value={JSON.stringify(payload)} />

      {pendingDraft && (
        <div className="rounded border border-amber-200 bg-amber-50 p-4">
          <p className="font-medium text-amber-800">An unsaved draft was found.</p>
          <div className="mt-3 flex gap-2">
            <Button variant="danger" onClick={restore}>
              Restore unsaved draft
            </Button>
            <Button variant="ghost" onClick={discard}>
              Discard
            </Button>
          </div>
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-3">
        <Select label="Party" name="party" value={partyId} onChange={(event: React.ChangeEvent<HTMLSelectElement>) => selectParty(event.target.value)} required>
          {parties.length === 0 && <option value="">No active parties</option>}
          {parties.map((entry) => (
            <option key={entry.id} value={entry.id}>
              {entry.name} ({entry.type === "CUSTOMER" ? "Customer" : "Supplier"})
            </option>
          ))}
        </Select>
        <Input label="Date" name="date" type="date" value={date} onChange={(event) => setDate(event.target.value)} required />
        <Input label="Amount" name="amount" value={amount} onChange={(event) => setAmount(event.target.value)} required inputMode="decimal" placeholder="0.00" unit="₹" />
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <Select label="Direction" name="direction" value={direction} onChange={(event: React.ChangeEvent<HTMLSelectElement>) => setDirection(event.target.value as Direction)}>
          <option value="IN">Money in</option>
          <option value="OUT">Money out</option>
        </Select>
        <Select label="Bucket" name="bucket" value={bucket} onChange={(event: React.ChangeEvent<HTMLSelectElement>) => setBucket(event.target.value as Bucket)}>
          <option value="GST">GST</option>
          <option value="NON_GST">Non-GST</option>
        </Select>
      </div>

      <div className="flex items-center gap-2 pt-2 small">
        <input type="checkbox" checked={isRefund} onChange={(event) => setIsRefund(event.target.checked)} id="refund" />
        <label htmlFor="refund" className="font-medium">Refund (opposite direction)</label>
      </div>

      {!directionIsNormal && !isRefund && (
        <p className="mt-2 text-sm text-red-700">
          {party?.type === "CUSTOMER"
            ? "A customer payment normally comes IN. Tick Refund for a payment going OUT."
            : "A supplier payment normally goes OUT. Tick Refund for a payment coming IN."}
        </p>
      )}

      <Textarea
        label="Note (optional)"
        name="note"
        value={note}
        onChange={(event: React.ChangeEvent<HTMLTextAreaElement>) => setNote(event.target.value)}
        rows={2}
        maxLength={500}
        className="col-span-full sm:col-span-2"
      />

      {state.error && <p role="alert" className="text-sm text-red-700">{state.error}</p>}
      {state.success && (
        <p role="status" className="mt-3 text-sm text-green-700">
          {state.success} <Link href="/payments" className="underline hover:text-blue-900">Back to payments</Link>
        </p>
      )}
      <div>
        <Button variant="primary" type="submit" disabled={pending || Boolean(state.success)}>
          {pending ? "Saving…" : initial ? "Save changes" : "Save payment"}
        </Button>
      </div>
    </form>
  );
}
