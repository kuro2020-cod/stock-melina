import express from 'express';
import { PrestamoEnvase } from '../models/PrestamoEnvase.js';

const router = express.Router();

router.get('/', async (req, res) => {
  try {
    const rows = await PrestamoEnvase.listar({
      limit: req.query.limit,
      offset: req.query.offset
    });
    res.json(rows);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.post('/', async (req, res) => {
  try {
    const row = await PrestamoEnvase.registrar({
      nombre: req.body.nombre,
      telefono: req.body.telefono,
      domicilio: req.body.domicilio,
      tipo_envase: req.body.tipo_envase ?? req.body.tipo,
      authUser: req.user
    });
    res.status(201).json(row);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

router.delete('/:id', async (req, res) => {
  try {
    const row = await PrestamoEnvase.eliminar(req.params.id);
    res.json({ ok: true, eliminado: row });
  } catch (error) {
    const notFound = /no encontrado/i.test(error.message);
    res.status(notFound ? 404 : 500).json({ error: error.message });
  }
});

export default router;
