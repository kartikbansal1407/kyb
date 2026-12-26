import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireSession } from "@/lib/session";
import { formatDateOnly, todayDateOnly } from "@/lib/dates";
import { PartyForm } from "../party-form";
import { PartyActiveToggle } from "../active-toggle";

export const dynamic = "force-dynamic";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function EditPartyPage({ params }: { params: Promise<{ id: string }> }) {
  await requireSession();
  const { id } = await params;
  if (!UUID_PATTERN.test(id)) notFound();
  const party = await prisma.party.findUnique({ where: { id } });
  if (!party) notFound();

  return (
    <main className="mx-auto max-w-5xl p-6">
      <Link href="/parties" className="text-sm text-slate-600 underline">Back to parties</Link>
      <h1 className="mt-3 text-2xl font-bold">{party.name}</h1>
      <p className="mt-1 text-sm text-slate-600">
        {party.type === "CUSTOMER" ? "Customer" : "Supplier"} · {party.isActive ? "Active" : "Archived"}
      </p>

      <section className="mt-6 rounded-lg border border-slate-200 bg-white p-5">
        <h2 className="text-base font-semibold">Edit party</h2>
        <p className="mb-3 mt-1 text-sm text-slate-600">The party type cannot be changed after it is created.</p>
        <PartyForm
          today={formatDateOnly(todayDateOnly())}
          party={{
            id: party.id,
            type: party.type,
            name: party.name,
            phone: party.phone,
            gstin: party.gstin ?? "",
            address: party.address,
            state: party.state,
            openingBalanceGst: party.openingBalanceGst.toFixed(2),
            openingBalanceNonGst: party.openingBalanceNonGst.toFixed(2),
            openingBalanceSide: party.openingBalanceSide,
            openingBalanceDate: formatDateOnly(party.openingBalanceDate)
          }}
        />
      </section>

      <section className="mt-6 rounded-lg border border-slate-200 bg-white p-5">
        <h2 className="text-base font-semibold">{party.isActive ? "Archive" : "Reactivate"}</h2>
        <p className="mb-3 mt-1 text-sm text-slate-600">
          Archived parties are hidden from pickers on new entries but stay in history and reports.
        </p>
        <PartyActiveToggle id={party.id} isActive={party.isActive} />
      </section>
    </main>
  );
}
