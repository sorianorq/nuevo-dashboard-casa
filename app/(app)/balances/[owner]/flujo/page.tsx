import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { FlowEditor } from "@/components/flujo/flow-editor";
import { BackToBalance } from "@/components/layout/back-link";
import { PageHeader } from "@/components/layout/page-header";
import { PageSkeleton } from "@/components/layout/page-skeleton";
import { isOwner, OWNER_LABEL } from "@/lib/balance";
import { getFlow } from "@/lib/data";

type Props = PageProps<"/balances/[owner]/flujo">;

export const metadata: Metadata = { title: "Flujo de dinero" };

/** Flujo de dinero: un diagrama por Balance. */
export default function Page(props: Props) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Content {...props} />
    </Suspense>
  );
}

async function Content({ params }: Props) {
  const { owner } = await params;
  if (!isOwner(owner)) notFound();
  const flow = await getFlow(owner);
  return (
    <>
      <BackToBalance owner={owner} />
      <PageHeader title={`Flujo de dinero de ${OWNER_LABEL[owner]}`} />
      <FlowEditor key={owner} owner={owner} initial={flow} />
    </>
  );
}
