import nodemailer from 'nodemailer';
import { Faltante } from '../models/Faltante.js';
import { Producto } from '../models/Producto.js';
import { ConfigReporteFaltantes } from '../models/ConfigReporteFaltantes.js';
import { generarPdfFaltantes, generarPdfStockBajo } from './reportesPdf.js';

const TZ = 'America/Argentina/Buenos_Aires';

export function hoyArgentinaISO() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(new Date());
}

export function fechaLabelEs(isoYYYYMMDD) {
  const [y, m, d] = String(isoYYYYMMDD).split('-');
  if (!y || !m || !d) return isoYYYYMMDD;
  return `${d}/${m}/${y}`;
}

export function smtpConfigurado() {
  return Boolean(
    process.env.SMTP_HOST &&
      process.env.SMTP_USER &&
      process.env.SMTP_PASS
  );
}

function crearTransport() {
  if (!smtpConfigurado()) {
    throw new Error(
      'SMTP no configurado. Definí SMTP_HOST, SMTP_USER y SMTP_PASS en el archivo .env del backend.'
    );
  }
  const port = Number(process.env.SMTP_PORT) || 587;
  return nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port,
    secure: port === 465,
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS
    }
  });
}

/**
 * Genera PDFs y envía el correo.
 * @param {{ forzar?: boolean }} opts forzar=true ignora flag `activo` (botón Enviar ahora)
 */
export async function enviarReporteFaltantes({ forzar = false } = {}) {
  const config = await ConfigReporteFaltantes.get();
  if (!forzar && !config.activo) {
    return { omitido: true, motivo: 'Reporte desactivado en configuración.' };
  }

  const fecha = hoyArgentinaISO();
  const label = fechaLabelEs(fecha);

  const [faltantes, stockBajo] = await Promise.all([
    Faltante.listar({ desde: fecha, hasta: fecha, limit: 2000 }),
    Producto.getLowStock()
  ]);

  const [pdfFaltantes, pdfStock] = await Promise.all([
    generarPdfFaltantes({ fechaLabel: label, filas: faltantes }),
    generarPdfStockBajo({ fechaLabel: label, filas: stockBajo })
  ]);

  const destinos = ConfigReporteFaltantes.parseEmails(config.email_destino);
  if (!destinos.length) {
    throw new Error('No hay correos destino configurados.');
  }

  const transport = crearTransport();
  const from = process.env.SMTP_FROM || process.env.SMTP_USER;

  const info = await transport.sendMail({
    from,
    to: destinos,
    subject: `Reporte stock — ${label}`,
    text: [
      `Reporte automático del ${label}.`,
      '',
      `Faltantes del día: ${faltantes.length}`,
      `Productos con stock bajo: ${stockBajo.length}`,
      '',
      'Se adjuntan 2 PDF: faltantes y stock bajo.'
    ].join('\n'),
    attachments: [
      {
        filename: `faltantes-${fecha}.pdf`,
        content: pdfFaltantes,
        contentType: 'application/pdf'
      },
      {
        filename: `stock-bajo-${fecha}.pdf`,
        content: pdfStock,
        contentType: 'application/pdf'
      }
    ]
  });

  const destinosLabel = destinos.join(', ');
  console.log(
    `[reporte-faltantes] Enviado a ${destinosLabel} (${faltantes.length} faltantes, ${stockBajo.length} stock bajo). messageId=${info.messageId}`
  );

  return {
    ok: true,
    email_destino: destinosLabel,
    emails: destinos,
    fecha,
    faltantes: faltantes.length,
    stock_bajo: stockBajo.length,
    messageId: info.messageId
  };
}
