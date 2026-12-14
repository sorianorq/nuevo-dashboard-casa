import type { Metadata } from "next";
import { headers } from "next/headers";
import { Suspense } from "react";
import { AccountAndAmexCards } from "@/components/balances/balance-cards";
import { AmexView } from "@/components/amex/amex-view";
import { PageHeader } from "@/components/layout/page-header";
import { PageSkeleton } from "@/components/layout/page-skeleton";
import { MonthSelect } from "@/components/resumen/month-select";
import { linkAmex } from "@/lib/amex/link";
import {
  getAmex,
  getAmexLive,
  getAmexOwed,
  getDataContext,
  getQuickAddData,
  listBalanceAccounts,
  listBankBalances,
  type DataContext,
} from "@/lib/data";
import { compareYm, parseYm, todayIso, ymOf } from "@/lib/months";

export const metadata: Metadata = { title: "Amex" };

const PATH = "/amex";

/** Cuenta de Casa donde se carga la Amex (su saldo sale arriba). */
const CASA_ACCOUNT = "sabadell gasto";

/** Saldo de hoy de esa cuenta, con la IP y el navegador de quien mira; [] si no se puede leer. */
async function accountBalance(ctx: DataContext, accountId: string) {
  try {
    const h = await headers();
    const list = await listBankBalances(ctx, { ip: h.get("x-forwarded-for")?.split(",")[0]?.trim() || null, userAgent: h.get("user-agent") });
    return list.filter((b) => b.id === accountId);
  } catch (e) {
    console.error(e);
    return [];
  }
}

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
  // Contexto de Casa: la cuenta del saldo es de Casa.
  const ctx = await getDataContext("casa");
  const today = todayIso();
  const currentYm = ymOf(today);
  const requested = parseYm(typeof sp.mes === "string" ? sp.mes : undefined);
  const ym = requested && compareYm(requested, currentYm) <= 0 ? requested : currentYm;

  const [data, live, form, accounts] = await Promise.all([getAmex(ctx, ym), getAmexLive(ym), getQuickAddData(ctx), listBalanceAccounts(ctx)]);
  const account = accounts.find((a) => a.name.trim().toLowerCase() === CASA_ACCOUNT);
  // En directo desde Sumanza, enlazado con lo guardado; sin Sumanza, lo guardado.
  const rows = live.ok ? linkAmex(live.movements, data.month, live.edge) : data.month.map((payment) => ({ kind: "app" as const, payment }));

  return (
    <>
      <AccountAndAmexCards
        account={account?.name ?? "Sabadell Gasto"}
        linked={!!account?.linked}
        balances={account?.linked ? accountBalance(ctx, account.id) : Promise.resolve([])}
        owed={getAmexOwed()}
      />
      <div className="mb-5 lg:mb-6">
        <MonthSelect ym={ym} minYm={{ year: currentYm.year - 2, month: 1 }} maxYm={currentYm} pathname={PATH} params={{}} />
      </div>
      <AmexView
        data={data}
        rows={rows}
        live={live.ok ? { ok: true, updatedAt: live.updatedAt } : { ok: false, error: live.error }}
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
