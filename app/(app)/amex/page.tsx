import type { Metadata } from "next";
import { Suspense } from "react";
import { AmexView } from "@/components/amex/amex-view";
import { PageHeader } from "@/components/layout/page-header";
import { PageSkeleton } from "@/components/layout/page-skeleton";
import { MonthSelect } from "@/components/resumen/month-select";
import { linkAmex } from "@/lib/amex/link";
import { getAmex, getAmexLive, getDataContext, getQuickAddData } from "@/lib/data";
import { formatMonth } from "@/lib/format";
import { compareYm, parseYm, todayIso, ymOf } from "@/lib/months";

export const metadata: Metadata = { title: "Amex" };

const PATH = "/amex";

/**
 * Módulo Amex (decisión de Ricardo, 14/12/2026): los gastos de la American
 * Express, en directo desde Sumanza y enlazados con lo guardado, con quién lo
 * paga, concepto y si está pendiente de abonar a Casa. Registro aparte: no
 * suma en ningún Balance (Casa paga el recibo mensual desde el banco).
 */
export default function Page(props: PageProps<"/amex">) {
  return (
    <>
      <PageHeader title="Amex" />
      <Suspense fallback={<PageSkeleton />}>
        <Content searchParams={props.searchParams} />
      </Suspense>
    </>
  );
}

async function Content({ searchParams }: { searchParams: PageProps<"/amex">["searchParams"] }) {
  const sp = await searchParams;
  // Sesión antes de leer la hora (con Cache Components, `new Date()` necesita un acceso dinámico previo).
  const ctx = await getDataContext();
  const today = todayIso();
  const currentYm = ymOf(today);
  const requested = parseYm(typeof sp.mes === "string" ? sp.mes : undefined);
  const ym = requested && compareYm(requested, currentYm) <= 0 ? requested : currentYm;

  const [data, live, form] = await Promise.all([getAmex(ctx, ym), getAmexLive(ym), getQuickAddData(ctx)]);
  // En directo desde Sumanza, enlazado con lo guardado; sin Sumanza, lo guardado.
  const rows = live.ok ? linkAmex(live.movements, data.month, live.edge) : data.month.map((payment) => ({ kind: "app" as const, payment }));

  return (
    <>
      <div className="mb-5 lg:mb-6">
        <MonthSelect ym={ym} minYm={{ year: currentYm.year - 2, month: 1 }} maxYm={currentYm} pathname={PATH} params={{}} />
      </div>
      <AmexView
        data={data}
        rows={rows}
        live={live.ok ? { ok: true, updatedAt: live.updatedAt } : { ok: false, error: live.error }}
        monthLabel={formatMonth(ym.year, ym.month)}
        methods={form.methods}
        concepts={form.concepts}
        history={form.history}
        defaultOwner="casa"
        defaultAmex
        today={today}
      />
    </>
  );
}
