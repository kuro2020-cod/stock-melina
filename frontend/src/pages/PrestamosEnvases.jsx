import { useCallback, useEffect, useState } from 'react'
import { PackageOpen, Plus, Trash2, CheckCircle2, AlertCircle } from 'lucide-react'
import { prestamosEnvasesAPI } from '../services/api'

const fmtFechaHora = (fecha) => {
  if (!fecha) return '—'
  const d = new Date(fecha)
  if (Number.isNaN(d.getTime())) return String(fecha)
  return d.toLocaleString('es-AR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  })
}

const textoO = (v, vacio = '—') => {
  const s = String(v || '').trim()
  return s || vacio
}

const TIPOS_ENVASE = [
  { key: 'coca_cola', label: 'Coca Cola' },
  { key: 'cerveza', label: 'Cerveza' }
]

const etiquetaTipo = (tipo) =>
  TIPOS_ENVASE.find((t) => t.key === tipo)?.label || textoO(tipo, 'Sin tipo')

const PrestamosEnvases = () => {
  const [nombre, setNombre] = useState('')
  const [telefono, setTelefono] = useState('')
  const [domicilio, setDomicilio] = useState('')
  const [tipoEnvase, setTipoEnvase] = useState('')
  const [lista, setLista] = useState([])
  const [loading, setLoading] = useState(false)
  const [guardando, setGuardando] = useState(false)
  const [eliminandoId, setEliminandoId] = useState(null)
  const [mensaje, setMensaje] = useState(null)

  const loadLista = useCallback(async () => {
    setLoading(true)
    try {
      const { data } = await prestamosEnvasesAPI.listar({ limit: 300 })
      setLista(Array.isArray(data) ? data : [])
    } catch (e) {
      setMensaje({
        tipo: 'error',
        texto: e.response?.data?.error || 'No se pudieron cargar los préstamos'
      })
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadLista()
  }, [loadLista])

  const registrar = async (e) => {
    e.preventDefault()
    if (!tipoEnvase) {
      setMensaje({ tipo: 'error', texto: 'Elegí el tipo de envase: Coca Cola o Cerveza.' })
      return
    }
    setGuardando(true)
    setMensaje(null)
    try {
      await prestamosEnvasesAPI.registrar({
        nombre: nombre.trim(),
        telefono: telefono.trim(),
        domicilio: domicilio.trim(),
        tipo_envase: tipoEnvase
      })
      setNombre('')
      setTelefono('')
      setDomicilio('')
      setTipoEnvase('')
      setMensaje({ tipo: 'ok', texto: 'Préstamo de envase registrado.' })
      await loadLista()
    } catch (err) {
      setMensaje({
        tipo: 'error',
        texto: err.response?.data?.error || 'No se pudo registrar el préstamo.'
      })
    } finally {
      setGuardando(false)
    }
  }

  const devolver = async (row) => {
    const etiqueta = textoO(row.nombre, 'este préstamo')
    const ok = window.confirm(
      `¿Marcar como devuelto y eliminar el préstamo de ${etiqueta}?`
    )
    if (!ok) return
    setEliminandoId(row.id)
    setMensaje(null)
    try {
      await prestamosEnvasesAPI.eliminar(row.id)
      setMensaje({ tipo: 'ok', texto: 'Envase marcado como devuelto.' })
      await loadLista()
    } catch (err) {
      setMensaje({
        tipo: 'error',
        texto: err.response?.data?.error || 'No se pudo eliminar el préstamo.'
      })
    } finally {
      setEliminandoId(null)
    }
  }

  return (
    <div className="max-w-3xl mx-auto space-y-5">
      <header>
        <h1 className="text-2xl font-bold text-gray-900 dark:text-slate-50">Préstamos envases</h1>
        <p className="text-sm text-gray-600 dark:text-slate-400 mt-1">
          Anotá a quién se le prestó un envase. Cuando lo devuelvan, eliminá el registro.
          Elegí si es Coca Cola o Cerveza. Nombre, teléfono y domicilio son opcionales.
        </p>
      </header>

      {mensaje && (
        <div
          className={`rounded-xl border px-4 py-3 text-sm flex gap-2 items-start ${
            mensaje.tipo === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900 dark:bg-emerald-950/40 dark:border-emerald-800 dark:text-emerald-100'
              : 'bg-red-50 border-red-200 text-red-900 dark:bg-red-950/40 dark:border-red-800 dark:text-red-100'
          }`}
        >
          {mensaje.tipo === 'ok' ? (
            <CheckCircle2 size={18} className="shrink-0 mt-0.5" />
          ) : (
            <AlertCircle size={18} className="shrink-0 mt-0.5" />
          )}
          <span>{mensaje.texto}</span>
        </div>
      )}

      <form
        onSubmit={registrar}
        className="bg-white dark:bg-slate-900 rounded-2xl border border-gray-200 dark:border-slate-700 p-5 shadow-sm space-y-4"
      >
        <div>
          <p className="block text-sm font-medium text-gray-700 dark:text-slate-300 mb-2">
            Tipo de envase
          </p>
          <div className="flex flex-wrap gap-2">
            {TIPOS_ENVASE.map((t) => {
              const activo = tipoEnvase === t.key
              return (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setTipoEnvase(t.key)}
                  className={`px-4 py-2.5 rounded-xl text-sm font-semibold border transition-colors ${
                    activo
                      ? 'bg-brand-600 border-brand-600 text-white'
                      : 'bg-white dark:bg-slate-800 border-gray-300 dark:border-slate-600 text-gray-700 dark:text-slate-200 hover:border-brand-400'
                  }`}
                >
                  {t.label}
                </button>
              )
            })}
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="prestamo-nombre" className="block text-sm font-medium text-gray-700 dark:text-slate-300 mb-1">
              Nombre
            </label>
            <input
              id="prestamo-nombre"
              type="text"
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              placeholder="Opcional"
              autoComplete="name"
              className="w-full px-3 py-2.5 border border-gray-300 dark:border-slate-600 rounded-xl text-sm bg-white dark:bg-slate-800 dark:text-slate-100 focus:ring-2 focus:ring-brand-500/30 focus:border-brand-400"
            />
          </div>
          <div>
            <label htmlFor="prestamo-telefono" className="block text-sm font-medium text-gray-700 dark:text-slate-300 mb-1">
              Teléfono
            </label>
            <input
              id="prestamo-telefono"
              type="tel"
              value={telefono}
              onChange={(e) => setTelefono(e.target.value)}
              placeholder="Opcional"
              autoComplete="tel"
              className="w-full px-3 py-2.5 border border-gray-300 dark:border-slate-600 rounded-xl text-sm bg-white dark:bg-slate-800 dark:text-slate-100 focus:ring-2 focus:ring-brand-500/30 focus:border-brand-400"
            />
          </div>
        </div>
        <div>
          <label htmlFor="prestamo-domicilio" className="block text-sm font-medium text-gray-700 dark:text-slate-300 mb-1">
            Domicilio
          </label>
          <input
            id="prestamo-domicilio"
            type="text"
            value={domicilio}
            onChange={(e) => setDomicilio(e.target.value)}
            placeholder="Opcional"
            autoComplete="street-address"
            className="w-full px-3 py-2.5 border border-gray-300 dark:border-slate-600 rounded-xl text-sm bg-white dark:bg-slate-800 dark:text-slate-100 focus:ring-2 focus:ring-brand-500/30 focus:border-brand-400"
          />
        </div>
        <button
          type="submit"
          disabled={guardando}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-brand-600 text-white font-semibold text-sm hover:bg-brand-700 disabled:opacity-50"
        >
          <Plus size={18} />
          {guardando ? 'Guardando…' : 'Registrar préstamo'}
        </button>
      </form>

      <section className="bg-white dark:bg-slate-900 rounded-2xl border border-gray-200 dark:border-slate-700 shadow-sm overflow-hidden">
        <div className="px-4 py-3 border-b border-gray-100 dark:border-slate-700 flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-gray-800 dark:text-slate-100 flex items-center gap-2">
            <PackageOpen size={16} />
            Préstamos vigentes ({lista.length})
          </h2>
          {loading && <span className="text-xs text-gray-500">Cargando…</span>}
        </div>
        {lista.length === 0 ? (
          <p className="p-6 text-center text-sm text-gray-500 dark:text-slate-400">
            No hay envases prestados.
          </p>
        ) : (
          <ul className="divide-y divide-gray-100 dark:divide-slate-800">
            {lista.map((row) => (
              <li
                key={row.id}
                className="px-4 py-3 flex flex-wrap items-start justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="font-semibold text-gray-900 dark:text-slate-50">
                    {textoO(row.nombre, 'Sin nombre')}
                    <span className="ml-2 inline-block text-xs font-semibold px-2 py-0.5 rounded-md bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-200">
                      {etiquetaTipo(row.tipo_envase)}
                    </span>
                  </p>
                  <p className="text-sm text-gray-600 dark:text-slate-400 mt-0.5">
                    Tel. {textoO(row.telefono)}
                    <span className="mx-1.5 text-gray-300 dark:text-slate-600">·</span>
                    {textoO(row.domicilio, 'Sin domicilio')}
                  </p>
                  <p className="text-xs text-gray-400 dark:text-slate-500 mt-1">
                    {row.registrado_por || '—'} · {fmtFechaHora(row.created_at)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => devolver(row)}
                  disabled={eliminandoId === row.id}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-semibold text-red-700 bg-red-50 hover:bg-red-100 dark:text-red-200 dark:bg-red-950/50 dark:hover:bg-red-950/80 disabled:opacity-50"
                  title="Eliminar al devolver el envase"
                >
                  <Trash2 size={15} />
                  {eliminandoId === row.id ? 'Quitando…' : 'Devuelto'}
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}

export default PrestamosEnvases
