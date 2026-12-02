import type { Metadata } from "next";
import { Suspense } from "react";
import { Eye, LogOut, Mail, Palette, ShieldCheck, type LucideIcon } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { PageSkeleton } from "@/components/layout/page-skeleton";
import { ThemePicker } from "@/components/layout/theme-picker";
import { Button } from "@/components/ui/button";
import { SectionIcon } from "@/components/resumen/stat-card";
import { getSession } from "@/lib/data";
import { ROLE_LABEL, allowedOwners, OWNER_LABEL } from "@/lib/balance";
import { signOut } from "../actions";

export const metadata: Metadata = { title: "Ajustes" };

export default function AjustesPage() {
  return (
    <>
      <PageHeader title="Ajustes" />
      <Suspense fallback={<PageSkeleton />}>
        <Account />
      </Suspense>
    </>
  );
}

async function Account() {
  const session = await getSession();
  return (
    <div className="max-w-lg fc-float">
      <dl className="divide-y">
        <Row icon={Mail} label="Usuario" value={session.email} />
        <Row icon={ShieldCheck} label="Rol" value={ROLE_LABEL[session.role]} />
        <Row
          icon={Eye}
          label="Balances visibles"
          value={allowedOwners(session.role).map((o) => OWNER_LABEL[o]).join(" · ")}
        />
      </dl>
      <div className="border-t px-5 py-4">
        <div className="mb-3 flex items-center gap-3 text-muted-foreground">
          <SectionIcon icon={Palette} />
          Apariencia
        </div>
        <ThemePicker />
      </div>
      <form action={signOut} className="border-t px-5 py-4">
        <Button type="submit" variant="outline" className="w-full sm:w-auto">
          <LogOut aria-hidden />
          Cerrar sesión
        </Button>
      </form>
    </div>
  );
}

function Row({ icon, label, value }: { icon: LucideIcon; label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-4 px-5 py-3.5">
      <dt className="flex items-center gap-3 text-muted-foreground">
        <SectionIcon icon={icon} />
        {label}
      </dt>
      <dd className="truncate font-semibold">{value}</dd>
    </div>
  );
}
