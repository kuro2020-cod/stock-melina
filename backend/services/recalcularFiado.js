import db from '../database/db.js'

const round2 = (n) => Math.round(Number(n) * 100) / 100
const round4 = (n) => Math.round(Number(n) * 10000) / 10000

function parseJson(value, fallback = null) {
  if (value == null) return fallback
  if (typeof value === 'object') return value
  try {
    return JSON.parse(value)
  } catch {
    return fallback
  }
}

function esEnvaseSistema(producto) {
  return (
    String(producto?.codigo || '')
      .trim()
      .toUpperCase() === 'ENVASE' ||
    String(producto?.nombre || '')
      .trim()
      .toUpperCase() === 'ENVASE'
  )
}

function precioActualLinea(mov) {
  const precioViejo = Number(mov.precio_unitario)
  const precioLista = Number(mov.precio_venta)
  const sinStock = Boolean(mov.no_controla_stock)
  const esEnvase = esEnvaseSistema(mov)

  if (esEnvase && sinStock && precioViejo < 0) {
    return precioViejo
  }
  if (!Number.isFinite(precioLista)) {
    return Number.isFinite(precioViejo) ? precioViejo : 0
  }
  return precioLista
}

function fiadoDeLinea(mov, subtotalNuevo, subtotalViejo) {
  const metodo = String(mov.metodo_pago || '').toLowerCase()
  if (metodo === 'fiado') {
    return subtotalNuevo
  }
  if (metodo !== 'mixto') {
    return 0
  }

  const desglose = parseJson(mov.pagos_desglose, {})
  const oldFiado = round2(desglose?.fiado || 0)
  if (oldFiado < 0.01) return 0
  if (subtotalViejo > 0.001) {
    return round2(subtotalNuevo * (oldFiado / subtotalViejo))
  }
  return oldFiado
}

export function recalcularFiadoDesdeMovimientos(movimientos) {
  const movs = (Array.isArray(movimientos) ? movimientos : []).filter(Boolean)
  if (!movs.length) return null

  const items = []
  let monto = 0

  for (const mov of movs) {
    const cantidad = round4(mov.cantidad)
    const precioViejo = Number(mov.precio_unitario)
    const precioActual = precioActualLinea(mov)
    const subtotalNuevo = round2(cantidad * precioActual)
    const subtotalViejo = round2(cantidad * (Number.isFinite(precioViejo) ? precioViejo : precioActual))
    const fiadoLinea = fiadoDeLinea(mov, subtotalNuevo, subtotalViejo)

    if (fiadoLinea < 0.01 && fiadoLinea > -0.01) continue

    monto = round2(monto + fiadoLinea)
    const precioViejoUnit = Number.isFinite(precioViejo) ? precioViejo : precioActual
    const fiadoLineaViejo = fiadoDeLinea(mov, subtotalViejo, subtotalViejo)
    const precioCambio = Math.abs(precioActual - precioViejoUnit) > 0.05

    items.push({
      producto_id: mov.producto_id,
      nombre: mov.nombre || mov.producto_nombre || 'Producto',
      cantidad,
      precio_unitario: precioActual,
      precio_unitario_viejo: round2(precioViejoUnit),
      precio_cambio: precioCambio,
      subtotal: fiadoLinea,
      subtotal_viejo: fiadoLineaViejo,
      promo_nombre: mov.promo_nombre || null
    })
  }

  if (!items.length) return null

  const detalle = items
    .map((it) => {
      const promo = it.promo_nombre ? ` [${it.promo_nombre}]` : ''
      return `${it.nombre}${promo} x${it.cantidad} @ ${it.precio_unitario.toFixed(2)}`
    })
    .join(', ')
    .slice(0, 500)

  return {
    monto: round2(monto),
    items,
    detalle
  }
}

export async function cargarMovimientosPorIds(ids, runner = db) {
  const list = [...new Set((Array.isArray(ids) ? ids : []).map(Number).filter((id) => Number.isFinite(id)))]
  if (!list.length) return new Map()

  const placeholders = list.map(() => '?').join(', ')
  const rows = await runner.all(
    `
    SELECT
      m.id,
      m.producto_id,
      m.cantidad,
      m.precio_unitario,
      m.metodo_pago,
      m.pagos_desglose,
      m.promo_id,
      m.promo_nombre,
      p.nombre,
      p.codigo,
      p.precio_venta,
      p.no_controla_stock
    FROM movimientos m
    JOIN productos p ON p.id = m.producto_id
    WHERE m.id IN (${placeholders})
  `,
    list
  )

  const map = new Map()
  for (const row of rows) {
    map.set(Number(row.id), row)
  }
  return map
}

export async function enriquecerFiados(rows, runner = db) {
  const list = Array.isArray(rows) ? rows : []
  if (!list.length) return list

  const idsMov = [
    ...new Set(
      list
        .filter((row) => row?.estado === 'pendiente' && Array.isArray(row.movimiento_ids) && row.movimiento_ids.length)
        .flatMap((row) => row.movimiento_ids.map(Number).filter((id) => Number.isFinite(id)))
    )
  ]

  const movMap = await cargarMovimientosPorIds(idsMov, runner)

  return list.map((row) => {
    if (row?.estado !== 'pendiente' || !Array.isArray(row.movimiento_ids) || !row.movimiento_ids.length) {
      return row
    }

    const movs = row.movimiento_ids
      .map((id) => movMap.get(Number(id)))
      .filter(Boolean)

    const recalculado = recalcularFiadoDesdeMovimientos(movs)
    if (!recalculado) return row

    const montoOriginal = round2(row.monto)
    const cambioPrecio = Math.abs(recalculado.monto - montoOriginal) > 0.05

    return {
      ...row,
      monto: recalculado.monto,
      monto_original: cambioPrecio ? montoOriginal : undefined,
      detalle: recalculado.detalle || row.detalle,
      items: recalculado.items,
      precios_actualizados: cambioPrecio
    }
  })
}

export async function sincronizarMontoFiadoPendiente(fiadoRow, runner = db) {
  if (!fiadoRow || fiadoRow.estado !== 'pendiente') return fiadoRow

  const [enriquecido] = await enriquecerFiados([fiadoRow], runner)
  if (!enriquecido || enriquecido.monto === round2(fiadoRow.monto)) {
    return enriquecido || fiadoRow
  }

  await runner.run(
    `
    UPDATE fiados
    SET monto = ?, detalle = ?
    WHERE id = ? AND estado = 'pendiente'
  `,
    [enriquecido.monto, enriquecido.detalle || fiadoRow.detalle, fiadoRow.id]
  )

  return enriquecido
}
