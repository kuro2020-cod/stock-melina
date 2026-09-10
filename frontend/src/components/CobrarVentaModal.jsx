import { useEffect, useMemo, useState } from 'react'
import { X, Banknote, Landmark, CreditCard, BookUser, CheckCircle } from 'lucide-react'
import IndicadorSaldoPago from './IndicadorSaldoPago'
import { fmtMoney } from '../utils/promociones'
import {
  parseMontoPago,
  resolverPagosCombinados,
  previewPagosCombinados,
  indicadorPagosCombinados
} from '../utils/pagosCombinados'

const montosVacios = () => ({
  efectivo: '',
  transferencia: '',
  tarjeta: '',
  fiado: ''
})

const METODOS = [
  { key: 'efectivo', label: 'Efectivo', Icon: Banknote },
  { key: 'transferencia', label: 'Transferencia', Icon: Landmark },
  { key: 'tarjeta', label: 'Tarjeta', Icon: CreditCard },
  { key: 'fiado', label: 'Fiado', Icon: BookUser }
]

export default function CobrarVentaModal({
  open,
  total,
  esDevolucionEnvase,
  submitting,
  onClose,
  onConfirm,
  renderCampoFiado
}) {
  const [metodosSeleccionados, setMetodosSeleccionados] = useState([])
  const [montosPago, setMontosPago] = useState(montosVacios)
  const [montoRecibidoEfectivo, setMontoRecibidoEfectivo] = useState('')
  const [error, setError] = useState('')

  const pagoCombinado = metodosSeleccionados.length >= 2
  const metodoUnico = metodosSeleccionados.length === 1 ? metodosSeleccionados[0] : ''

  useEffect(() => {
    if (!open) return
    setMetodosSeleccionados([])
    setMontosPago(montosVacios())
    setMontoRecibidoEfectivo('')
    setError('')
  }, [open])

  const metodosDisponibles = useMemo(() => {
    if (esDevolucionEnvase) return METODOS.filter((m) => m.key !== 'fiado')
    return METODOS
  }, [esDevolucionEnvase])

  const previewCombinado = useMemo(() => {
    if (!pagoCombinado) return null
    return previewPagosCombinados(metodosSeleccionados, montosPago, total)
  }, [pagoCombinado, metodosSeleccionados, montosPago, total])

  const resolucionCombinada = useMemo(() => {
    if (!pagoCombinado) return null
    const tieneMontos = metodosSeleccionados.every((key) => {
      const v = parseMontoPago(montosPago[key])
      return !Number.isNaN(v) && v > 0
    })
    if (!tieneMontos) return null
    return resolverPagosCombinados(metodosSeleccionados, montosPago, total)
  }, [pagoCombinado, metodosSeleccionados, montosPago, total])

  const indicadorCombinado = useMemo(
    () => indicadorPagosCombinados(previewCombinado, total, fmtMoney),
    [previewCombinado, total]
  )

  const montoRecibidoNum = parseMontoPago(montoRecibidoEfectivo)
  const vueltoEfectivo =
    metodoUnico === 'efectivo' &&
    !pagoCombinado &&
    !Number.isNaN(montoRecibidoNum) &&
    montoRecibidoNum >= total
      ? Math.round((montoRecibidoNum - total) * 100) / 100
      : null

  const efectivoOk =
    metodoUnico !== 'efectivo' ||
    esDevolucionEnvase ||
    (!Number.isNaN(montoRecibidoNum) &&
      String(montoRecibidoEfectivo).trim() !== '' &&
      montoRecibidoNum + 1e-9 >= total)

  const pagoCombinadoListo = Boolean(resolucionCombinada?.ok)
  const pagoUnicoListo =
    !pagoCombinado &&
    (metodoUnico !== 'efectivo' || esDevolucionEnvase || efectivoOk)

  const confirmarDeshabilitado =
    submitting ||
    metodosSeleccionados.length === 0 ||
    (pagoCombinado ? !pagoCombinadoListo : !pagoUnicoListo)

  const montoFiadoCombinado = useMemo(() => {
    if (!metodosSeleccionados.includes('fiado')) return 0
    const v = parseMontoPago(montosPago.fiado)
    return Number.isNaN(v) ? 0 : v
  }, [montosPago.fiado, metodosSeleccionados])

  const requiereNombreFiado =
    metodoUnico === 'fiado' || (pagoCombinado && montoFiadoCombinado > 0)

  const toggleMetodo = (key) => {
    setError('')
    setMetodosSeleccionados((prev) => {
      if (prev.includes(key)) {
        setMontosPago((m) => ({ ...m, [key]: '' }))
        if (key === 'efectivo') setMontoRecibidoEfectivo('')
        return prev.filter((k) => k !== key)
      }
      if (esDevolucionEnvase) return [key]
      return [...prev, key]
    })
  }

  const confirmar = () => {
    setError('')
    if (metodosSeleccionados.length === 0) {
      setError('Seleccioná al menos un método de pago.')
      return
    }

    if (pagoCombinado) {
      const resolucion = resolverPagosCombinados(
        metodosSeleccionados,
        montosPago,
        total
      )
      if (!resolucion.ok) {
        setError(
          resolucion.error ||
            (resolucion.estado === 'falta'
              ? `Falta efectivo por ${fmtMoney(resolucion.resta || 0)}.`
              : 'Revisá los importes de cada método.')
        )
        return
      }
      onConfirm({
        pagoCombinado: true,
        metodoPago: '',
        montosPago,
        montoRecibidoEfectivo: '',
        metodosSeleccionados,
        pagosResueltos: resolucion.entries
      })
      return
    }

    if (!efectivoOk) {
      setError('Indicá con cuánto paga (debe cubrir el total).')
      return
    }

    onConfirm({
      pagoCombinado: false,
      metodoPago: metodoUnico,
      montosPago: montosVacios(),
      montoRecibidoEfectivo: metodoUnico === 'efectivo' ? montoRecibidoEfectivo : '',
      metodosSeleccionados
    })
  }

  if (!open) return null

  return (
    <div
      className="fixed inset-0 z-[95] flex justify-center bg-black/50"
      onClick={onClose}
      role="presentation"
    >
      <div
        className="bg-white dark:bg-slate-900 w-full max-w-3xl h-dvh max-h-dvh overflow-hidden flex flex-col shadow-2xl"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="cobrar-venta-titulo"
      >
        <div className="shrink-0 px-6 sm:px-8 py-5 border-b border-gray-100 dark:border-slate-700 flex items-center justify-between gap-3">
          <h3 id="cobrar-venta-titulo" className="text-xl sm:text-2xl font-semibold text-gray-900 dark:text-slate-50">
            Cobrar venta
          </h3>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="p-2 rounded-lg text-gray-500 hover:bg-gray-100 dark:hover:bg-slate-800"
            aria-label="Cerrar"
          >
            <X size={20} />
          </button>
        </div>

        <div className="shrink-0 px-6 sm:px-8 py-4 sm:py-5 text-center border-b border-gray-100 dark:border-slate-700 bg-white dark:bg-slate-900">
          <p className="text-sm font-bold uppercase tracking-widest text-gray-500 dark:text-slate-400">
            Total a pagar
          </p>
          <p
            className={`text-4xl sm:text-5xl font-extrabold tabular-nums mt-1 ${
              total < 0 ? 'text-red-600 dark:text-red-300' : 'text-emerald-700 dark:text-emerald-300'
            }`}
          >
            {fmtMoney(total)}
          </p>
        </div>

        <div className="px-6 sm:px-8 py-5 sm:py-6 space-y-6 overflow-y-auto flex-1 min-h-0">
          {esDevolucionEnvase && (
            <p className="text-xs text-emerald-800 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-700 rounded-lg px-3 py-2">
              Devolución de envase: elegí un solo método para devolver el dinero.
            </p>
          )}

          <div>
            <p className="text-sm font-semibold text-gray-600 dark:text-slate-300 mb-3">
              Métodos de pago
              {!esDevolucionEnvase && (
                <span className="font-normal text-gray-500 dark:text-slate-400">
                  {' '}
                  · podés elegir más de uno para combinar
                </span>
              )}
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
              {metodosDisponibles.map(({ key, label, Icon }) => {
                const activo = metodosSeleccionados.includes(key)
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => toggleMetodo(key)}
                    className={`flex flex-col items-center justify-center gap-3 rounded-2xl border-2 px-4 py-6 sm:py-8 transition-colors ${
                      activo
                        ? 'border-emerald-500 bg-emerald-50 text-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-100 dark:border-emerald-400'
                        : 'border-gray-200 bg-white text-gray-700 hover:border-emerald-300 hover:bg-emerald-50/50 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-emerald-600'
                    }`}
                  >
                    <Icon size={34} className={activo ? 'text-emerald-600 dark:text-emerald-300' : ''} />
                    <span className="text-sm sm:text-base font-bold uppercase tracking-wide">{label}</span>
                  </button>
                )
              })}
            </div>
          </div>

          {pagoCombinado && (
            <div className="space-y-3 rounded-xl border border-gray-200 dark:border-slate-600 bg-gray-50 dark:bg-slate-800/60 p-4 sm:p-5">
              <p className="text-sm text-gray-500 dark:text-slate-400 leading-snug">
                Distribuí el total entre los métodos elegidos.
                {metodosSeleccionados.includes('efectivo') && metodosSeleccionados.length >= 2 && (
                  <span>
                    {' '}
                    Si el efectivo ingresado es de más, el excedente se mostrará como vuelto.
                  </span>
                )}
              </p>
              {metodosSeleccionados.map((key) => {
                const label = METODOS.find((m) => m.key === key)?.label || key
                return (
                  <div key={key} className="flex items-center gap-2">
                    <label className="text-sm text-gray-600 dark:text-slate-300 w-[7.5rem] shrink-0 font-medium">
                      {label}
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      inputMode="decimal"
                      placeholder="0"
                      value={montosPago[key]}
                      onChange={(e) => setMontosPago((prev) => ({ ...prev, [key]: e.target.value }))}
                      className="flex-1 min-w-0 px-3 py-2.5 border border-gray-300 dark:border-slate-600 rounded-lg text-base bg-white dark:bg-slate-900 dark:text-slate-100"
                    />
                  </div>
                )
              })}
              {montoFiadoCombinado > 0 && renderCampoFiado?.('cliente-fiado-modal')}
              {pagoCombinado && (
                <IndicadorSaldoPago
                  variant={indicadorCombinado.variant}
                  titulo={indicadorCombinado.titulo}
                  monto={indicadorCombinado.monto}
                  detalle={indicadorCombinado.detalle}
                />
              )}
            </div>
          )}

          {metodoUnico === 'fiado' && renderCampoFiado?.('cliente-fiado-modal-unico')}

          {metodoUnico === 'efectivo' && !pagoCombinado && (
            <div className="space-y-3 rounded-xl border border-gray-200 dark:border-slate-600 bg-white dark:bg-slate-800/60 p-4 sm:p-5">
              {esDevolucionEnvase ? (
                <p className="text-sm font-semibold tabular-nums text-emerald-700 dark:text-emerald-300">
                  A devolver al cliente: {fmtMoney(Math.abs(total))}
                </p>
              ) : (
                <>
                  <label
                    htmlFor="monto-recibido-modal"
                    className="text-sm font-medium text-gray-600 dark:text-slate-300 block"
                  >
                    Monto con el que paga
                  </label>
                  <input
                    id="monto-recibido-modal"
                    type="number"
                    min="0"
                    step="0.01"
                    inputMode="decimal"
                    placeholder="Ej. 2000"
                    value={montoRecibidoEfectivo}
                    onChange={(e) => setMontoRecibidoEfectivo(e.target.value)}
                    className="w-full px-3 py-3 border border-gray-300 dark:border-slate-600 rounded-lg text-base bg-white dark:bg-slate-900 dark:text-slate-100"
                  />
                  {String(montoRecibidoEfectivo).trim() !== '' && (
                    <IndicadorSaldoPago
                      variant={
                        vueltoEfectivo != null
                          ? vueltoEfectivo <= 0.001
                            ? 'exacto'
                            : 'vuelto'
                          : 'falta'
                      }
                      titulo={
                        vueltoEfectivo != null
                          ? vueltoEfectivo <= 0.001
                            ? 'Pago exacto'
                            : 'Vuelto'
                          : 'Resta pagar'
                      }
                      monto={
                        vueltoEfectivo != null
                          ? vueltoEfectivo <= 0.001
                            ? fmtMoney(0)
                            : fmtMoney(vueltoEfectivo)
                          : !Number.isNaN(montoRecibidoNum)
                            ? fmtMoney(Math.max(0, total - montoRecibidoNum))
                            : null
                      }
                      detalle={
                        vueltoEfectivo != null
                          ? vueltoEfectivo <= 0.001
                            ? 'Sin vuelto'
                            : `Total venta ${fmtMoney(total)}`
                          : Number.isNaN(montoRecibidoNum)
                            ? 'Ingresá un monto válido'
                            : `Total venta ${fmtMoney(total)}`
                      }
                    />
                  )}
                </>
              )}
            </div>
          )}

          {error && (
            <p className="text-sm text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-100 dark:border-red-800 rounded-lg px-3 py-2">
              {error}
            </p>
          )}
        </div>

        <div className="shrink-0 px-6 sm:px-8 py-5 border-t border-gray-100 dark:border-slate-700 flex gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="flex-1 px-4 py-3.5 sm:py-4 rounded-xl bg-gray-100 dark:bg-slate-800 text-gray-700 dark:text-slate-200 font-medium text-base"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={confirmar}
            disabled={confirmarDeshabilitado}
            className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-3.5 sm:py-4 rounded-xl bg-emerald-600 text-white font-semibold text-base hover:bg-emerald-700 disabled:opacity-50"
          >
            <CheckCircle size={20} />
            {submitting ? 'Registrando…' : 'Confirmar cobro'}
          </button>
        </div>
      </div>
    </div>
  )
}
