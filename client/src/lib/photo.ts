const MAX_SIDE = 1280;
const unreadable = () => new Error('This photo could not be opened. Try a JPG or PNG.');

/** Shrinks a phone photo before upload: faster on mobile data, and well under the server's size limit. */
async function shrinkPhoto(file: File): Promise<Blob> {
  const image = await createImageBitmap(file).catch(() => null);
  if (!image) throw unreadable();
  const scale = Math.min(1, MAX_SIDE / Math.max(image.width, image.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(image.width * scale);
  canvas.height = Math.round(image.height * scale);
  canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85));
  if (!blob) throw unreadable();
  return blob;
}

/** The photo as the server expects it. */
export async function photoForm(file: File): Promise<FormData> {
  const form = new FormData();
  form.append('photo', await shrinkPhoto(file), 'photo.jpg');
  return form;
}
