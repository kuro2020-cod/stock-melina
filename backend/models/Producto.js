import db from '../database/db.js';
import { fechaLocalISO, sumarDiasISO } from '../utils/fechaCaja.js';

/**
 * Si stock_minimo queda en 0 (sin configurar), el stock se considera "bajo" cuando
 * stock_actual <= este valor. Unidades: 2; kg/l: 0.5.
 */
export const UMBRAL_STOCK_SIN_MINIMO_CONFIGURADO = 2;
/** Sin mínimo y unidad kg o litro: considerar stock bajo por debajo de esto */
export const UMBRAL_STOCK_KG_SIN_MINIMO = 0.5;

export class Producto {
  /**
   * Condición SQL unificada para listados y conteos de stock bajo.
   * @param {string} alias Prefijo de tabla (ej. 'p') o '' sin alias
   */
  static condicionStockBajo(alias = '') {
    const c = alias ? `${alias}.` : '';
    const um = `LOWER(TRIM(COALESCE(${c}unidad_medida, '')))`;
    const esMedidaDecimal = `(${um} IN ('kg', 'kilogramo', 'kilogramos', 'kilo', 'kilos', 'l', 'lt', 'litro', 'litros'))`;
    return `(
      COALESCE(${c}no_controla_stock, FALSE) = FALSE
      AND (
        (${c}stock_minimo > 0 AND ${c}stock_actual <= ${c}stock_minimo)
        OR (
          COALESCE(${c}stock_minimo, 0) = 0
          AND (
            (${esMedidaDecimal} AND ${c}stock_actual <= ${UMBRAL_STOCK_KG_SIN_MINIMO})
            OR (NOT (${esMedidaDecimal}) AND ${c}stock_actual <= ${UMBRAL_STOCK_SIN_MINIMO_CONFIGURADO})
          )
        )
      )
    )`;
  }

  static noControlaStock(producto) {
    return Boolean(producto?.no_controla_stock);
  }

  static normalizarFechaVencimiento(valor) {
    if (valor instanceof Date && !Number.isNaN(valor.getTime())) {
      const y = valor.getUTCFullYear();
      const mo = String(valor.getUTCMonth() + 1).padStart(2, '0');
      const d = String(valor.getUTCDate()).padStart(2, '0');
      return `${y}-${mo}-${d}`;
    }
    const raw = String(valor || '').trim();
    if (!raw) return null;
    const m = raw.match(/^(\d{4}-\d{2}-\d{2})/);
    return m ? m[1] : null;
  }

  static resolverVencimiento({ no_verifica_vencimiento, fecha_vencimiento }) {
    const noVerifica = Boolean(no_verifica_vencimiento);
    if (noVerifica) return { noVerifica: true, fecha: null };
    const fecha = this.normalizarFechaVencimiento(fecha_vencimiento);
    if (!fecha) {
      throw new Error('La fecha de vencimiento es obligatoria');
    }
    return { noVerifica: false, fecha };
  }

  static async getAll() {
    const productos = await db.all(`
      SELECT p.*, c.nombre as categoria_nombre
      FROM productos p
      LEFT JOIN categorias c ON p.categoria_id = c.id
      ORDER BY p.created_at DESC
    `);
    return productos;
  }

  static async getById(id) {
    const producto = await db.get(`
      SELECT p.*, c.nombre as categoria_nombre
      FROM productos p
      LEFT JOIN categorias c ON p.categoria_id = c.id
      WHERE p.id = ?
    `, [id]);
    return producto;
  }

  static async getByCodigo(codigo) {
    const producto = await db.get(`
      SELECT * FROM productos WHERE codigo = ?
    `, [codigo]);
    return producto;
  }

  /**
   * Siguiente código numérico sugerido (max de códigos solo dígitos + 1).
   * Si no hay códigos numéricos, devuelve "1".
   */
  static async sugerirSiguienteCodigo() {
    const row = await db.get(`
      SELECT COALESCE(MAX(codigo::bigint), 0) AS max_num
      FROM productos
      WHERE codigo IS NOT NULL
        AND TRIM(codigo::text) <> ''
        AND codigo::text ~ '^[0-9]+$'
    `);
    const max = row?.max_num != null ? BigInt(row.max_num) : 0n;
    return String(max + 1n);
  }

  static async create(productoData) {
    const { codigo, nombre, descripcion, categoria_id, precio_compra, precio_venta, stock_actual, stock_minimo, unidad_medida, no_controla_stock, no_verifica_vencimiento, fecha_vencimiento } = productoData;
    const noControla = Boolean(no_controla_stock);
    const vencimiento = this.resolverVencimiento({ no_verifica_vencimiento, fecha_vencimiento });
    
    // Validar nombre requerido
    if (!nombre || nombre.trim() === '') {
      throw new Error('El nombre del producto es requerido');
    }

    // Validar código único si se proporciona
    if (codigo) {
      const existente = await this.getByCodigo(codigo);
      if (existente) {
        throw new Error('Ya existe un producto con este código');
      }
    }

    // Validar precios no negativos
    if (precio_compra < 0 || precio_venta < 0) {
      throw new Error('Los precios no pueden ser negativos');
    }

    const sa = noControla ? 0 : Number(stock_actual);
    const sm = noControla ? 0 : Number(stock_minimo);
    if (Number.isNaN(sa) || Number.isNaN(sm) || sa < 0 || sm < 0) {
      throw new Error('El stock no puede ser negativo');
    }

    const result = await db.run(`
      INSERT INTO productos (codigo, nombre, descripcion, categoria_id, precio_compra, precio_venta, stock_actual, stock_minimo, unidad_medida, no_controla_stock, no_verifica_vencimiento, fecha_vencimiento)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `, [codigo || null, nombre.trim(), descripcion?.trim() || null, categoria_id || null, precio_compra || 0, precio_venta || 0, sa, sm, unidad_medida || 'unidad', noControla, vencimiento.noVerifica, vencimiento.fecha]);

    return this.getById(result.lastID);
  }

  static async update(id, productoData) {
    const { codigo, nombre, descripcion, categoria_id, precio_compra, precio_venta, stock_actual, stock_minimo, unidad_medida, no_controla_stock, no_verifica_vencimiento, fecha_vencimiento } = productoData;
    const noControla = Boolean(no_controla_stock);
    const vencimiento = this.resolverVencimiento({ no_verifica_vencimiento, fecha_vencimiento });
    
    // Validar que el producto existe
    const productoExistente = await this.getById(id);
    if (!productoExistente) {
      throw new Error('Producto no encontrado');
    }

    // Validar nombre requerido
    if (!nombre || nombre.trim() === '') {
      throw new Error('El nombre del producto es requerido');
    }

    // Validar código único si se proporciona y es diferente al actual
    if (codigo && codigo !== productoExistente.codigo) {
      const existente = await this.getByCodigo(codigo);
      if (existente) {
        throw new Error('Ya existe un producto con este código');
      }
    }

    // Validar precios no negativos
    if (precio_compra < 0 || precio_venta < 0) {
      throw new Error('Los precios no pueden ser negativos');
    }

    const sa = noControla ? 0 : Number(stock_actual);
    const sm = noControla ? 0 : Number(stock_minimo);
    if (Number.isNaN(sa) || Number.isNaN(sm) || sa < 0 || sm < 0) {
      throw new Error('El stock no puede ser negativo');
    }

    await db.run(`
      UPDATE productos
      SET codigo = ?, nombre = ?, descripcion = ?, categoria_id = ?, 
          precio_compra = ?, precio_venta = ?, stock_actual = ?, 
          stock_minimo = ?, unidad_medida = ?, no_controla_stock = ?,
          no_verifica_vencimiento = ?, fecha_vencimiento = ?,
          updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `, [codigo || null, nombre.trim(), descripcion?.trim() || null, categoria_id || null, precio_compra || 0, precio_venta || 0, sa, sm, unidad_medida || 'unidad', noControla, vencimiento.noVerifica, vencimiento.fecha, id]);

    return this.getById(id);
  }

  static async delete(id) {
    await db.run('DELETE FROM productos WHERE id = ?', [id]);
    return { success: true };
  }

  static async asignarCategoria(ids, categoriaId) {
    const list = [...new Set((ids || []).map((n) => Number(n)).filter((n) => Number.isFinite(n) && n > 0))];
    if (!list.length) return { actualizados: 0 };
    const placeholders = list.map(() => '?').join(',');
    const result = await db.run(
      `
      UPDATE productos
      SET categoria_id = ?, updated_at = CURRENT_TIMESTAMP
      WHERE id IN (${placeholders})
    `,
      [categoriaId, ...list]
    );
    return { actualizados: result.changes || 0 };
  }

  static async updateStock(id, cantidad) {
    await db.run(`
      UPDATE productos
      SET stock_actual = stock_actual + ?, updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `, [cantidad, id]);
    return this.getById(id);
  }

  static async getLowStock() {
    const productos = await db.all(`
      SELECT p.*, c.nombre as categoria_nombre
      FROM productos p
      LEFT JOIN categorias c ON p.categoria_id = c.id
      WHERE ${this.condicionStockBajo('p')}
      ORDER BY p.stock_actual ASC
    `);
    return productos;
  }

  /** Vencidos + los que vencen dentro de `dias` (por defecto 7). */
  static async getProximosVencimientos({ dias = 7 } = {}) {
    const n = Math.min(60, Math.max(1, Number(dias) || 7));
    const hoy = fechaLocalISO();
    const hasta = sumarDiasISO(hoy, n);
    const rows = await db.all(
      `
      SELECT p.*, c.nombre AS categoria_nombre
      FROM productos p
      LEFT JOIN categorias c ON p.categoria_id = c.id
      WHERE COALESCE(p.no_verifica_vencimiento, FALSE) = FALSE
        AND p.fecha_vencimiento IS NOT NULL
        AND p.fecha_vencimiento::date <= ?::date
        AND COALESCE(UPPER(TRIM(p.codigo)), '') <> 'ENVASE'
        AND COALESCE(UPPER(TRIM(p.codigo)), '') NOT LIKE 'REINICIO-%'
      ORDER BY p.fecha_vencimiento ASC, p.nombre ASC
      `,
      [hasta]
    );

    const productos = (rows || []).map((p) => {
      const fecha = this.normalizarFechaVencimiento(p.fecha_vencimiento);
      let diasRestantes = null;
      if (fecha) {
        const a = new Date(`${fecha}T12:00:00`);
        const b = new Date(`${hoy}T12:00:00`);
        diasRestantes = Math.round((a.getTime() - b.getTime()) / 86400000);
      }
      let estado = 'proximo';
      if (diasRestantes == null) estado = 'proximo';
      else if (diasRestantes < 0) estado = 'vencido';
      else if (diasRestantes === 0) estado = 'hoy';
      return { ...p, fecha_vencimiento: fecha, dias_restantes: diasRestantes, estado };
    });

    const vencidos = productos.filter((p) => p.estado === 'vencido');
    const hoyList = productos.filter((p) => p.estado === 'hoy');
    const proximos = productos.filter((p) => p.estado === 'proximo');

    return {
      hoy,
      hasta,
      dias: n,
      cantidad: productos.length,
      cantidad_vencidos: vencidos.length,
      cantidad_hoy: hoyList.length,
      cantidad_proximos: proximos.length,
      productos
    };
  }
}
