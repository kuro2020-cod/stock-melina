import db from '../database/db.js';
import { Movimiento } from './Movimiento.js';
import { Producto } from './Producto.js';

const round2 = (n) => Math.round(Number(n) * 100) / 100;
const round4 = (n) => Math.round(Number(n) * 10000) / 10000;

function etiquetaUsuario(authUser) {
  if (!authUser) return 'Sistema';
  const label = [authUser.apellido, authUser.nombre].filter(Boolean).join(', ').trim();
  return label || authUser.usuario || 'Sistema';
}

export class Retiro {
  static async registrarEfectivo({ monto, motivo, authUser }) {
    const m = round2(monto);
    if (!Number.isFinite(m) || m <= 0) {
      throw new Error('El monto debe ser mayor a 0');
    }

    const registradoPor = etiquetaUsuario(authUser);
    const ins = await db.run(
      `
      INSERT INTO retiros
        (tipo, monto, metodo_pago, motivo, registrado_por, usuario_id)
      VALUES ('efectivo', ?, 'efectivo', ?, ?, ?)
    `,
      [
        m,
        motivo ? String(motivo).trim() : null,
        registradoPor,
        authUser?.id ?? null
      ]
    );
    return this.getById(ins.lastID);
  }

  static async registrarMercaderia({ producto_id, cantidad, motivo, authUser }) {
    const pid = Number(producto_id);
    if (!Number.isFinite(pid) || pid <= 0) {
      throw new Error('Producto inválido');
    }
    const cant = round4(cantidad);
    if (!Number.isFinite(cant) || cant <= 0) {
      throw new Error('La cantidad debe ser mayor a 0');
    }

    const producto = await Producto.getById(pid);
    if (!producto) throw new Error('Producto no encontrado');
    if (Producto.noControlaStock(producto)) {
      throw new Error(
        `"${producto.nombre}" no controla stock (producto elaborado). No aplica retiro de mercadería.`
      );
    }

    const registradoPor = etiquetaUsuario(authUser);
    const motivoMov = 'RETIRO DUEÑO';
    const nota = motivo ? String(motivo).trim() : null;

    const movimiento = await Movimiento.create({
      producto_id: pid,
      tipo: 'baja',
      cantidad: cant,
      motivo: motivoMov,
      usuario: registradoPor
    });

    const valorEstimado = round2(cant * Number(producto.precio_venta || 0));

    const ins = await db.run(
      `
      INSERT INTO retiros
        (tipo, monto, producto_id, producto_nombre, cantidad, movimiento_id, motivo, registrado_por, usuario_id)
      VALUES ('mercaderia', ?, ?, ?, ?, ?, ?, ?, ?)
    `,
      [
        valorEstimado,
        pid,
        producto.nombre,
        cant,
        movimiento.id,
        nota,
        registradoPor,
        authUser?.id ?? null
      ]
    );

    return this.getById(ins.lastID);
  }

  static async getById(id) {
    const row = await db.get(`SELECT * FROM retiros WHERE id = ?`, [id]);
    return this._map(row);
  }

  static async listar({ tipo = null, limit = 50, offset = 0, desde = null, hasta = null } = {}) {
    const lim = Math.min(Math.max(Number(limit) || 50, 1), 500);
    const off = Math.max(Number(offset) || 0, 0);
    const where = [];
    const params = [];

    if (tipo === 'efectivo' || tipo === 'mercaderia') {
      where.push('tipo = ?');
      params.push(tipo);
    }
    if (desde) {
      where.push('fecha::date >= ?::date');
      params.push(String(desde).trim());
    }
    if (hasta) {
      where.push('fecha::date <= ?::date');
      params.push(String(hasta).trim());
    }

    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const rows = await db.all(
      `
      SELECT *
      FROM retiros
      ${whereSql}
      ORDER BY fecha DESC, id DESC
      LIMIT ? OFFSET ?
    `,
      [...params, lim, off]
    );
    return (rows || []).map((r) => this._map(r));
  }

  static _map(row) {
    if (!row) return null;
    return {
      id: row.id,
      tipo: row.tipo,
      monto: row.monto != null ? Number(row.monto) : null,
      metodo_pago: row.metodo_pago,
      producto_id: row.producto_id,
      producto_nombre: row.producto_nombre,
      cantidad: row.cantidad != null ? Number(row.cantidad) : null,
      movimiento_id: row.movimiento_id,
      motivo: row.motivo,
      registrado_por: row.registrado_por,
      usuario_id: row.usuario_id,
      fecha: row.fecha,
      created_at: row.created_at
    };
  }
}
