/*
 * Small drawing + timing kit shared by the two welcome animations.
 * Every moving part gets one Web Animation that spans the whole scene, so a scene can be
 * played, paused or jumped to any moment. Pictures are ready-made SVG images: the browser only
 * moves and fades them, which keeps the scene smooth.
 * Names typed by people always go through `text` (textContent), never through markup.
 */
export const EASE = {
  out: 'cubic-bezier(.16,1,.3,1)',
  inOut: 'cubic-bezier(.76,0,.24,1)',
  in: 'cubic-bezier(.7,0,.84,0)',
  pop: 'cubic-bezier(.34,1.5,.64,1)',
}

const TILES = [['#BDEFF1', 44, 6], ['#2BB5BB', 82, 44], ['#0F7F86', 44, 82], ['#6FD3D8', 6, 44], ['#FFC83D', 44, 44]]
export const logoSvg = (size) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 120 120">${TILES.map(([c, x, y]) => `<rect x="${x}" y="${y}" width="32" height="32" rx="9" fill="${c}"/>`).join('')}</svg>`

export const gradient = (id, stops, x2 = 0, y2 = 1) =>
  `<linearGradient id="${id}" x1="0" y1="0" x2="${x2}" y2="${y2}">${stops.map(([at, color, alpha = 1]) => `<stop offset="${at}" stop-color="${color}" stop-opacity="${alpha}"/>`).join('')}</linearGradient>`

export function makeKit(duration, defs = '') {
  const animations = []
  const images = []

  /** steps: [time in ms, styles, easing to the next step] */
  function track(el, steps) {
    const frames = steps.map(([t, styles, easing]) => ({ ...styles, offset: Math.min(1, t / duration), easing: easing || 'linear' }))
    if (frames[0].offset > 0) frames.unshift({ ...steps[0][1], offset: 0, easing: 'linear' })
    if (frames.at(-1).offset < 1) frames.push({ ...steps.at(-1)[1], offset: 1 })
    const a = el.animate(frames, { duration, fill: 'both' })
    a.pause()
    animations.push(a)
    return a
  }

  /** `html` is only ever fixed markup from these files. */
  function box(parent, css, html = '') {
    const el = document.createElement('div')
    el.style.cssText = css
    if (html) el.innerHTML = html
    parent.append(el)
    return el
  }

  function text(parent, css, value) {
    const el = box(parent, css)
    el.textContent = value
    return el
  }

  function pic(parent, shapes, [x, y, w, h], quality = 1) {
    const el = document.createElement('img')
    el.alt = ''
    el.style.cssText = `left:${x}px;top:${y}px;width:${w}px;height:${h}px`
    el.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${w * quality}" height="${h * quality}" viewBox="${x} ${y} ${w} ${h}"><defs>${defs}</defs>${shapes}</svg>`)}`
    parent.append(el)
    images.push(el)
    return el
  }

  return { track, box, text, pic, animations, images }
}

/** Makes a name fit: smaller first, then two lines, then "…". Returns true when it needed two lines. */
export function fitText(el, maxWidth, from, to) {
  el.style.whiteSpace = 'nowrap'
  for (let size = from; size >= to; size -= 1) {
    el.style.fontSize = `${size}px`
    if (el.scrollWidth <= maxWidth) return false
  }
  Object.assign(el.style, {
    whiteSpace: 'normal', overflow: 'hidden', overflowWrap: 'anywhere', lineHeight: '1.18',
    display: '-webkit-box', webkitBoxOrient: 'vertical', webkitLineClamp: '2',
  })
  return true
}
