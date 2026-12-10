import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { balancePath, OWNER_LABEL, type Owner } from "@/lib/balance";

/** «← Casa»: vuelta a la pantalla del Balance. */
export function BackToBalance({ owner }: { owner: Owner }) {
  return (
    <Link
      href={balancePath(owner)}
      className="mb-2 inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-brand hover:underline"
    >
      <ArrowLeft className="size-4" aria-hidden />
      {OWNER_LABEL[owner]}
    </Link>
  );
}
