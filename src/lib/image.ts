/** Crop a photo to a centered square and shrink it, so profile pictures upload fast on a phone. */
export async function squareThumb(file: File, size = 320): Promise<Blob> {
  const bmp = await createImageBitmap(file)
  const side = Math.min(bmp.width, bmp.height)
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d')!
  ctx.drawImage(bmp, (bmp.width - side) / 2, (bmp.height - side) / 2, side, side, 0, 0, size, size)
  bmp.close?.()
  return new Promise((ok, fail) => canvas.toBlob(b => (b ? ok(b) : fail(new Error('Could not read that photo'))), 'image/jpeg', 0.86))
}

/** Cut a square out of a loaded image (in the image's own pixels) and shrink it for a profile photo. */
export function cropSquare(img: HTMLImageElement, sx: number, sy: number, side: number, size = 320): Promise<Blob> {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  canvas.getContext('2d')!.drawImage(img, sx, sy, side, side, 0, 0, size, size)
  return new Promise((ok, fail) => canvas.toBlob(b => (b ? ok(b) : fail(new Error('Could not read that photo'))), 'image/jpeg', 0.88))
}
