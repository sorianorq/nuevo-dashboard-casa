import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BackToBalance } from "@/components/layout/back-link";
import { PageHeader } from "@/components/layout/page-header";
import { PageSkeleton } from "@/components/layout/page-skeleton";
import { AccountsManager } from "@/components/movimientos/accounts-manager";
import { BankConnections, BankSetupNeeded } from "@/components/movimientos/bank-connections";
import { isOwner, OWNER_LABEL } from "@/lib/balance";
import { bankConfigured, listBanks, type Aspsp } from "@/lib/banking/enable-banking";
import { getDataContext, linkableAccounts, listAccountsWithCounts, listBankConnections } from "@/lib/data";

type Props = PageProps<"/balances/[owner]/bancos">;

export const metadata: Metadata = { title: "Bancos" };

const MESSAGES: Record<string, string> = {
  cancelado: "No se ha dado el permiso en el banco. No se ha conectado nada.",
  vuelta: "La vuelta del banco no corresponde a ninguna conexión pendiente. Vuelve a intentarlo.",
  permiso: "El banco no ha dado el permiso. Vuelve a intentarlo.",
  banco: "El banco no ha respondido bien al conectar. Vuelve a intentarlo en un rato.",
};

/** Bancos de un Balance: sus conexiones y sus cuentas. */
export default function Page(props: Props) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Content {...props} />
    </Suspense>
  );
}

async function Content({ params, searchParams }: Props) {
  const [{ owner }, sp] = await Promise.all([params, searchParams]);
  if (!isOwner(owner)) notFound();
  const ctx = await getDataContext(owner);
  const [connections, accounts, linkable, { banks, banksError }] = await Promise.all([
    listBankConnections(ctx),
    listAccountsWithCounts(ctx),
    linkableAccounts(ctx),
    loadBanks(),
  ]);
  const error = typeof sp.error === "string" ? (MESSAGES[sp.error] ?? MESSAGES.banco) : null;
  const justConnected = typeof sp.conectado === "string" ? sp.conectado : null;
  // Banco con el que está conectada cada cuenta.
  const names: Record<string, string> = {};
  for (const l of connections.links) {
    const s = connections.sessions.find((x) => x.id === l.sessionId);
    if (s) names[l.accountId] = s.aspsp;
  }

  return (
    <div className="mx-auto max-w-3xl">
      <BackToBalance owner={owner} />
      <PageHeader title={`Bancos de ${OWNER_LABEL[owner]}`} />
      <div className="space-y-8">
        {bankConfigured() ? (
          <BankConnections
            owner={owner}
            banks={banks}
            banksError={banksError}
            sessions={connections.sessions}
            links={connections.links}
            accounts={linkable}
            error={error}
            justConnected={justConnected}
          />
        ) : (
          <BankSetupNeeded />
        )}
        <AccountsManager accounts={accounts} owner={owner} banks={names} />
      </div>
    </div>
  );
}

async function loadBanks(): Promise<{ banks: Aspsp[]; banksError: string | null }> {
  if (!bankConfigured()) return { banks: [], banksError: null };
  try {
    return { banks: await listBanks("ES"), banksError: null };
  } catch (e) {
    console.error(e);
    return { banks: [], banksError: `No se ha podido cargar la lista de bancos. ${e instanceof Error ? e.message : ""}` };
  }
}
