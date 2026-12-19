import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Bell, X } from 'lucide-react'
import { productosAPI } from '../services/api'
import { hoyLocalISO } from '../utils/fechas'
import { fmtFechaVencimiento } from '../utils/stockProducto'

const claveAviso = () => `vencimientos-aviso-${hoyLocalISO()}`

export function useProximosVencimientos() {
  const [data, setData] = useState(null)

  const cargar = useCallback(async () => {
    try {
      const { data: res } = await productosAPI.getVencimientos({ dias: 7 })
      setData(res)
    } catch {
      /* silencio: no romper el layout */
    }
  }, [])

  useEffect(() => {
    cargar()
    const id = window.setInterval(cargar, 60000)
    return () => window.clearInterval(id)
  }, [cargar])

  return { data, recargar: cargar }
}

export default function NotificacionVencimientos({ data, onEditar }) {
  const cantidad = Number(data?.cantidad || 0)
  const [abierto, setAbierto] = useState(false)
  const ref = useRef(null)

  useEffect(() => {
    const onDoc = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setAbierto(false)
    }
    document.addEventListener('mousedown', onDoc)
    return () => document.removeEventListener('mousedown', onDoc)
  }, [])

  const items = (data?.productos || []).slice(0, 6)

  return (
    <div className="relative" ref={ref}>
        <button
          type="button"
          onClick={() => setAbierto((v) => !v)}
          className="relative shrink-0 p-2 rounded-lg text-slate-300 hover:text-amber-200 hover:bg-white/10 transition-colors"
          aria-label="Próximos vencimientos"
          title="Próximos vencimientos"
        >
          <Bell size={18} className={cantidad ? 'text-amber-300' : ''} />
          {cantidad > 0 && (
            <span className="absolute -top-0.5 -right-0.5 min-w-[1.1rem] h-[1.1rem] px-1 rounded-full bg-amber-500 text-[10px] font-bold text-slate-900 flex items-center justify-center">
              {cantidad > 99 ? '99+' : cantidad}
            </span>
          )}
        </button>

        {abierto && (
          <div className="absolute left-0 top-full mt-2 w-80 max-w-[calc(100vw-2rem)] rounded-xl border border-slate-700 bg-slate-900 shadow-2xl z-[60] overflow-hidden">
            <div className="px-3 py-2 border-b border-white/10">
              <p className="text-sm font-semibold text-white">Próximos vencimientos</p>
              <p className="text-[11px] text-slate-400">
                {cantidad === 0
                  ? 'Nada por vencer esta semana'
                  : `${cantidad} producto${cantidad === 1 ? '' : 's'} vencido${cantidad === 1 ? '' : 's'} o por vencer`}
              </p>
            </div>
            {items.length === 0 ? (
              <p className="px-3 py-4 text-sm text-slate-400">Sin alertas.</p>
            ) : (
              <ul className="max-h-64 overflow-y-auto divide-y divide-white/5">
                {items.map((p) => (
                  <li key={p.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setAbierto(false)
                        onEditar?.(p)
                      }}
                      className="w-full text-left px-3 py-2 hover:bg-white/5"
                    >
                      <p className="text-sm text-white truncate">{p.nombre}</p>
                      <p className="text-[11px] text-slate-400">
                        {fmtFechaVencimiento(p)}
                        {p.estado === 'vencido'
                          ? ' · Vencido'
                          : p.estado === 'hoy'
                            ? ' · Hoy'
                            : p.dias_restantes != null
                              ? ` · En ${p.dias_restantes} día${p.dias_restantes === 1 ? '' : 's'}`
                              : ''}
                      </p>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <Link
              to="/vencimientos"
              onClick={() => setAbierto(false)}
              className="block px-3 py-2.5 text-center text-xs font-semibold text-amber-200 hover:bg-white/5 border-t border-white/10"
            >
              Ver todos
            </Link>
          </div>
        )}
      </div>
  )
}

export function AvisoVencimientos({ data }) {
  const cantidad = Number(data?.cantidad || 0)
  const [mostrarAviso, setMostrarAviso] = useState(false)

  useEffect(() => {
    if (!cantidad) {
      setMostrarAviso(false)
      return
    }
    try {
      setMostrarAviso(sessionStorage.getItem(claveAviso()) !== '1')
    } catch {
      setMostrarAviso(true)
    }
  }, [cantidad])

  const cerrarAviso = () => {
    setMostrarAviso(false)
    try {
      sessionStorage.setItem(claveAviso(), '1')
    } catch {
      /* ignore */
    }
  }

  if (!mostrarAviso || cantidad <= 0) return null

  return (
    <div className="mb-5 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 flex items-start gap-3 text-amber-950 dark:border-amber-500/40 dark:bg-amber-950/50 dark:text-amber-100">
      <Bell size={18} className="shrink-0 mt-0.5" />
      <div className="flex-1 min-w-0 text-sm">
        <p className="font-semibold">Próximos vencimientos</p>
        <p className="mt-0.5">
          Hay {cantidad} producto{cantidad === 1 ? '' : 's'} vencido{cantidad === 1 ? '' : 's'} o que vence esta
          semana.
          <Link to="/vencimientos" className="ml-1 font-semibold underline underline-offset-2">
            Ver listado
          </Link>
        </p>
      </div>
      <button
        type="button"
        onClick={cerrarAviso}
        className="p-1 rounded-lg hover:bg-amber-100 dark:hover:bg-amber-900/60"
        aria-label="Cerrar aviso"
      >
        <X size={16} />
      </button>
    </div>
  )
}
