/**
 * Reduce una foto en el navegador (lado largo `maxSide` px, JPEG) antes de
 * subirla: los móviles hacen fotos de varios MB.
 */
export async function compressPhoto(file: Blob, maxSide = 2400, quality = 0.85): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(img.naturalWidth * scale);
    canvas.height = Math.round(img.naturalHeight * scale);
    canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, "image/jpeg", quality));
    if (!blob) throw new Error("No se pudo preparar la foto.");
    return blob;
  } finally {
    URL.revokeObjectURL(url);
  }
}
