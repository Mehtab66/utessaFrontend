import { EASE, fitText, gradient, logoSvg, makeKit } from './motion'

/*
 * Sign-up animation. A card with the practice name, the person's name and the chosen modules
 * touches a reader; frosted doors slide open and the real dashboard is right behind them.
 * The door opening has the same shape as the screen, so the dashboard grows to fill it exactly.
 */
const MODULES = {
  crm: ['Patient Access', 'Leads, referrals and visits'],
  ops: ['Operations', 'Credentialing, training and vendors'],
  mkt: ['Marketing', 'Reviews, campaigns and outreach'],
  tc: ['Time Clock', 'Hours, time off and payroll'],
  pm: ['Projects', 'Tasks and team plans'],
}
const WORKSPACE = ['Your workspace', 'Home, calendar and notes']

const DEFS = [
  gradient('st', [[0, '#0F5F67'], [1, '#063E45']]),
  gradient('gr', [[0, '#55617F'], [1, '#1B2243']]),
  gradient('sp', [[0, '#FFE9B8', 0.8], [1, '#FFE9B8', 0]]),
  gradient('fn', [[0, '#1A2450'], [1, '#0F1638']]),
  gradient('fd', [[0, '#CFEFF2'], [0.6, '#FFF1D2'], [1, '#FFDFA6']]),
  '<radialGradient id="lp"><stop offset="0" stop-color="#FFFBEA" stop-opacity=".95"/><stop offset=".3" stop-color="#FFF0C2" stop-opacity=".4"/><stop offset="1" stop-color="#FFF0C2" stop-opacity="0"/></radialGradient>',
].join('')
const CHIP = '<div style="left:0;right:0;top:18px;height:1px;background:#9B7110"></div><div style="left:16px;top:0;bottom:0;width:1px;background:#9B7110"></div><div style="left:33px;top:0;bottom:0;width:1px;background:#9B7110"></div>'
const TICK = '<svg style="left:0;top:9px" width="32" height="32" viewBox="0 0 28 28"><circle cx="14" cy="14" r="13" fill="#03767E"/><path d="M8.5 14.5l4 4 7.5-8.5" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>'
const HEAD = 'font-family:var(--font-heading);font-weight:600;letter-spacing:-.02em;'
const BODY = 'font-family:var(--font-sans);'

export function accessCard({ root, page, width, height, practice, person, modules }) {
  const rows = modules.length ? modules.map((id) => MODULES[id]).filter(Boolean) : [WORKSPACE]
  const n = rows.length
  const print = 1300, each = 600
  const tap = Math.max(2900, print + n * each + 500), open = tap + 850, zoom = open + 750, end = zoom + 1250
  const duration = end + 250
  const { track, box, text, pic, animations, images } = makeKit(duration, DEFS)

  /* The scene is drawn in its own units and scaled to the screen; tall screens get their own layout. */
  const tall = width / height < 1.05
  const SW = tall ? Math.max(440, (900 * width) / height) : Math.max(1280, (640 * width) / height)
  const scale = width / SW, SH = height / scale
  const W = SW * (tall ? 0.62 : 0.5625), H = (SH * W) / SW
  const X = (SW - W) / 2, Y = tall ? 150 : SH * 0.236, G = Y + H, HW = W / 2, mid = X + HW
  const S = SW / W

  const stage = box(root, `left:0;top:0;width:${SW}px;height:${SH}px;transform:scale(${scale});transform-origin:0 0;overflow:hidden`)
  const scene = box(stage, 'inset:0')
  track(scene, [[end - 200, { opacity: 1 }], [end + 80, { opacity: 0 }]])
  const world = box(scene, 'inset:0;transform-origin:0 0;will-change:transform')
  track(world, [
    [0, { transform: 'translate(0px,0px) scale(1)' }],
    [zoom, { transform: 'translate(0px,0px) scale(1)' }, EASE.inOut],
    [end, { transform: `translate(${-X * S}px,${-Y * S}px) scale(${S})` }]])

  /* The real app, waiting behind the doors */
  page.style.transformOrigin = '0 0'
  const small = `translate(${X * scale}px,${Y * scale}px) scale(${1 / S})`
  track(page, [[0, { transform: small }], [zoom, { transform: small }, EASE.inOut], [end, { transform: 'translate(0px,0px) scale(1)' }]])

  /* Frosted doors: brighter with every printed module */
  const door = (x, handle) => {
    const area = [x, Y, HW, H]
    const el = box(world, `left:${x}px;top:${Y}px;width:${HW}px;height:${H}px`)
    const layer = (shapes) => { const p = pic(el, shapes, area, 1.5); p.style.left = p.style.top = '0'; return p }
    layer(`<rect x="${x}" y="${Y}" width="${HW}" height="${H}" fill="url(#fn)"/>`)
    track(layer(`<rect x="${x}" y="${Y}" width="${HW}" height="${H}" fill="url(#fd)"/><circle cx="${mid}" cy="${Y + H / 2}" r="${W * 0.46}" fill="url(#lp)"/>`), [
      [print, { opacity: 0.06 }],
      ...rows.map((_, i) => [print + i * each + 450, { opacity: 0.06 + (0.5 * (i + 1)) / n }]),
      [tap + 130, { opacity: 0.6 }], [tap + 650, { opacity: 1 }]])
    layer(`<path d="M${x} ${Y + H * 0.47}L${x + HW * 0.3} ${Y}H${x + HW * 0.47}L${x} ${Y + H * 0.72}ZM${x + HW * 0.42} ${Y + H}L${x + HW} ${Y + H * 0.08}V${Y + H * 0.2}L${x + HW * 0.52} ${Y + H}Z" fill="#fff" opacity=".12"/><rect x="${x + 4}" y="${Y + 4}" width="${HW - 8}" height="${H - 8}" fill="none" stroke="#171B36" stroke-width="8"/><path d="M${handle} ${Y + H / 2 - 62}v124" stroke="#E9EDF7" stroke-width="7" stroke-linecap="round"/>`)
    return el
  }
  const slide = (el, by) => track(el, [[open, { transform: 'translateX(0px)' }, EASE.inOut], [open + 1000, { transform: `translateX(${by}px)` }]])
  slide(door(X, mid - 26), -HW)
  slide(door(mid, mid + 26), HW)

  /* Stone front, ground, canopy and sign */
  const R = X + W, seams = [0.22, 0.48, 0.74].map((f) => G * f)
  pic(world, `<path d="M0 0H${SW}V${G}H${R}V${Y}H${X}V${G}H0Z" fill="url(#st)"/>
    ${seams.map((y) => `<path d="M0 ${y}H${y < Y ? SW : X}${y < Y ? '' : `M${R} ${y}H${SW}`}" stroke="#000" stroke-opacity=".2" stroke-width="2"/>`).join('')}
    <path d="M${X / 2} 0V${G}M${SW - X / 2} 0V${G}" stroke="#000" stroke-opacity=".16" stroke-width="2"/>
    <rect y="${G}" width="${SW}" height="${SH - G}" fill="url(#gr)"/>
    ${Array.from({ length: 13 }, (_, i) => `<path d="M${SW / 2 + (i - 6) * SW * 0.086} ${G}L${SW / 2 + (i - 6) * SW * 0.156} ${SH}" stroke="#fff" stroke-opacity=".08"/>`).join('')}
    <rect x="${X - 34}" y="${Y - 26}" width="${W + 68}" height="20" fill="#EEF1F7"/><rect x="${X - 34}" y="${Y - 6}" width="${W + 68}" height="8" fill="#0D1130"/>`, [0, 0, SW, SH])
  const signMid = tall ? 90 : (Y - 26) / 2
  track(pic(world, `<ellipse cx="${SW / 2}" cy="${signMid}" rx="${SW * 0.26}" ry="${signMid + 40}" fill="url(#lp)" opacity=".45"/>`, [0, 0, SW, Y + 40]),
    [[200, { opacity: 0 }], [1000, { opacity: 0.55 }], [tap + 130, { opacity: 0.55 }], [tap + 600, { opacity: 1 }]])
  const logoSize = tall ? 40 : 64
  const sign = box(world, `left:0;width:${SW}px;top:${signMid - 36}px;height:72px;display:flex;justify-content:center;align-items:center;gap:${tall ? 12 : 18}px`)
  box(sign, `position:relative;flex:none;width:${logoSize}px;height:${logoSize}px`, logoSvg(logoSize))
  const signName = text(sign, `position:relative;color:#fff;${HEAD}max-width:${SW - logoSize - (tall ? 60 : 240)}px`, practice)
  fitText(signName, SW - logoSize - (tall ? 60 : 240), tall ? 30 : 38, tall ? 19 : 24)
  track(sign, [[100, { opacity: 0.15 }], [900, { opacity: 1 }]])
  const spillOut = Math.min(X, 160)
  track(pic(world, `<path d="M${X} ${G}H${R}L${R + spillOut} ${SH}H${X - spillOut}Z" fill="url(#sp)"/>`, [0, G, SW, SH - G]),
    [[print, { opacity: 0 }], [tap, { opacity: 0.35 }], [open + 700, { opacity: 1 }]])

  /* Night, until the doors open */
  track(box(scene, 'inset:0;background:radial-gradient(ellipse at 50% 45%,rgba(9,14,46,.35),rgba(6,10,34,.82))'),
    [[0, { opacity: 1 }], [900, { opacity: 0.85 }], [tap + 130, { opacity: 0.7 }], [open + 300, { opacity: 0.12 }], [zoom + 500, { opacity: 0 }]])

  /* Card reader: on the wall, or on a post in front of the doors on tall screens */
  const rs = tall ? 0.54 : 1, rx = tall ? SW / 2 - 75 * rs : R + 36, ry = tall ? G + 8 : Y + H / 2 - 136
  if (tall) box(world, `left:${SW / 2 - 9}px;top:${ry + 60}px;width:18px;height:${SH - ry}px;background:linear-gradient(90deg,#39406A,#0D1124)`)
  const reader = box(world, `left:${rx}px;top:${ry}px;width:150px;height:248px;transform:scale(${rs});transform-origin:0 0`)
  ;[0, 170, 340].forEach((w) => track(box(reader, 'left:-35px;top:14px;width:220px;height:220px;border-radius:50%;border:2px solid #7DF0BC'),
    [[tap + 130 + w, { opacity: 0, transform: 'scale(.4)' }], [tap + 160 + w, { opacity: 0.8, transform: 'scale(.45)' }, EASE.out], [tap + 950 + w, { opacity: 0, transform: 'scale(1.9)' }]]))
  box(reader, 'inset:0;border-radius:24px;background:linear-gradient(150deg,#39406A,#0D1124 60%);box-shadow:0 26px 44px -12px rgba(0,0,0,.65),inset 0 1px 1px rgba(255,255,255,.4)')
  box(reader, 'inset:8px;border-radius:17px;background:linear-gradient(160deg,#1B2142,#080B1A)')
  box(reader, 'left:32px;top:76px', '<svg width="86" height="86" viewBox="0 0 90 90" fill="none" stroke="#D6DEF5" stroke-width="5" stroke-linecap="round"><path d="M26 34q9 11 0 24M40 25q17 20 0 42M54 16q25 29 0 60"/></svg>')
  const light = (color, steps) => track(box(reader, `left:36px;top:34px;width:78px;height:7px;border-radius:4px;background:${color};box-shadow:0 0 18px 3px ${color}`), steps)
  light('#FFC83D', [[0, { opacity: 0.4 }], [700, { opacity: 1 }], [1300, { opacity: 0.4 }], [1900, { opacity: 1 }], [tap + 120, { opacity: 1 }], [tap + 180, { opacity: 0 }]])
  light('#3DE09A', [[tap + 120, { opacity: 0 }], [tap + 190, { opacity: 1 }]])
  track(text(reader, `left:0;right:0;top:184px;text-align:center;font-weight:600;font-size:18px;color:#7DF0BC;${BODY}`, 'Welcome'), [[tap + 150, { opacity: 0 }], [tap + 330, { opacity: 1 }]])

  /* The card */
  const CW = tall ? Math.min(500, SW - 44) : 500
  const [CH, first, step] = { 1: [236, 134, 0], 2: [290, 122, 76], 3: [366, 116, 78], 4: [366, 116, 60] }[n] || [426, 116, 60]
  const cx = tall ? (SW - CW) / 2 : 210, cy = Y + H * (tall ? 0.45 : 0.5) - CH / 2
  const air = box(scene, 'inset:0;perspective:1300px')
  const shade = box(air, `left:${cx + 26}px;top:${cy + CH - 8}px;width:${CW - 52}px;height:48px;border-radius:50%;background:radial-gradient(ellipse,rgba(0,0,0,.55),transparent 70%)`)
  track(shade, [[250, { opacity: 0 }], [1100, { opacity: 0.9 }], [tap - 480, { opacity: 0.9 }], [tap - 260, { opacity: 0 }]])
  const card = box(air, `left:${cx}px;top:${cy}px;width:${CW}px;height:${CH}px;border-radius:20px;background:linear-gradient(135deg,#FFFFFF,#EDF6F8 55%,#D6EAED);overflow:hidden;will-change:transform`)
  box(card, 'left:0;top:0;bottom:0;width:14px;background:linear-gradient(#03767E,#024C51)')
  box(card, 'left:40px;top:28px;width:50px;height:50px', logoSvg(50))
  const hasChip = CW >= 460, nameWidth = CW - 104 - 28 - (hasChip ? 64 : 0)
  const cardName = text(card, `left:104px;top:27px;width:${nameWidth}px;color:#11143A;${HEAD}`, practice)
  const twoLines = fitText(cardName, nameWidth, 26, 18)
  if (twoLines) cardName.style.top = '20px'
  text(card, `left:104px;top:${twoLines ? 68 : 62}px;width:${nameWidth}px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:500;font-size:16px;line-height:22px;color:#424A73;${BODY}`, person)
  if (hasChip) box(card, 'right:28px;top:34px;width:50px;height:38px;border-radius:7px;background:linear-gradient(135deg,#FFE08A,#D9A21B)', CHIP)
  box(card, 'left:40px;right:28px;top:100px;height:1px;background:#B9CCD6')
  rows.forEach(([name, does], i) => {
    const row = box(card, `left:40px;top:${first + i * step}px;width:${CW - 60}px;height:54px`, TICK)
    text(row, `left:48px;top:0;font-weight:600;font-size:21px;line-height:27px;color:#11143A;white-space:nowrap;${BODY}`, name)
    text(row, `left:48px;top:27px;font-weight:500;font-size:16px;line-height:22px;color:#424A73;white-space:nowrap;${BODY}`, does)
    track(row, [[print + i * each, { opacity: 0, clipPath: 'inset(0 100% 0 0)' }, EASE.out], [print + i * each + 500, { opacity: 1, clipPath: 'inset(0 0% 0 0)' }]])
  })
  track(box(card, 'left:-200px;top:-80px;width:130px;height:600px;background:linear-gradient(90deg,transparent,rgba(255,255,255,.95),transparent)'),
    [[tap - 700, { transform: 'translateX(0px) rotate(20deg)' }, EASE.inOut], [tap + 100, { transform: 'translateX(860px) rotate(20deg)' }]])
  const at = (x, y, z, a, b, c) => ({ transform: `translate3d(${x}px,${y}px,${z}px) rotateX(${a}deg) rotateY(${b}deg) rotateZ(${c}deg)` })
  const dx = tall ? 0 : rx + 75 - 80 - (cx + CW / 2), dy = tall ? ry + 70 - (cy + CH) : 0
  track(card, [
    [100, at(-60, SH - cy + 80, 0, 50, -30, -14), EASE.out],
    [1300, at(0, 0, 0, 5, tall ? 7 : 12, -2), 'ease-in-out'],
    [tap - 520, at(0, -6, 0, 3, tall ? -5 : -8, 0), EASE.inOut],
    [tap, tall ? at(0, dy, -140, -14, 0, 0) : at(dx, dy, -140, 0, -16, 0), 'ease-in-out'],
    [tap + 110, tall ? at(0, dy + 10, -200, -18, 0, 0) : at(dx + 12, dy, -210, 0, -10, 0), EASE.out],
    [tap + 480, at(tall ? 0 : -20, 0, 0, 3, tall ? 5 : 10, -1), EASE.in],
    [tap + 880, at(-90, SH - cy + 120, 120, -30, -10, -10)]])

  /* The message */
  const message = text(scene, `left:20px;width:${SW - 40}px;top:${tall ? SH - 42 : G + (SH - G) * 0.3}px;text-align:center;color:#fff;text-shadow:0 2px 14px rgba(7,11,36,.8);${HEAD}text-overflow:ellipsis;overflow:hidden`, `${practice} is open`)
  if (fitText(message, SW - 40, tall ? 25 : 36, tall ? 16 : 22)) { message.style.display = 'block'; message.style.whiteSpace = 'nowrap' }
  const caption = track(message, [[tap + 700, { opacity: 0, transform: 'translateY(16px)' }, EASE.out], [tap + 1100, { opacity: 1, transform: 'none' }], [zoom + 150, { opacity: 1, transform: 'none' }], [zoom + 500, { opacity: 0, transform: 'none' }]])

  return { animations, images, duration, still: tap + 480, caption: [caption, zoom] }
}
