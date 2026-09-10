import db from '../database/db.js';

export const CODIGO_PRODUCTO_REINICIO_HELADOS = 'REINICIO-HELADOS';

/**
 * Productos cuyo nombre incluye "helado" (helado, helados, etc.).
 * Alias esperado: productos p.
 */
export const SQL_HELADOS = `(
  LOWER(p.nombre) LIKE '%helado%'
)`;

const round2 = (n) => Math.round(Number(n || 0) * 100) / 100;
const roundUnidades = (n) => {
  const x = Number(n || 0);
  if (!Number.isFinite(x)) return 0;
  return Math.round(x * 1000) / 1000;
};

function fmtMoneyMotivo(n) {
  return round2(n).toLocaleString('es-AR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
}

function etiquetaDesde(desde) {
  if (!desde) return 'Desde el inicio';
  const d = new Date(desde);
  const texto = d.toLocaleString('es-AR', { dateStyle: 'short', timeStyle: 'short' });
  return `Desde ${texto}`;
}

export async function getUltimoReinicioHelados() {
  return db.get(
    `
    SELECT id, monto_antes, unidades_antes, jornada_inicio, movimiento_id, usuario, usuario_id, created_at
    FROM helados_reinicios
    ORDER BY created_at DESC, id DESC
    LIMIT 1
  `
  );
}

async function asegurarProductoReinicio(tx = db) {
  let prod = await tx.get(
    `
    SELECT id, nombre FROM productos
    WHERE UPPER(TRIM(codigo)) = ?
    LIMIT 1
  `,
    [CODIGO_PRODUCTO_REINICIO_HELADOS]
  );
  if (prod) return prod;

  const ins = await tx.run(
    `
    INSERT INTO productos (
      codigo, nombre, descripcion, precio_compra, precio_venta,
      stock_actual, stock_minimo, unidad_medida, no_controla_stock
    ) VALUES (?, ?, ?, 0, 0, 0, 0, 'unidad', TRUE)
  `,
    [
      CODIGO_PRODUCTO_REINICIO_HELADOS,
      'Reinicio contador helados',
      'Registro del total vendido en helados al reiniciar (no es venta)'
    ]
  );
  return { id: ins.lastID, nombre: 'Reinicio contador helados' };
}

async function sumarVentas({ desdeExclusivo = null } = {}) {
  const params = [CODIGO_PRODUCTO_REINICIO_HELADOS];
  let condFecha = '';

  if (desdeExclusivo) {
    condFecha += ` AND m.fecha > ?::timestamptz`;
    params.push(desdeExclusivo);
  }

  const row = await db.get(
    `
    SELECT
      COALESCE(SUM(m.cantidad * COALESCE(m.precio_unitario, 0)), 0)::numeric AS monto,
      COALESCE(SUM(m.cantidad), 0)::numeric AS unidades,
      COUNT(*)::int AS movimientos
    FROM movimientos m
    JOIN productos p ON p.id = m.producto_id
    WHERE m.tipo = 'salida'
      AND UPPER(TRIM(COALESCE(p.codigo, ''))) <> ?
      AND ${SQL_HELADOS}
      ${condFecha}
  `,
    params
  );

  return {
    monto: round2(row?.monto),
    unidades: roundUnidades(row?.unidades),
    movimientos: Number(row?.movimientos || 0)
  };
}

export async function getContadorHelados() {
  const ultimo = await getUltimoReinicioHelados();
  const desde = ultimo?.created_at || ultimo?.jornada_inicio || null;
  const totales = await sumarVentas({ desdeExclusivo: desde });

  return {
    monto: totales.monto,
    unidades: totales.unidades,
    movimientos: totales.movimientos,
    jornadaInicio: desde,
    desdeReinicio: desde,
    jornadaLabel: etiquetaDesde(desde),
    reinicioManual: true
  };
}

export async function getHistorialReiniciosHelados(limit = 14) {
  const lim = Math.min(60, Math.max(1, Number(limit) || 14));
  const rows = await db.all(
    `
    SELECT id, monto_antes, unidades_antes, jornada_inicio, movimiento_id, usuario, created_at
    FROM helados_reinicios
    ORDER BY created_at DESC, id DESC
    LIMIT ?
  `,
    [lim]
  );

  return (rows || []).map((r) => ({
    id: r.id,
    monto: round2(r.monto_antes),
    unidades: roundUnidades(r.unidades_antes),
    jornadaInicio: r.jornada_inicio,
    movimientoId: r.movimiento_id,
    usuario: r.usuario,
    createdAt: r.created_at,
    label: new Date(r.created_at).toLocaleString('es-AR', {
      dateStyle: 'short',
      timeStyle: 'short'
    })
  }));
}

export async function getResumenHelados({ historialLimit = 14 } = {}) {
  const actual = await getContadorHelados();
  const historial = await getHistorialReiniciosHelados(historialLimit);
  const ultimoReinicio = await getUltimoReinicioHelados();

  return {
    actual,
    historial,
    reinicioManual: true,
    ultimoReinicio: ultimoReinicio
      ? {
          id: ultimoReinicio.id,
          montoAntes: round2(ultimoReinicio.monto_antes),
          unidadesAntes: roundUnidades(ultimoReinicio.unidades_antes),
          jornadaInicio: ultimoReinicio.jornada_inicio,
          movimientoId: ultimoReinicio.movimiento_id,
          usuario: ultimoReinicio.usuario,
          createdAt: ultimoReinicio.created_at
        }
      : null
  };
}

/**
 * Reinicia el contador a 0 y deja un movimiento (ajuste) como reporte.
 * No hay reinicio automático: solo se llama desde el botón.
 */
export async function reiniciarContadorHelados({ usuario, usuarioId } = {}) {
  const actual = await getContadorHelados();
  const montoAntes = round2(actual.monto);
  const unidadesAntes = roundUnidades(actual.unidades);
  const userLabel = String(usuario || 'Sistema').trim() || 'Sistema';
  const ahoraIso = new Date().toISOString();

  const result = await db.transaction(async (tx) => {
    const prod = await asegurarProductoReinicio(tx);
    const motivo =
      montoAntes > 0
        ? `Reinicio manual contador helados: total vendido $${fmtMoneyMotivo(montoAntes)} (${unidadesAntes} u.); contador vuelve a 0.`
        : 'Reinicio manual contador helados: el contador ya estaba en 0; se registra el reinicio.';

    const mov = await tx.run(
      `
      INSERT INTO movimientos (producto_id, tipo, cantidad, motivo, usuario, precio_unitario)
      VALUES (?, 'ajuste', 1, ?, ?, ?)
    `,
      [prod.id, motivo, userLabel, montoAntes]
    );

    const reinicio = await tx.run(
      `
      INSERT INTO helados_reinicios
        (monto_antes, unidades_antes, jornada_inicio, movimiento_id, usuario, usuario_id)
      VALUES (?, ?, ?::timestamptz, ?, ?, ?)
    `,
      [montoAntes, unidadesAntes, ahoraIso, mov.lastID, userLabel, usuarioId ?? null]
    );

    return {
      reinicioId: reinicio.lastID,
      movimientoId: mov.lastID,
      montoAntes,
      unidadesAntes,
      motivo
    };
  });

  const resumen = await getResumenHelados({ historialLimit: 14 });
  return {
    ...result,
    contador: resumen.actual,
    resumen
  };
}
