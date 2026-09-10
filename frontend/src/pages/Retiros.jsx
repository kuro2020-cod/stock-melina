import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Banknote, PackageMinus, CheckCircle2, AlertCircle, Search, ScanBarcode } from 'lucide-react'
import { retirosAPI, productosAPI } from '../services/api'
import { hoyLocalISO } from '../utils/fechas'
import {
  fmtCantidadStock,
  esVentaPorMedidaDecimal,
  etiquetaCantidadUnidad,
  redondearCantidad
} from '../utils/unidades'
import { productoNoControlaStock } from '../utils/stockProducto'

const fmtMoney = (n) =>
  `$${Number(n || 0).toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

const parseMonto = (v) => {
  const s = String(v ?? '')
    .trim()
    .replace(',', '.')
  if (!s) return 0
  const n = parseFloat(s)
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : NaN
}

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

const Retiros = () => {
  const [tab, setTab] = useState('efectivo')
  const [mensaje, setMensaje] = useState(null)
  const [historial, setHistorial] = useState([])
  const [loadingHist, setLoadingHist] = useState(false)

  // Efectivo
  const [monto, setMonto] = useState('')
  const [motivoEf, setMotivoEf] = useState('')
  const [guardandoEf, setGuardandoEf] = useState(false)

  // Mercadería
  const [productos, setProductos] = useState([])
  const [busqueda, setBusqueda] = useState('')
  const [scanValue, setScanValue] = useState('')
  const [producto, setProducto] = useState(null)
  const [cantidad, setCantidad] = useState('')
  const [motivoMer, setMotivoMer] = useState('')
  const [guardandoMer, setGuardandoMer] = useState(false)
  const scanRef = useRef(null)
  const cantRef = useRef(null)

  const loadHistorial = useCallback(async () => {
    setLoadingHist(true)
    try {
      const { data } = await retirosAPI.listar({ limit: 40 })
      setHistorial(Array.isArray(data) ? data : [])
    } catch (e) {
      console.error(e)
    } finally {
      setLoadingHist(false)
    }
  }, [])

  const loadProductos = useCallback(async () => {
    try {
      const { data } = await productosAPI.getAll()
      setProductos(Array.isArray(data) ? data : [])
    } catch (e) {
      console.error(e)
    }
  }, [])

  useEffect(() => {
    loadHistorial()
    loadProductos()
  }, [loadHistorial, loadProductos])

  useEffect(() => {
    if (tab === 'mercaderia' && !producto) {
      setTimeout(() => scanRef.current?.focus(), 60)
    }
  }, [tab, producto])

  useEffect(() => {
    if (producto) setTimeout(() => cantRef.current?.focus(), 60)
  }, [producto?.id])

  const filtrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase()
    let list = productos.filter((p) => !productoNoControlaStock(p))
    if (q) {
      list = list.filter((p) => {
        const hay = `${p.nombre || ''} ${p.codigo || ''} ${p.id}`.toLowerCase()
        return hay.includes(q)
      })
    }
    return list.slice(0, 40)
  }, [productos, busqueda])

  const registrarEfectivo = async (e) => {
    e.preventDefault()
    const m = parseMonto(monto)
    if (!Number.isFinite(m) || m <= 0) {
      setMensaje({ tipo: 'aviso', texto: 'Ingrese un monto válido mayor a 0.' })
      return
    }
    setGuardandoEf(true)
    setMensaje(null)
    try {
      await retirosAPI.efectivo({
        monto: m,
        metodo_pago: 'efectivo',
        motivo: motivoEf.trim() || undefined
      })
      setMensaje({
        tipo: 'ok',
        texto: `Retiro de ${fmtMoney(m)} registrado. Se resta en el arqueo/cierre del turno.`
      })
      setMonto('')
      setMotivoEf('')
      await loadHistorial()
    } catch (err) {
      setMensaje({
        tipo: 'error',
        texto: err.response?.data?.error || 'No se pudo registrar el retiro de efectivo.'
      })
    } finally {
      setGuardandoEf(false)
    }
  }

  const elegirProducto = (p) => {
    if (productoNoControlaStock(p)) {
      setMensaje({
        tipo: 'aviso',
        texto: `"${p.nombre}" no controla stock; no aplica retiro de mercadería.`
      })
      return
    }
    setProducto(p)
    setCantidad('')
    setMensaje(null)
    setScanValue('')
    setBusqueda('')
  }

  const buscarPorCodigo = async (codigoRaw) => {
    const codigo = String(codigoRaw || '').trim()
    if (!codigo) return
    try {
      const { data } = await productosAPI.getByCodigo(codigo)
      const full = productos.find((x) => Number(x.id) === Number(data.id)) || data
      elegirProducto(full)
    } catch (e) {
      if (e.response?.status === 404) {
        setMensaje({ tipo: 'aviso', texto: `No hay producto con código "${codigo}".` })
      } else {
        setMensaje({ tipo: 'error', texto: e.response?.data?.error || 'Error al buscar' })
      }
      setScanValue('')
    }
  }

  const registrarMercaderia = async (e) => {
    e.preventDefault()
    if (!producto) return
    const raw = String(cantidad).trim().replace(',', '.')
    const qty = parseFloat(raw)
    if (!Number.isFinite(qty) || qty <= 0) {
      setMensaje({ tipo: 'aviso', texto: 'Ingrese una cantidad válida mayor a 0.' })
      return
    }
    const stock = Number(producto.stock_actual) || 0
    if (qty > stock + 1e-9) {
      setMensaje({
        tipo: 'error',
        texto: `Stock insuficiente. Disponible: ${fmtCantidadStock(stock, producto.unidad_medida)}.`
      })
      return
    }
    setGuardandoMer(true)
    setMensaje(null)
    try {
      await retirosAPI.mercaderia({
        producto_id: producto.id,
        cantidad: redondearCantidad(qty, 4),
        motivo: motivoMer.trim() || undefined
      })
      setMensaje({
        tipo: 'ok',
        texto: `Retiro de mercadería: ${fmtCantidadStock(qty, producto.unidad_medida)} de "${producto.nombre}". Stock descontado.`
      })
      setProducto(null)
      setCantidad('')
      setMotivoMer('')
      await loadProductos()
      await loadHistorial()
    } catch (err) {
      setMensaje({
        tipo: 'error',
        texto: err.response?.data?.error || 'No se pudo registrar el retiro de mercadería.'
      })
    } finally {
      setGuardandoMer(false)
    }
  }

  return (
    <div className="max-w-3xl mx-auto space-y-5">
      <header>
        <h1 className="text-2xl font-bold text-gray-900">Retiros</h1>
        <p className="text-sm text-gray-600 mt-1">
          Asentá retiros de dueño: efectivo (resta en caja del turno) o mercadería (descuenta stock, no es venta).
        </p>
      </header>

      {mensaje && (
        <div
          className={`rounded-xl border px-4 py-3 text-sm flex gap-2 items-start ${
            mensaje.tipo === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : mensaje.tipo === 'aviso'
                ? 'bg-amber-50 border-amber-200 text-amber-950'
                : 'bg-red-50 border-red-200 text-red-900'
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

      <div className="flex rounded-xl border border-gray-200 bg-white p-1 shadow-sm">
        <button
          type="button"
          onClick={() => setTab('efectivo')}
          className={`flex-1 inline-flex items-center justify-center gap-2 rounded-lg px-3 py-2.5 text-sm font-semibold transition-colors ${
            tab === 'efectivo' ? 'bg-emerald-600 text-white' : 'text-gray-600 hover:bg-gray-50'
          }`}
        >
          <Banknote size={18} />
          Efectivo
        </button>
        <button
          type="button"
          onClick={() => setTab('mercaderia')}
          className={`flex-1 inline-flex items-center justify-center gap-2 rounded-lg px-3 py-2.5 text-sm font-semibold transition-colors ${
            tab === 'mercaderia' ? 'bg-amber-600 text-white' : 'text-gray-600 hover:bg-gray-50'
          }`}
        >
          <PackageMinus size={18} />
          Mercadería
        </button>
      </div>

      {tab === 'efectivo' ? (
        <form
          onSubmit={registrarEfectivo}
          className="bg-white rounded-2xl border border-gray-200 p-5 shadow-sm space-y-4"
        >
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Monto</label>
            <input
              type="text"
              inputMode="decimal"
              value={monto}
              onChange={(e) => setMonto(e.target.value)}
              placeholder="0,00"
              className="w-full max-w-xs px-3 py-2.5 border border-gray-300 rounded-xl text-lg font-semibold tabular-nums focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-400"
              autoFocus
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Dueño</label>
            <input
              type="text"
              value={motivoEf}
              onChange={(e) => setMotivoEf(e.target.value)}
              placeholder="Nombre del dueño"
              className="w-full px-3 py-2 border border-gray-300 rounded-xl text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={guardandoEf}
            className="px-5 py-2.5 rounded-xl bg-emerald-600 text-white font-semibold text-sm hover:bg-emerald-700 disabled:opacity-50"
          >
            {guardandoEf ? 'Guardando…' : 'Registrar retiro de efectivo'}
          </button>
        </form>
      ) : (
        <div className="space-y-4">
          {!producto ? (
            <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
              <div className="p-4 border-b border-gray-100 space-y-3">
                <div>
                  <label className="text-xs font-semibold text-gray-600 uppercase tracking-wide flex items-center gap-1.5 mb-1">
                    <ScanBarcode size={14} />
                    Escanear producto
                  </label>
                  <input
                    ref={scanRef}
                    type="text"
                    value={scanValue}
                    onChange={(e) => setScanValue(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault()
                        buscarPorCodigo(scanValue)
                      }
                    }}
                    placeholder="Código + Enter"
                    className="w-full px-3 py-2.5 border-2 border-amber-200 rounded-xl font-mono text-sm"
                    autoComplete="off"
                  />
                </div>
                <div className="relative">
                  <Search
                    size={18}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none"
                  />
                  <input
                    type="search"
                    value={busqueda}
                    onChange={(e) => setBusqueda(e.target.value)}
                    placeholder="Buscar por nombre o código…"
                    className="w-full pl-10 pr-3 py-2.5 border-2 border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-amber-500/30 focus:border-amber-400"
                  />
                </div>
              </div>
              <ul className="divide-y divide-gray-100 max-h-72 overflow-y-auto">
                {filtrados.map((p) => (
                  <li key={p.id}>
                    <button
                      type="button"
                      onClick={() => elegirProducto(p)}
                      className="w-full text-left px-4 py-3 hover:bg-amber-50/80 flex justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="font-medium text-gray-900 truncate">{p.nombre}</p>
                        <p className="text-xs font-mono text-gray-500">{p.codigo || 'Sin código'}</p>
                      </div>
                      <p className="text-sm tabular-nums text-gray-700 shrink-0">
                        {fmtCantidadStock(p.stock_actual, p.unidad_medida)}
                      </p>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <form
              onSubmit={registrarMercaderia}
              className="bg-white rounded-2xl border border-gray-200 p-5 shadow-sm space-y-4"
            >
              <div>
                <p className="text-lg font-semibold text-gray-900">{producto.nombre}</p>
                <p className="text-xs font-mono text-gray-500">{producto.codigo || 'Sin código'}</p>
                <p className="text-xs text-gray-500 mt-1">
                  Stock: {fmtCantidadStock(producto.stock_actual, producto.unidad_medida)}
                </p>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Cantidad {etiquetaCantidadUnidad(producto.unidad_medida)}
                </label>
                <input
                  ref={cantRef}
                  type={esVentaPorMedidaDecimal(producto.unidad_medida) ? 'text' : 'number'}
                  inputMode={esVentaPorMedidaDecimal(producto.unidad_medida) ? 'decimal' : 'numeric'}
                  min={esVentaPorMedidaDecimal(producto.unidad_medida) ? undefined : 1}
                  step={esVentaPorMedidaDecimal(producto.unidad_medida) ? undefined : 1}
                  value={cantidad}
                  onChange={(e) => setCantidad(e.target.value)}
                  className="w-full max-w-[10rem] px-3 py-2.5 border border-gray-300 rounded-xl text-lg font-semibold tabular-nums"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Dueño</label>
                <input
                  type="text"
                  value={motivoMer}
                  onChange={(e) => setMotivoMer(e.target.value)}
                  placeholder="Nombre del dueño"
                  className="w-full px-3 py-2 border border-gray-300 rounded-xl text-sm"
                />
              </div>
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setProducto(null)
                    setCantidad('')
                  }}
                  className="px-4 py-2.5 rounded-xl bg-gray-100 text-gray-700 text-sm font-medium"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={guardandoMer}
                  className="px-5 py-2.5 rounded-xl bg-amber-600 text-white font-semibold text-sm hover:bg-amber-700 disabled:opacity-50"
                >
                  {guardandoMer ? 'Guardando…' : 'Registrar retiro de mercadería'}
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      <section className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
        <div className="px-4 py-3 border-b border-gray-100 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-gray-800">Últimos retiros</h2>
          <span className="text-xs text-gray-500">{hoyLocalISO()}</span>
        </div>
        {loadingHist ? (
          <p className="p-6 text-center text-sm text-gray-500">Cargando…</p>
        ) : historial.length === 0 ? (
          <p className="p-6 text-center text-sm text-gray-500">Sin retiros registrados todavía.</p>
        ) : (
          <ul className="divide-y divide-gray-100 max-h-80 overflow-y-auto">
            {historial.map((r) => (
              <li key={r.id} className="px-4 py-3 text-sm flex flex-wrap justify-between gap-2">
                <div className="min-w-0">
                  <span
                    className={`inline-flex px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wide ${
                      r.tipo === 'efectivo'
                        ? 'bg-emerald-100 text-emerald-900'
                        : 'bg-amber-100 text-amber-900'
                    }`}
                  >
                    {r.tipo === 'efectivo' ? 'Efectivo' : 'Mercadería'}
                  </span>
                  <p className="mt-1 text-gray-900 font-medium">
                    {r.tipo === 'efectivo'
                      ? fmtMoney(r.monto)
                      : `${fmtCantidadStock(r.cantidad, 'unidad')} · ${r.producto_nombre || 'Producto'}`}
                  </p>
                  <p className="text-xs text-gray-500">
                    {fmtFechaHora(r.fecha)} · {r.registrado_por || '—'}
                    {r.motivo ? ` · ${r.motivo}` : ''}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}

export default Retiros
