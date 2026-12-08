/** The API re-encodes uploads to WebP and accepts these formats up to 10 MB (docs/API.md §8.3). */
export const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'] as const
export const MAX_IMAGE_BYTES = 10 * 1024 * 1024
export const IMAGE_ACCEPT = IMAGE_TYPES.join(',')

const EXTENSIONS = /\.(jpe?g|png|webp|gif)$/i

/** Checked in the browser before uploading. Returns an error message, or null when the file is fine. */
export function validateImageFile(file: Pick<File, 'name' | 'size' | 'type'>): string | null {
  // Some systems report no MIME type; fall back to the extension then
  const typeOk = file.type ? (IMAGE_TYPES as readonly string[]).includes(file.type) : EXTENSIONS.test(file.name)
  if (!typeOk) return 'Use a JPEG, PNG, WebP or GIF image.'
  if (file.size > MAX_IMAGE_BYTES) return `The file is ${formatBytes(file.size)}. The limit is 10 MB.`
  if (file.size === 0) return 'The file is empty.'
  return null
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}
