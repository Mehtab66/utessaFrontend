import { api } from '../../shared/api/client'

const BASE = '/api/v1/suggestions'
const post = (path) => api(`${BASE}${path}`, { method: 'POST' }).catch(() => { /* only a count */ })

/** Someone looked at a module the practice does not have, so its suggestion can come first. */
export const looked = (module) => post(`/looked?module=${encodeURIComponent(module)}`)
export const clickedSuggestion = (token) => post(`/clicked?token=${encodeURIComponent(token)}`)
