const MAX_SIDE = 1600;

/** Las fotos del celular pesan varios megas; se reducen antes de subirlas. */
async function shrink(file: File): Promise<Blob> {
  const image = await createImageBitmap(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(image.width, image.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(image.width * scale);
  canvas.height = Math.round(image.height * scale);
  canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('empty'))),
      'image/jpeg',
      0.85,
    ),
  );
}

/** Devuelve el mensaje de error, o null si la foto quedó guardada. */
export async function uploadPhoto(serviceId: string, file: File): Promise<string | null> {
  try {
    const body = new FormData();
    body.set('photo', await shrink(file), 'cancha.jpg');
    const res = await fetch(`/api/fotos/${serviceId}`, { method: 'POST', body });
    if (res.ok) return null;
    return (await res.json()).message;
  } catch {
    return 'No pudimos leer esa foto. Prueba con otra en JPG o PNG';
  }
}
