import Link from "next/link";
import { notFound } from "next/navigation";
import Decimal from "decimal.js";
import { prisma } from "@/lib/db";
import { requireSession } from "@/lib/session";
import { formatDateOnly } from "@/lib/dates";
import { amountInWords } from "@/lib/words";
import { isIntraState } from "@/lib/money";
import { PrintButton } from "../../print-button";

export const dynamic = "force-dynamic";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const GST_LABELS: Record<string, string> = {
  ZERO: "0%",
  FIVE: "5%",
  TWELVE: "12%",
  EIGHTEEN: "18%",
  TWENTY_EIGHT: "28%"
};

export default async function SaleInvoicePage({ params }: { params: Promise<{ id: string }> }) {
  await requireSession();
  const { id } = await params;
  if (!UUID_PATTERN.test(id)) notFound();

  const [sale, settings] = await Promise.all([
    prisma.sale.findUnique({
      where: { id },
      include: { party: true, items: { include: { product: true } } }
    }),
    prisma.settings.findUnique({ where: { id: 1 } })
  ]);
  if (!sale) notFound();

  const intraState = isIntraState(settings?.state ?? "", sale.placeOfSupplyState);
  const totals = sale.items.reduce(
    (acc, item) => ({
      taxable: acc.taxable.plus(item.taxableValue),
      cgst: acc.cgst.plus(item.cgst),
      sgst: acc.sgst.plus(item.sgst),
      igst: acc.igst.plus(item.igst)
    }),
    { taxable: new Decimal(0), cgst: new Decimal(0), sgst: new Decimal(0), igst: new Decimal(0) }
  );
  const hasWeight = sale.items.some((item) => item.weight !== null);
  const cancelled = Boolean(sale.deletedAt);

  return (
    <main className="relative mx-auto max-w-4xl p-6">
      {cancelled && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-10 flex items-center justify-center"
        >
          <span className="-rotate-12 text-7xl font-black tracking-[0.3em] text-red-600/20">CANCELLED</span>
        </div>
      )}

      <div className="print-hidden mb-4 flex items-center justify-between">
        <Link href="/sales" className="text-sm text-slate-600 underline">Back to sales</Link>
        <PrintButton />
      </div>

      <article className="rounded border border-slate-300 bg-white p-8 text-slate-900">
        <header className="flex items-start justify-between border-b border-slate-300 pb-4">
          <div>
            <h1 className="text-xl font-bold">{settings?.businessName || "KYB"}</h1>
            <p className="mt-1 whitespace-pre-line text-sm">{settings?.address}</p>
            <p className="text-sm">GSTIN: {settings?.gstin || "—"} · State: {settings?.state || "—"}</p>
          </div>
          <div className="text-right">
            <h2 className="text-lg font-bold">{sale.isGst ? "Tax Invoice" : "Bill"}</h2>
            <p className="mt-1 text-sm font-semibold">{sale.invoiceNo}</p>
            <p className="text-sm">Date: {formatDateOnly(sale.date)}</p>
            <p className="text-sm">Financial year: {sale.financialYear}</p>
            {cancelled && <p className="mt-1 text-sm font-bold text-red-700">CANCELLED</p>}
          </div>
        </header>

        <section className="mt-4 grid gap-4 text-sm sm:grid-cols-2">
          <div>
            <p className="font-semibold">Bill to</p>
            <p>{sale.party.name}</p>
            <p className="whitespace-pre-line">{sale.party.address}</p>
            <p>Phone: {sale.party.phone}</p>
            <p>GSTIN: {sale.party.gstin || "—"}</p>
            <p>State: {sale.party.state}</p>
          </div>
          <div className="sm:text-right">
            <p><span className="font-semibold">Place of supply:</span> {sale.placeOfSupplyState}</p>
            <p><span className="font-semibold">GST bill:</span> {sale.isGst ? "Yes" : "No"}</p>
            <p><span className="font-semibold">Prices include GST:</span> {sale.pricesIncludeGst ? "Yes" : "No"}</p>
          </div>
        </section>

        <div className="mt-6 overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-y border-slate-300 bg-slate-50">
                <th className="px-2 py-2">#</th>
                <th className="px-2 py-2">Description</th>
                <th className="px-2 py-2">HSN</th>
                <th className="px-2 py-2 text-right">Qty (pcs)</th>
                {hasWeight && <th className="px-2 py-2 text-right">Weight</th>}
                <th className="px-2 py-2 text-right">Price</th>
                <th className="px-2 py-2 text-right">Taxable</th>
                {sale.isGst && <th className="px-2 py-2 text-right">GST</th>}
                {sale.isGst && <th className="px-2 py-2 text-right">Tax</th>}
                <th className="px-2 py-2 text-right">Line total</th>
              </tr>
            </thead>
            <tbody>
              {sale.items.map((item, index) => {
                const tax = item.cgst.plus(item.sgst).plus(item.igst);
                return (
                  <tr key={item.id} className="border-b border-slate-200">
                    <td className="px-2 py-2">{index + 1}</td>
                    <td className="px-2 py-2">{item.product.name} — {item.product.color}</td>
                    <td className="px-2 py-2">{item.product.hsnCode}</td>
                    <td className="px-2 py-2 text-right font-mono">{item.qty.toString()}</td>
                    {hasWeight && <td className="px-2 py-2 text-right font-mono">{item.weight ? item.weight.toString() : "—"}</td>}
                    <td className="px-2 py-2 text-right font-mono">{item.price.toFixed(2)}</td>
                    <td className="px-2 py-2 text-right font-mono">{item.taxableValue.toFixed(2)}</td>
                    {sale.isGst && <td className="px-2 py-2 text-right">{GST_LABELS[item.gstRate] ?? item.gstRate}</td>}
                    {sale.isGst && <td className="px-2 py-2 text-right font-mono">{tax.toFixed(2)}</td>}
                    <td className="px-2 py-2 text-right font-mono">{item.lineTotal.toFixed(2)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="mt-6 ml-auto grid w-full max-w-xs gap-1 text-sm">
          <div className="flex justify-between"><span>Taxable value</span><span className="font-mono">{totals.taxable.toFixed(2)}</span></div>
          {sale.isGst && intraState && (
            <>
              <div className="flex justify-between"><span>CGST</span><span className="font-mono">{totals.cgst.toFixed(2)}</span></div>
              <div className="flex justify-between"><span>SGST</span><span className="font-mono">{totals.sgst.toFixed(2)}</span></div>
            </>
          )}
          {sale.isGst && !intraState && (
            <div className="flex justify-between"><span>IGST</span><span className="font-mono">{totals.igst.toFixed(2)}</span></div>
          )}
          <div className="flex justify-between"><span>Round off</span><span className="font-mono">{sale.roundOff.toFixed(2)}</span></div>
          <div className="flex justify-between border-t border-slate-300 pt-1 font-bold">
            <span>Grand total</span><span className="font-mono">{sale.grandTotal.toFixed(2)}</span>
          </div>
        </div>

        <p className="mt-4 text-sm"><span className="font-semibold">Amount in words:</span> {amountInWords(sale.grandTotal)}</p>
      </article>
    </main>
  );
}
