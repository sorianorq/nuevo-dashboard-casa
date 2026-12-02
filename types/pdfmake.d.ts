// Tipos mínimos de pdfmake 0.3 en el servidor (el paquete no trae los suyos).
declare module "pdfmake" {
  type Policy = ((path: string) => boolean) | undefined;
  const pdfmake: {
    sharedVirtualfs: { writeFileSync(name: string, content: Buffer): void };
    setFonts(fonts: Record<string, { normal: string; bold: string; italics: string; bolditalics: string }>): void;
    setUrlAccessPolicy(policy: Policy): void;
    setLocalAccessPolicy(policy: Policy): void;
    createPdf(doc: unknown): { getBuffer(): Promise<Buffer> };
  };
  export default pdfmake;
}

declare module "pdfmake/build/vfs_fonts" {
  const vfs: Record<string, string>;
  export default vfs;
}
