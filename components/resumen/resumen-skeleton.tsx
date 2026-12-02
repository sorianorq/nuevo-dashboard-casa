export function ResumenSkeleton() {
  return (
    <div aria-busy="true" aria-label="Cargando resumen" className="animate-pulse space-y-4 lg:space-y-5">
      <div className="flex flex-col gap-3 lg:flex-row lg:justify-between">
        <div className="mx-auto h-[52px] w-full max-w-md rounded-2xl bg-track lg:mx-0" />
        <div className="mx-auto h-[54px] w-60 rounded-2xl bg-track lg:mx-0" />
      </div>
      <div className="h-[200px] rounded-[24px] bg-track lg:h-[170px]" />
      <div className="h-[220px] fc-float sm:h-[88px]" />
      <div className="grid gap-4 lg:grid-cols-3 lg:gap-5">
        <div className="h-[360px] fc-float lg:col-span-2" />
        <div className="h-[360px] fc-float" />
      </div>
    </div>
  );
}
