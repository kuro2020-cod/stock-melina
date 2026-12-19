import { useEffect, useState } from 'react'
import { productosAPI, categoriasAPI } from '../services/api'
import { Edit, Trash2, Package, Search } from 'lucide-react'
import ProductoModal from '../components/ProductoModal'
import { esUnidadLitro, esVentaPorMedidaDecimal, UMBRAL_KG_SIN_MINIMO, UMBRAL_STOCK_SIN_MINIMO, fmtCantidadStock } from '../utils/unidades'
import {
  productoNoControlaStock,
  esProductoSistema,
  fmtFechaVencimiento,
  vencimientoVencido
} from '../utils/stockProducto'

/** Sin mínimo: unidades ≤2; kg/l ≤0.5 (alineado con backend) */
function esStockBajo(stockActual, stockMinimo, unidadMedida, producto) {
  if (productoNoControlaStock(producto)) return false
  const min = Number(stockMinimo) || 0
  const act = Number(stockActual) || 0
  if (min > 0) return act <= min
  if (esVentaPorMedidaDecimal(unidadMedida)) return act <= UMBRAL_KG_SIN_MINIMO
  return act <= UMBRAL_STOCK_SIN_MINIMO
}

const Productos = () => {
  const [productos, setProductos] = useState([])
  const [productosFiltrados, setProductosFiltrados] = useState([])
  const [categorias, setCategorias] = useState([])
  const [loading, setLoading] = useState(true)
  const [showModal, setShowModal] = useState(false)
  const [selectedProducto, setSelectedProducto] = useState(null)
  const [searchTerm, setSearchTerm] = useState('')
  const [filterCategoria, setFilterCategoria] = useState('')
  const [filterStock, setFilterStock] = useState('todos') // todos, bajo, normal

  useEffect(() => {
    loadProductos()
    loadCategorias()
  }, [])

  useEffect(() => {
    filtrarProductos()
  }, [searchTerm, filterCategoria, filterStock, productos])

  const loadProductos = async () => {
    try {
      const response = await productosAPI.getAll()
      setProductos(response.data)
      setProductosFiltrados(response.data)
    } catch (error) {
      console.error('Error al cargar productos:', error)
    } finally {
      setLoading(false)
    }
  }

  const loadCategorias = async () => {
    try {
      const response = await categoriasAPI.getAll()
      setCategorias(response.data)
    } catch (error) {
      console.error('Error al cargar categorías:', error)
    }
  }

  const filtrarProductos = () => {
    let filtrados = productos.filter((p) => !esProductoSistema(p))

    // Filtro por búsqueda
    if (searchTerm) {
      const term = searchTerm.toLowerCase()
      filtrados = filtrados.filter(p => 
        p.nombre?.toLowerCase().includes(term) ||
        p.codigo?.toLowerCase().includes(term) ||
        p.descripcion?.toLowerCase().includes(term)
      )
    }

    // Filtro por categoría
    if (filterCategoria) {
      filtrados = filtrados.filter(p => p.categoria_id == filterCategoria)
    }

    // Filtro por stock (misma lógica que dashboard / API)
    if (filterStock === 'bajo') {
      filtrados = filtrados.filter((p) =>
        esStockBajo(p.stock_actual, p.stock_minimo, p.unidad_medida, p)
      )
    } else if (filterStock === 'normal') {
      filtrados = filtrados.filter(
        (p) => !productoNoControlaStock(p) && !esStockBajo(p.stock_actual, p.stock_minimo, p.unidad_medida, p)
      )
    }

    setProductosFiltrados(filtrados)
  }

  const handleDelete = async (id) => {
    if (window.confirm('¿Estás seguro de eliminar este producto?')) {
      try {
        await productosAPI.delete(id)
        loadProductos()
      } catch (error) {
        console.error('Error al eliminar producto:', error)
        const errorMessage = error.response?.data?.error || 'Error al eliminar el producto'
        alert(errorMessage)
      }
    }
  }

  const handleEdit = (producto) => {
    setSelectedProducto(producto)
    setShowModal(true)
  }

  const handleModalClose = () => {
    setShowModal(false)
    setSelectedProducto(null)
    loadProductos()
  }

  const getStockColor = (stock, minimo, unidadMedida) => {
    if (esStockBajo(stock, minimo, unidadMedida)) return 'text-red-600 font-bold'
    const m = Number(minimo) || 0
    if (m > 0 && stock <= m * 1.5) return 'text-yellow-600'
    return 'text-green-600'
  }

  if (loading) {
    return <div className="text-center py-12">Cargando productos...</div>
  }

  return (
    <div>
      <div className="mb-8">
        <h2 className="page-title">Productos</h2>
      </div>

      {/* Filtros y búsqueda */}
      <div className="bg-white rounded-lg shadow p-4 mb-6">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400" size={20} />
            <input
              type="text"
              placeholder="Buscar por nombre, código o descripción..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-brand-500 focus:border-transparent"
            />
          </div>
          <div>
            <select
              value={filterCategoria}
              onChange={(e) => setFilterCategoria(e.target.value)}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-brand-500 focus:border-transparent"
            >
              <option value="">Todas las categorías</option>
              {categorias.map(cat => (
                <option key={cat.id} value={cat.id}>{cat.nombre}</option>
              ))}
            </select>
          </div>
          <div>
            <select
              value={filterStock}
              onChange={(e) => setFilterStock(e.target.value)}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-brand-500 focus:border-transparent"
            >
              <option value="todos">Todos los productos</option>
              <option value="bajo">Stock bajo</option>
              <option value="normal">Stock normal</option>
            </select>
          </div>
        </div>
        {productosFiltrados.length !== productos.length && (
          <div className="mt-3 text-sm text-gray-600">
            Mostrando {productosFiltrados.length} de {productos.length} productos
          </div>
        )}
      </div>

      {productos.length === 0 ? (
        <div className="bg-white rounded-lg shadow p-12 text-center">
          <Package className="mx-auto text-gray-400 mb-4" size={48} />
          <p className="text-gray-600">No hay productos registrados</p>
        </div>
      ) : productosFiltrados.length === 0 ? (
        <div className="bg-white rounded-lg shadow p-12 text-center">
          <Package className="mx-auto text-gray-400 mb-4" size={48} />
          <p className="text-gray-600">No se encontraron productos con los filtros aplicados</p>
        </div>
      ) : (
        <div className="bg-white rounded-lg shadow overflow-hidden">
          <div className="overflow-x-auto">
            <table className="min-w-full">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Código</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Nombre</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Categoría</th>
                  <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase">Stock</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Vencimiento</th>
                  <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase">Precio Compra</th>
                  <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase">Precio Venta</th>
                  <th className="px-6 py-3 text-center text-xs font-medium text-gray-500 uppercase">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {productosFiltrados.map((producto) => (
                  <tr key={producto.id} className="hover:bg-gray-50">
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                      {producto.codigo || '-'}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="text-sm font-medium text-gray-900">{producto.nombre}</div>
                      {producto.descripcion && (
                        <div className="text-sm text-gray-500">{producto.descripcion}</div>
                      )}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      {producto.categoria_nombre || 'Sin categoría'}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-right">
                      {productoNoControlaStock(producto) ? (
                        <span className="text-sm font-medium text-violet-700">Sin stock</span>
                      ) : (
                        <>
                          <span
                            className={`text-sm font-medium ${getStockColor(producto.stock_actual, producto.stock_minimo, producto.unidad_medida)}`}
                          >
                            {fmtCantidadStock(producto.stock_actual, producto.unidad_medida)}
                          </span>
                          {esStockBajo(producto.stock_actual, producto.stock_minimo, producto.unidad_medida, producto) && (
                            <div className="text-xs text-red-500">
                              {Number(producto.stock_minimo) > 0
                                ? `Mín: ${producto.stock_minimo}`
                                : esVentaPorMedidaDecimal(producto.unidad_medida)
                                  ? `Stock bajo (≤${UMBRAL_KG_SIN_MINIMO} ${esUnidadLitro(producto.unidad_medida) ? 'l' : 'kg'})`
                                  : `Stock bajo (≤${UMBRAL_STOCK_SIN_MINIMO})`}
                            </div>
                          )}
                        </>
                      )}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm">
                      <span
                        className={
                          vencimientoVencido(producto)
                            ? 'font-semibold text-red-600'
                            : 'text-gray-700'
                        }
                      >
                        {fmtFechaVencimiento(producto)}
                      </span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-right text-sm text-gray-900">
                      ${Number(producto.precio_compra || 0).toLocaleString('es-ES', { minimumFractionDigits: 2 })}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-right text-sm text-gray-900">
                      ${Number(producto.precio_venta || 0).toLocaleString('es-ES', { minimumFractionDigits: 2 })}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-center text-sm font-medium">
                      <div className="flex justify-center space-x-2">
                        <button
                          onClick={() => handleEdit(producto)}
                          className="text-indigo-600 hover:text-indigo-900"
                          title="Editar"
                        >
                          <Edit size={18} />
                        </button>
                        <button
                          onClick={() => handleDelete(producto.id)}
                          className="text-red-600 hover:text-red-900"
                          title="Eliminar"
                        >
                          <Trash2 size={18} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {showModal && selectedProducto && (
        <ProductoModal producto={selectedProducto} onClose={handleModalClose} />
      )}
    </div>
  )
}

export default Productos

