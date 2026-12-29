import db from '../database/db.js';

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
    const { codigo, nombre, descripcion, categoria_id, precio_compra, precio_venta, stock_actual, stock_minimo, unidad_medida, no_controla_stock } = productoData;
    const noControla = Boolean(no_controla_stock);
    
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

    // No se escribe fecha_vencimiento / no_verifica_vencimiento: se dejan los valores
    // existentes en BD (nullable / DEFAULT) para no alterar datos históricos.
    const result = await db.run(`
      INSERT INTO productos (codigo, nombre, descripcion, categoria_id, precio_compra, precio_venta, stock_actual, stock_minimo, unidad_medida, no_controla_stock)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `, [codigo || null, nombre.trim(), descripcion?.trim() || null, categoria_id || null, precio_compra || 0, precio_venta || 0, sa, sm, unidad_medida || 'unidad', noControla]);

    return this.getById(result.lastID);
  }

  static async update(id, productoData) {
    const { codigo, nombre, descripcion, categoria_id, precio_compra, precio_venta, stock_actual, stock_minimo, unidad_medida, no_controla_stock } = productoData;
    const noControla = Boolean(no_controla_stock);
    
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

    // No se actualizan columnas de vencimiento: se conservan los valores históricos.
    await db.run(`
      UPDATE productos
      SET codigo = ?, nombre = ?, descripcion = ?, categoria_id = ?, 
          precio_compra = ?, precio_venta = ?, stock_actual = ?, 
          stock_minimo = ?, unidad_medida = ?, no_controla_stock = ?,
          updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `, [codigo || null, nombre.trim(), descripcion?.trim() || null, categoria_id || null, precio_compra || 0, precio_venta || 0, sa, sm, unidad_medida || 'unidad', noControla, id]);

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
}
