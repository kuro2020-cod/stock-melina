import express from 'express';
import { getResumenHelados, reiniciarContadorHelados } from '../services/helados.js';

const router = express.Router();

function etiquetaUsuario(user) {
  if (!user) return 'Sistema';
  const label = [user.apellido, user.nombre].filter(Boolean).join(', ').trim();
  return label || user.usuario || 'Sistema';
}

router.get('/resumen', async (req, res) => {
  try {
    const limit = Number(req.query.historialLimit) || 14;
    const data = await getResumenHelados({ historialLimit: limit });
    res.json(data);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.post('/reiniciar', async (req, res) => {
  try {
    const data = await reiniciarContadorHelados({
      usuario: etiquetaUsuario(req.user),
      usuarioId: req.user?.id ?? null
    });
    res.json(data);
  } catch (error) {
    res.status(500).json({ error: error.message || 'No se pudo reiniciar el contador' });
  }
});

export default router;
