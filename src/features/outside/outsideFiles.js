export const FILES = '.pdf,.tif,.tiff,.jpg,.jpeg,.png'
export const MAX_MB = 10

/** A message when one file is over the limit, otherwise empty. */
export function tooLarge(files) {
  const big = files.find((f) => f.size > MAX_MB * 1024 * 1024)
  return big ? `${big.name} is larger than ${MAX_MB} MB.` : ''
}
