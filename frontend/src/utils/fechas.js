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
