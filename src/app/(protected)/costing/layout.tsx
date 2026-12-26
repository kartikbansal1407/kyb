import Link from "next/link";

export default function CostingLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <div className="print-hidden border-b border-slate-200 bg-slate-50 px-6 py-2">
        <nav className="mx-auto flex max-w-6xl flex-wrap items-center gap-4 text-sm text-slate-700">
          <Link href="/costing" className="font-semibold">Costing</Link>
          <Link href="/costing/batches">Batch costs</Link>
          <Link href="/costing/production-cost">Production cost</Link>
          <Link href="/costing/opening-stock">Opening stock cost</Link>
        </nav>
      </div>
      {children}
    </>
  );
}
