/** Productos internos (reinicios de contador, envase sistema): no son mercadería. */
export function esProductoSistema(p) {
  const codigo = String(p?.codigo || '')
    .trim()
    .toUpperCase()
  if (!codigo) return false
  if (codigo === 'ENVASE') return true
  if (codigo.startsWith('REINICIO-')) return true
  return false
}

/** Productos elaborados (ej. café máquina): se venden sin controlar ni descontar stock. */
export function productoNoControlaStock(p) {
  if (!p) return false
  const v = p.no_controla_stock
  return v === true || v === 1 || v === '1' || v === 't' || v === 'true'
}

export function productoNoVerificaVencimiento(p) {
  if (!p) return false
  const v = p.no_verifica_vencimiento
  return v === true || v === 1 || v === '1' || v === 't' || v === 'true'
}

export function fechaVencimientoISO(valor) {
  if (!valor) return ''
  const m = String(valor).match(/^(\d{4}-\d{2}-\d{2})/)
  return m ? m[1] : ''
}

export function fmtFechaVencimiento(p) {
  if (productoNoVerificaVencimiento(p)) return 'No verifica'
  const iso = fechaVencimientoISO(p?.fecha_vencimiento)
  if (!iso) return '—'
  const [y, mo, d] = iso.split('-')
  return `${d}/${mo}/${y}`
}

export function vencimientoVencido(p) {
  if (productoNoVerificaVencimiento(p)) return false
  const iso = fechaVencimientoISO(p?.fecha_vencimiento)
  if (!iso) return false
  const hoy = new Date()
  const hoyIso = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Argentina/Buenos_Aires',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(hoy)
  return iso < hoyIso
}

/** Tope práctico de cantidad en carrito cuando no hay control de stock. */
export const MAX_CANTIDAD_SIN_STOCK = 9999

/** Detecta nombres tipo "Cafe (maquina)" para sugerir el flag al editar. */
export function esNombreCafeMaquina(nombre) {
  const n = String(nombre || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
  if (!n) return false
  if (n.includes('cafe') && n.includes('maquin')) return true
  return false
}
