const TZ_AR = 'America/Argentina/Buenos_Aires'

/** Fecha calendario en Argentina YYYY-MM-DD (no UTC del navegador/servidor). */
export function fechaLocalISO(d = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: TZ_AR,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(d)
}

export const hoyLocalISO = fechaLocalISO

export function sumarDiasISO(iso, dias) {
  const raw = String(iso || '')
  const m = raw.match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (!m) return null
  const dt = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])))
  dt.setUTCDate(dt.getUTCDate() + Number(dias || 0))
  return dt.toISOString().slice(0, 10)
}
