// Photos du chantier : réduites à 2000 px et recompressées en JPEG avant l'envoi (réseaux mobiles lents, forfaits limités).
// Le format HEIC des iPhone est converti au passage par le navigateur.
const MAX = 2000;
export async function shrink(file) {
  try {
    const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
    const scale = Math.min(1, MAX / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bmp.width * scale); canvas.height = Math.round(bmp.height * scale);
    canvas.getContext("2d").drawImage(bmp, 0, 0, canvas.width, canvas.height);
    bmp.close?.();
    const blob = await new Promise((ok) => canvas.toBlob(ok, "image/jpeg", 0.82));
    return blob || file;
  } catch {
    return file;
  }
}
// Position du téléphone (pour marquer les photos « prises sur le chantier »). Jamais bloquant : null si refusé.
export function position() {
  return new Promise((ok) => {
    if (!navigator.geolocation) return ok(null);
    navigator.geolocation.getCurrentPosition((p) => ok({ lat: p.coords.latitude, lng: p.coords.longitude }), () => ok(null), { enableHighAccuracy: true, timeout: 10000, maximumAge: 120000 });
  });
}
