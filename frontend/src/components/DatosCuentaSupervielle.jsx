import { useState } from 'react'
import { Copy, Check, Landmark } from 'lucide-react'

async function copiar(texto) {
  try {
    await navigator.clipboard.writeText(texto)
    return true
  } catch {
    return false
  }
}

export default function DatosCuentaSupervielle({ cuenta, className = '' }) {
  const [copied, setCopied] = useState(null)

  const copiarCampo = async (key, valor) => {
    if (!valor) return
    const ok = await copiar(valor)
    if (ok) {
      setCopied(key)
      window.setTimeout(() => setCopied(null), 1600)
    }
  }

  const campos = [
    { key: 'titular', label: 'Titular', valor: cuenta?.titular },
    { key: 'alias', label: 'Alias', valor: cuenta?.alias },
    { key: 'cbu', label: 'CBU', valor: cuenta?.cbu },
    { key: 'cuenta', label: 'Cuenta', valor: cuenta?.cuenta },
    { key: 'cuit', label: 'CUIT', valor: cuenta?.cuit }
  ].filter((c) => c.valor)

  if (!cuenta?.configurado && campos.length === 0) {
    return (
      <div
        className={`rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950 ${className}`}
      >
        Falta cargar alias o CBU de Supervielle en{' '}
        <code className="bg-amber-100 px-1 rounded">backend/.env</code> (
        <code className="bg-amber-100 px-1 rounded">SUPERVIELLE_ALIAS</code> /{' '}
        <code className="bg-amber-100 px-1 rounded">SUPERVIELLE_CBU</code>).
      </div>
    )
  }

  return (
    <div className={`rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 ${className}`}>
      <p className="text-xs font-bold uppercase tracking-wide text-rose-800 flex items-center gap-1.5">
        <Landmark size={14} />
        Banco Supervielle
      </p>
      <ul className="mt-2 space-y-1.5">
        {campos.map((c) => (
          <li key={c.key} className="flex items-center gap-2 min-w-0">
            <span className="text-[11px] uppercase tracking-wide text-rose-700 w-16 shrink-0">
              {c.label}
            </span>
            <span className="flex-1 font-semibold text-rose-900 text-sm truncate" title={c.valor}>
              {c.valor}
            </span>
            <button
              type="button"
              onClick={() => copiarCampo(c.key, c.valor)}
              className="shrink-0 inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold border border-rose-300 text-rose-800 hover:bg-white/80"
            >
              {copied === c.key ? <Check size={12} /> : <Copy size={12} />}
              {copied === c.key ? 'Copiado' : 'Copiar'}
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}
