import { EASE, fitText, makeKit } from './motion'

/*
 * Added-module animation. The logo unfolds, the new modules light up beside it, and the page the
 * person was on opens through the yellow tile.
 */
const NAMES = { crm: 'Patient Access', ops: 'Operations', mkt: 'Marketing', tc: 'Time Clock', pm: 'Projects' }
const TILES = [['#BDEFF1', 0, -1, 'crm'], ['#2BB5BB', 1, 0, 'ops'], ['#0F7F86', 0, 1, 'tc'], ['#6FD3D8', -1, 0, 'pm']]
const HEAD = 'font-family:var(--font-heading);font-weight:600;letter-spacing:-.02em;color:#fff;white-space:nowrap;font-size:28px;line-height:40px;'

export function logoOpens({ root, page, width, height, practice, modules }) {
  const added = modules.filter((id) => NAMES[id])
  const n = added.length
  const out = 750 + n * 380 + 700, zoom = out + 600, end = zoom + 1200, duration = end + 60
  const { track, box, text, animations, images } = makeKit(duration)

  const tall = width / height < 1.05
  const SW = Math.max(tall ? 440 : 1280, ((tall ? 780 : 560) * width) / height), scale = width / SW, SH = height / scale, cx = SW / 2, cy = SH / 2 - (tall ? 60 : 0)
  const S = ((Math.max(SW, SH) / 2 + (tall ? 60 : 0)) / 35) * 1.04
  const stage = box(root, `left:0;top:0;width:${SW}px;height:${SH}px;transform:scale(${scale});transform-origin:0 0;overflow:hidden`)
  root.style.background = '#11143A'

  /* The page itself is on top, showing only through a hole that is exactly the yellow tile. */
  Object.assign(page.style, { position: 'relative', zIndex: '10000' })
  const hole = (half, round) => {
    const h = half * scale
    return { clipPath: `inset(${cy * scale - h}px ${page.offsetWidth - cx * scale - h}px ${page.offsetHeight - cy * scale - h}px ${cx * scale - h}px round ${round * scale}px)` }
  }
  track(page, [[0, hole(35, 20)], [zoom, hole(35, 20), EASE.inOut], [end, hole(35 * S, 0)]])
  track(page, [[0, { opacity: 0 }], [zoom, { opacity: 0 }], [zoom + 450, { opacity: 1 }]])

  const group = box(stage, `left:${cx}px;top:${cy}px;width:0;height:0`)
  track(group, [[0, { transform: 'scale(1) rotate(0deg)' }], [out + 50, { transform: 'scale(1) rotate(0deg)' }, EASE.inOut], [zoom, { transform: 'scale(1) rotate(90deg)' }, EASE.inOut], [end, { transform: `scale(${S}) rotate(90deg)` }]])

  // Each module has its own tile; one without a tile of its own takes a free one.
  const owner = TILES.map(([, , , id]) => (added.includes(id) ? id : null))
  added.filter((id) => !owner.includes(id)).forEach((id) => { const free = owner.indexOf(null); if (free >= 0) owner[free] = id })
  TILES.forEach(([color, x, y], i) => {
    const id = owner[i], k = added.indexOf(id), start = id ? 750 + k * 380 : 750 + i * 70
    track(box(group, `left:-35px;top:-35px;width:70px;height:70px;border-radius:20px;background:${color}`),
      [[start, { transform: 'translate(0px,0px) scale(.6)' }, EASE.pop], [start + 520, { transform: `translate(${x * 83}px,${y * 83}px) scale(1)` }]])
    if (!id) return
    const place = tall ? `left:0;width:${SW}px;text-align:center;top:${cy + 146 + k * 42}px`
      : x > 0 ? `left:${cx + 145}px;top:${cy - 20}px`
        : x < 0 ? `right:${SW - cx + 145}px;top:${cy - 20}px`
          : `left:0;width:${SW}px;text-align:center;top:${cy + (y < 0 ? -176 : 136)}px`
    const from = `translate(${tall ? 0 : -x * 26}px,${tall ? 14 : -y * 20}px)`
    track(text(stage, `${place};${HEAD}`, NAMES[id]), [[start + 120, { opacity: 0, transform: from }, EASE.out], [start + 620, { opacity: 1, transform: 'translate(0px,0px)' }], [out, { opacity: 1, transform: 'translate(0px,0px)' }, EASE.in], [out + 300, { opacity: 0, transform: from }]])
  })
  track(box(group, 'left:-35px;top:-35px;width:70px;height:70px;border-radius:20px;background:#FFC83D'), [[100, { transform: 'scale(0)' }, EASE.pop], [600, { transform: 'scale(1)' }]])

  const caption = text(stage, `left:20px;width:${SW - 40}px;top:${tall ? cy + 160 + n * 42 : cy + 200}px;text-align:center;overflow:hidden;font-family:var(--font-sans);font-weight:500;color:#C8CDE2`, `${n > 1 ? 'New modules' : 'New module'} for ${practice}`)
  fitText(caption, SW - 40, 20, 15)
  track(caption, [[300, { opacity: 0 }], [900, { opacity: 1 }], [out + 200, { opacity: 1 }], [out + 450, { opacity: 0 }]])

  return { animations, images, duration, still: out - 20 }
}
