import { OWNERS } from "@/lib/balance";

/** Los tres Balances se conocen de antemano; cualquier otro nombre da «no encontrado». */
export function generateStaticParams() {
  return OWNERS.map((owner) => ({ owner }));
}

export default function Layout({ children }: LayoutProps<"/balances/[owner]">) {
  return children;
}
