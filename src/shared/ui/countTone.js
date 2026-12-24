/** Colours for number boxes (left menu, Inbox, Phone): same dark number, yellow = "look here", red = late. */
export default function countTone(late) {
  return `text-ink-950 ${late ? 'bg-danger-200' : 'bg-sun-400'}`
}
