/** Colour of a due date: red = late, yellow = due today, otherwise the normal text colour. Pass no date for finished work. */
export default function dueClass(date, late, normal = '') {
  if (late) return 'font-semibold text-danger-600'
  if (date) {
    const d = typeof date === 'string' && date.length === 10 ? new Date(`${date}T00:00:00`) : new Date(date)
    if (d.toDateString() === new Date().toDateString()) return 'font-semibold text-sun-600'
  }
  return normal
}
