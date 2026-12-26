import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireSession } from "@/lib/session";
import { formatDateOnly, todayDateOnly } from "@/lib/dates";
import { PartyForm } from "../party-form";
import { PartyActiveToggle } from "../active-toggle";
import { CardHead } from "@/components/ui/card";
import { SectionHead } from "@/components/ui/section";

export const dynamic = "force-dynamic";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function EditPartyPage({ params }: { params: Promise<{ id: string }> }) {
  await requireSession();
  const { id } = await params;
  if (!UUID_PATTERN.test(id)) notFound();
  const party = await prisma.party.findUnique({ where: { id } });
  if (!party) notFound();

  return (
    <main className="page">
      <SectionHead title={party.name} desc={`${party.type === "CUSTOMER" ? "Customer" : "Supplier"} · ${party.isActive ? "Active" : "Archived"}`}>
        <Link href="/parties" className="text-sm text-muted-foreground underline hover:text-primary">Back to parties</Link>
      </SectionHead>

      <section className="section">
        <CardHead title="Edit party" desc="The party type cannot be changed after it is created." />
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

      <section className="section">
        <CardHead title={party.isActive ? "Archive" : "Reactivate"} desc="Archived parties are hidden from pickers on new entries but stay in history and reports." />
        <PartyActiveToggle id={party.id} isActive={party.isActive} />
      </section>
    </main>
  );
}
