import db from '../database/db.js';

function etiquetaUsuario(authUser) {
  if (!authUser) return 'Sistema';
  const label = [authUser.apellido, authUser.nombre].filter(Boolean).join(', ').trim();
  return label || authUser.usuario || 'Sistema';
}

const TIPOS_ENVASE = [
  { key: 'coca_cola', label: 'Coca Cola' },
  { key: 'cerveza', label: 'Cerveza' }
];

function textoOpcional(v, max = 255) {
  const s = String(v ?? '')
    .trim()
    .replace(/\s+/g, ' ');
  return s ? s.slice(0, max) : null;
}

function normalizarTipoEnvase(v) {
  const raw = String(v ?? '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '_');
  if (raw === 'coca' || raw === 'cocacola' || raw === 'coca-cola') return 'coca_cola';
  if (TIPOS_ENVASE.some((t) => t.key === raw)) return raw;
  return null;
}

export class PrestamoEnvase {
  static async getById(id) {
    return db.get(
      `
      SELECT id, nombre, telefono, domicilio, tipo_envase, registrado_por, usuario_id, created_at
      FROM prestamos_envases
      WHERE id = ?
    `,
      [id]
    );
  }

  static async listar({ limit = 200, offset = 0 } = {}) {
    const lim = Math.min(500, Math.max(1, Number(limit) || 200));
    const off = Math.max(0, Number(offset) || 0);
    return db.all(
      `
      SELECT id, nombre, telefono, domicilio, tipo_envase, registrado_por, usuario_id, created_at
      FROM prestamos_envases
      ORDER BY created_at DESC, id DESC
      LIMIT ? OFFSET ?
    `,
      [lim, off]
    );
  }

  static async registrar({ nombre, telefono, domicilio, tipo_envase, authUser } = {}) {
    const tipo = normalizarTipoEnvase(tipo_envase);
    if (!tipo) {
      throw new Error('Elegí el tipo de envase: Coca Cola o Cerveza.');
    }
    const registradoPor = etiquetaUsuario(authUser);
    const ins = await db.run(
      `
      INSERT INTO prestamos_envases
        (nombre, telefono, domicilio, tipo_envase, registrado_por, usuario_id)
      VALUES (?, ?, ?, ?, ?, ?)
    `,
      [
        textoOpcional(nombre),
        textoOpcional(telefono, 80),
        textoOpcional(domicilio, 500),
        tipo,
        registradoPor,
        authUser?.id ?? null
      ]
    );
    return this.getById(ins.lastID);
  }

  static async eliminar(id) {
    const row = await this.getById(id);
    if (!row) {
      throw new Error('Préstamo no encontrado');
    }
    await db.run(`DELETE FROM prestamos_envases WHERE id = ?`, [id]);
    return row;
  }
}
