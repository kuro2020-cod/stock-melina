import express from 'express';
import { cuentaSupervielle, listarTransferencias } from '../services/supervielle.js';
import { fechaLocalISO } from '../utils/fechaCaja.js';

const router = express.Router();

const normalizarFecha = (dateString) => {
  const raw = String(dateString || '').trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(raw) ? raw : null;
};

router.get('/estado', (_req, res) => {
  const cuenta = cuentaSupervielle();
  res.json({
    configurado: cuenta.configurado,
    cuenta,
    mensaje: cuenta.configurado
      ? 'Las transferencias se reciben en la cuenta de Banco Supervielle.'
      : 'Cargá SUPERVIELLE_ALIAS y/o SUPERVIELLE_CBU en backend/.env para mostrar los datos al cobrar.'
  });
});

/** Cobros por transferencia registrados en el sistema (día calendario). */
router.get('/movimientos', async (req, res) => {
  try {
    const fecha = normalizarFecha(req.query.fecha) || fechaLocalISO();
    const data = await listarTransferencias({ fecha });
    res.json({ configurado: true, cuenta: cuentaSupervielle(), ...data });
  } catch (error) {
    res.status(500).json({
      error: error.message || 'No se pudieron listar las transferencias.'
    });
  }
});

export default router;
