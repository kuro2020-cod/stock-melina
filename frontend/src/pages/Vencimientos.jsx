import { useCallback, useEffect, useState } from 'react'
import { CalendarClock, AlertTriangle, RefreshCw, Package } from 'lucide-react'
import { productosAPI } from '../services/api'
import { fmtFechaVencimiento, productoNoControlaStock } from '../utils/stockProducto'
import { fmtCantidadStock } from '../utils/unidades'
import ProductoModal from '../components/ProductoModal'

const etiquetaDias = (n) => {
  if (n == null) return '—'
  if (n < 0) return `Vencido hace ${Math.abs(n)} día${Math.abs(n) === 1 ? '' : 's'}`
  if (n === 0) return 'Vence hoy'
  if (n === 1) return 'Vence mañana'
  return `En ${n} días`
}

const Vencimientos = () => {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [productoEditar, setProductoEditar] = useState(null)

  const cargar = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const { data: res } = await productosAPI.getVencimientos({ dias: 7 })
      setData(res)
    } catch (e) {
      setError(e.response?.data?.error || 'No se pudieron cargar los vencimientos')
      setData(null)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    cargar()
  }, [cargar])

  const productos = data?.productos || []

  return (
    <div>
      <header className="page-header mb-6 flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
        <div>
          <h2 className="page-title mb-1 flex items-center gap-2">
            <CalendarClock className="text-amber-600 dark:text-amber-300" size={28} />
            Vencimientos
          </h2>
          <p className="page-subtitle">
            Productos vencidos y los que vencen en los próximos 7 días.
          </p>
        </div>
        <button
          type="button"
          onClick={cargar}
          disabled={loading}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-amber-600 text-white text-sm font-semibold hover:bg-amber-700 disabled:opacity-50"
        >
          <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
          Actualizar
        </button>
      </header>

      {error && (
        <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900 flex gap-2">
          <AlertTriangle size={18} className="shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {loading && !data ? (
        <p className="text-sm text-gray-500 py-10 text-center">Cargando vencimientos…</p>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-6">
            <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3">
              <p className="text-xs text-red-800 uppercase font-semibold">Vencidos</p>
              <p className="text-2xl font-bold text-red-900 tabular-nums mt-1">
                {data?.cantidad_vencidos || 0}
              </p>
            </div>
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3">
              <p className="text-xs text-amber-800 uppercase font-semibold">Vencen hoy</p>
              <p className="text-2xl font-bold text-amber-900 tabular-nums mt-1">
                {data?.cantidad_hoy || 0}
              </p>
            </div>
            <div className="rounded-xl border border-orange-200 bg-orange-50 px-4 py-3">
              <p className="text-xs text-orange-800 uppercase font-semibold">Próximos 7 días</p>
              <p className="text-2xl font-bold text-orange-900 tabular-nums mt-1">
                {data?.cantidad_proximos || 0}
              </p>
            </div>
          </div>

          {productos.length === 0 ? (
            <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-12 text-center">
              <Package className="mx-auto text-gray-400 mb-3" size={44} />
              <p className="text-gray-600 text-sm">No hay productos vencidos ni por vencer esta semana.</p>
            </div>
          ) : (
            <div className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden">
              <div className="overflow-x-auto">
                <table className="min-w-full text-sm">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="px-5 py-3 text-left text-xs font-medium text-gray-500 uppercase">Producto</th>
                      <th className="px-5 py-3 text-left text-xs font-medium text-gray-500 uppercase">Categoría</th>
                      <th className="px-5 py-3 text-right text-xs font-medium text-gray-500 uppercase">Stock</th>
                      <th className="px-5 py-3 text-left text-xs font-medium text-gray-500 uppercase">Vencimiento</th>
                      <th className="px-5 py-3 text-left text-xs font-medium text-gray-500 uppercase">Estado</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {productos.map((p) => (
                      <tr
                        key={p.id}
                        className="hover:bg-slate-50/80 cursor-pointer"
                        onClick={() => setProductoEditar(p)}
                      >
                        <td className="px-5 py-3">
                          <p className="font-medium text-gray-900">{p.nombre}</p>
                          <p className="text-xs text-gray-500">{p.codigo || 'Sin código'}</p>
                        </td>
                        <td className="px-5 py-3 text-gray-600">{p.categoria_nombre || 'Sin categoría'}</td>
                        <td className="px-5 py-3 text-right tabular-nums text-gray-800">
                          {productoNoControlaStock(p)
                            ? 'Sin stock'
                            : fmtCantidadStock(p.stock_actual, p.unidad_medida)}
                        </td>
                        <td className="px-5 py-3 font-semibold tabular-nums text-gray-900">
                          {fmtFechaVencimiento(p)}
                        </td>
                        <td className="px-5 py-3">
                          <span
                            className={`inline-flex px-2 py-0.5 rounded-full text-xs font-semibold ${
                              p.estado === 'vencido'
                                ? 'bg-red-100 text-red-800'
                                : p.estado === 'hoy'
                                  ? 'bg-amber-100 text-amber-900'
                                  : 'bg-orange-100 text-orange-900'
                            }`}
                          >
                            {etiquetaDias(p.dias_restantes)}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}

      {productoEditar && (
        <ProductoModal
          producto={productoEditar}
          onClose={() => {
            setProductoEditar(null)
            cargar()
          }}
        />
      )}
    </div>
  )
}

export default Vencimientos
