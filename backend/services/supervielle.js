import db from '../database/db.js';
import { fechaLocalISO } from '../utils/fechaCaja.js';

function envTrim(key) {
  return String(process.env[key] || '').trim();
}

export function cuentaSupervielle() {
  const titular = envTrim('SUPERVIELLE_TITULAR');
  const cbu = envTrim('SUPERVIELLE_CBU');
  const alias = envTrim('SUPERVIELLE_ALIAS');
  const cuit = envTrim('SUPERVIELLE_CUIT');
  const cuentaNro = envTrim('SUPERVIELLE_CUENTA');
  const configurado = Boolean(alias || cbu);
  return {
    banco: 'Banco Supervielle',
    titular,
    cbu,
    alias,
    cuit,
    cuenta: cuentaNro,
    configurado
  };
}

function round2(n) {
  return Math.round((Number(n) || 0) * 100) / 100;
}

/**
 * Cobros por transferencia ya registrados en el sistema (ventas + cobro de fiados).
 * No consulta el banco: sirve de control interno del día.
 */
export async function listarTransferencias({ fecha } = {}) {
  const dia = /^\d{4}-\d{2}-\d{2}$/.test(String(fecha || '')) ? fecha : fechaLocalISO();

  const ventas = await db.all(
    `
    SELECT id, fecha, usuario, pagador_nombre, monto
    FROM (
      SELECT
        COALESCE(m.venta_grupo_id::text, 'mov-' || m.id::text) AS id,
        MIN(m.fecha) AS fecha,
        MAX(m.usuario) AS usuario,
        MAX(NULLIF(TRIM(m.pagador_nombre), '')) AS pagador_nombre,
        SUM(
          CASE
            WHEN m.pagos_desglose IS NOT NULL
              AND jsonb_typeof(m.pagos_desglose) = 'object'
              AND m.pagos_desglose <> '{}'::jsonb
              THEN COALESCE((m.pagos_desglose->>'transferencia')::numeric, 0)
            WHEN LOWER(COALESCE(m.metodo_pago, '')) = 'transferencia'
              THEN COALESCE(
                m.importe,
                ROUND((m.cantidad * COALESCE(m.precio_unitario, 0))::numeric, 2)
              )
            ELSE 0
          END
        ) AS monto
      FROM movimientos m
      WHERE m.tipo = 'salida'
        AND m.fecha >= ?::date
        AND m.fecha < (?::date + interval '1 day')
      GROUP BY COALESCE(m.venta_grupo_id::text, 'mov-' || m.id::text)
    ) t
    WHERE monto > 0.009
    ORDER BY fecha DESC
    `,
    [dia, dia]
  );

  const fiados = await db.all(
    `
    SELECT
      'fiado-' || f.id::text AS id,
      f.cobrado_at AS fecha,
      COALESCE(f.cobrado_por, f.registrado_por) AS usuario,
      f.cliente_nombre AS detalle,
      CASE
        WHEN f.pagos_desglose_cobro IS NOT NULL
          AND jsonb_typeof(f.pagos_desglose_cobro) = 'object'
          AND f.pagos_desglose_cobro <> '{}'::jsonb
          THEN COALESCE((f.pagos_desglose_cobro->>'transferencia')::numeric, 0)
        WHEN LOWER(COALESCE(f.metodo_cobro, '')) = 'transferencia'
          THEN COALESCE(f.monto, 0)
        ELSE 0
      END AS monto
    FROM fiados f
    WHERE f.cobrado_at IS NOT NULL
      AND f.cobrado_at >= ?::date
      AND f.cobrado_at < (?::date + interval '1 day')
    `,
    [dia, dia]
  );

  const movimientos = [
    ...(ventas || []).map((row) => ({
      id: row.id,
      fecha: row.fecha,
      usuario: row.usuario || null,
      origen: 'venta',
      pagador: row.pagador_nombre || 'Transferencia',
      pagador_nombre: row.pagador_nombre || 'Transferencia',
      monto: round2(row.monto),
      estado: 'approved',
      estado_label: 'Registrada'
    })),
    ...(fiados || [])
      .filter((row) => Number(row.monto) > 0.009)
      .map((row) => ({
        id: row.id,
        fecha: row.fecha,
        usuario: row.usuario || null,
        origen: 'fiado',
        pagador: row.detalle || 'Cobro de fiado',
        pagador_nombre: row.detalle ? `Fiado · ${row.detalle}` : 'Cobro de fiado',
        monto: round2(row.monto),
        estado: 'approved',
        estado_label: 'Fiado cobrado'
      }))
  ].sort((a, b) => new Date(b.fecha) - new Date(a.fecha));

  const totalMonto = round2(movimientos.reduce((s, m) => s + Number(m.monto || 0), 0));

  return {
    fecha: dia,
    cantidad: movimientos.length,
    total_monto: totalMonto,
    movimientos
  };
}
