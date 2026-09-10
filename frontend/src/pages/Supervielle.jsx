import { useCallback, useEffect, useState } from 'react'
import { RefreshCw, Landmark, AlertCircle, Calendar } from 'lucide-react'
import { supervielleAPI } from '../services/api'
import { hoyLocalISO } from '../utils/fechas'
import DatosCuentaSupervielle from '../components/DatosCuentaSupervielle'

const fmtMoney = (n) =>
  `$${Number(n || 0).toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

const fmtFechaHora = (fecha) => {
  if (!fecha) return '—'
  const d = new Date(fecha)
  if (Number.isNaN(d.getTime())) return String(fecha)
  return d.toLocaleString('es-AR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit'
  })
}

const Supervielle = () => {
  const [fecha, setFecha] = useState(() => hoyLocalISO())
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [cuenta, setCuenta] = useState(null)

  const cargar = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const { data: res } = await supervielleAPI.movimientos({ fecha })
      setData(res)
      if (res?.cuenta) setCuenta(res.cuenta)
    } catch (e) {
      const msg = e.response?.data?.error || 'No se pudieron cargar las transferencias'
      setError(msg)
      setData(null)
    } finally {
      setLoading(false)
    }
  }, [fecha])

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        const { data: est } = await supervielleAPI.estado()
        if (!cancelled) setCuenta(est?.cuenta || null)
      } catch {
        if (!cancelled) setCuenta(null)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    cargar()
  }, [cargar])

  const movimientos = data?.movimientos || []

  return (
    <div className="max-w-5xl">
      <header className="page-header mb-6">
        <h2 className="page-title mb-1 flex items-center gap-2">
          <Landmark className="text-rose-700 dark:text-rose-300" size={28} />
          Supervielle
        </h2>
        <p className="page-subtitle">
          Transferencias a la cuenta del Banco Supervielle. Al cobrar, se muestran alias y CBU para que el cliente
          deposite.
        </p>
      </header>

      <DatosCuentaSupervielle cuenta={cuenta} className="mb-5" />

      <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-4 mb-5 flex flex-col sm:flex-row sm:items-end gap-3 flex-wrap">
        <div>
          <label className="text-xs font-medium text-gray-600 flex items-center gap-1">
            <Calendar size={14} />
            Fecha
          </label>
          <input
            type="date"
            value={fecha}
            max={hoyLocalISO()}
            onChange={(e) => setFecha(e.target.value)}
            className="mt-1 px-3 py-2 border rounded-lg text-sm"
          />
        </div>
        <button
          type="button"
          onClick={cargar}
          disabled={loading}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-rose-700 text-white text-sm font-semibold hover:bg-rose-800 disabled:opacity-50"
        >
          <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
          Actualizar
        </button>
      </div>

      {error && (
        <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900 flex gap-2">
          <AlertCircle size={18} className="shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <p className="text-sm text-gray-500 py-8 text-center">Cargando transferencias del día…</p>
      ) : data ? (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-5">
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3">
              <p className="text-xs text-rose-800 uppercase font-semibold">Registradas</p>
              <p className="text-2xl font-bold text-rose-900 tabular-nums mt-1">{data.cantidad || 0}</p>
            </div>
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 sm:col-span-2">
              <p className="text-xs text-emerald-800 uppercase font-semibold">Total transferencias del día</p>
              <p className="text-2xl font-bold text-emerald-900 tabular-nums mt-1">
                {fmtMoney(data.total_monto)}
              </p>
            </div>
          </div>

          {movimientos.length === 0 ? (
            <div className="bg-white rounded-xl border border-gray-200 p-10 text-center text-gray-500 text-sm">
              No hay cobros por transferencia registrados para {fecha}.
            </div>
          ) : (
            <div className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                      <th className="px-4 py-3 font-semibold">Hora</th>
                      <th className="px-4 py-3 font-semibold">Detalle</th>
                      <th className="px-4 py-3 font-semibold">Cajero</th>
                      <th className="px-4 py-3 font-semibold text-right">Monto</th>
                    </tr>
                  </thead>
                  <tbody>
                    {movimientos.map((m) => (
                      <tr key={m.id} className="border-t border-gray-100 hover:bg-slate-50/80">
                        <td className="px-4 py-3 whitespace-nowrap text-gray-700 tabular-nums">
                          {fmtFechaHora(m.fecha)}
                        </td>
                        <td className="px-4 py-3 max-w-[18rem]">
                          <p className="font-medium text-gray-900 truncate">
                            {m.pagador_nombre || m.pagador || 'Transferencia'}
                          </p>
                          <p className="text-[11px] text-gray-500">
                            {m.origen === 'fiado' ? 'Cobro de fiado' : 'Venta'}
                          </p>
                        </td>
                        <td className="px-4 py-3 text-gray-600 truncate max-w-[10rem]">{m.usuario || '—'}</td>
                        <td className="px-4 py-3 text-right font-bold tabular-nums text-emerald-800">
                          + {fmtMoney(m.monto)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      ) : null}
    </div>
  )
}

export default Supervielle
