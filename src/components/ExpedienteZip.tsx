import { useState, type DragEvent } from 'react'
import { unzip } from 'fflate'
import { AlertTriangle, CheckCircle2, FileArchive, FileText, Loader2, UploadCloud, X } from 'lucide-react'
import { useStore } from '../store/Store'
import { DOCUMENTOS_REQUERIDOS, TIPOS_DOCUMENTO, type Documento } from '../types'
import { fmtTamano, hoy, nombreCompleto, redimensionarImagen, uid } from '../lib/utils'
import { Field, Modal, Progress, Select, cx } from './ui'
import { ColaboradorSelect } from './ColaboradorSelect'
import { MAX_MB, cubre, subirArchivo } from './Documentos'
import { clasificarArchivo } from '../lib/clasificar'

const EXT_PERMITIDAS = /\.(pdf|jpe?g|png|webp|heic|gif|bmp|tiff?|docx?|xlsx?|txt|rtf|odt)$/i
const MIME: Record<string, string> = {
  pdf: 'application/pdf', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', bmp: 'image/bmp', heic: 'image/heic', tif: 'image/tiff', tiff: 'image/tiff',
  doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', txt: 'text/plain', rtf: 'application/rtf', odt: 'application/vnd.oasis.opendocument.text',
}
const mimeDe = (nombre: string) => MIME[nombre.split('.').pop()?.toLowerCase() ?? ''] ?? 'application/octet-stream'

interface Archivo {
  id: string
  file: File
  ruta: string
  tipo: string
  adicionales: string[]
  incluir: boolean
  problema?: string
  estado: 'pendiente' | 'subiendo' | 'listo' | 'error'
  error?: string
}

function leerZip(file: File): Promise<File[]> {
  return file.arrayBuffer().then((buf) => new Promise((resolve, reject) => {
    unzip(new Uint8Array(buf), { filter: (f) => !f.name.endsWith('/') && !/(^|\/)(__MACOSX|\.)/.test(f.name) && f.originalSize > 0 }, (err, datos) => {
      if (err) return reject(new Error('No se pudo abrir el ZIP. Verifica que no esté dañado ni protegido con contraseña.'))
      resolve(Object.entries(datos).map(([ruta, contenido]) => {
        const nombre = ruta.split('/').pop() || ruta
        const f = new File([contenido.slice()], nombre, { type: mimeDe(nombre) })
        Object.defineProperty(f, 'rutaZip', { value: ruta })
        return f
      }))
    })
  }))
}

export function SubirExpediente({ onClose, colaboradorId: fijo }: { onClose: () => void; colaboradorId?: string }) {
  const { empresa, db, guardarItem, puede } = useStore()
  const [colaboradorId, setColaboradorId] = useState(fijo ?? '')
  const [archivos, setArchivos] = useState<Archivo[]>([])
  const [leyendo, setLeyendo] = useState(false)
  const [error, setError] = useState('')
  const [fase, setFase] = useState<'seleccion' | 'subiendo' | 'terminado'>('seleccion')
  const [arrastrando, setArrastrando] = useState(false)
  const [usarFoto, setUsarFoto] = useState(true)
  const c = db.colaboradores.find((x) => x.id === colaboradorId)
  const existentes = db.documentos.filter((d) => d.colaboradorId === colaboradorId)

  const agregar = async (lista: FileList | File[]) => {
    setError(''); setLeyendo(true)
    try {
      const nuevos: Archivo[] = []
      for (const f of Array.from(lista)) {
        const archivosDe = /\.zip$/i.test(f.name) ? await leerZip(f) : [f]
        for (const a of archivosDe) {
          const tipos = clasificarArchivo(a.name)
          const problema = !EXT_PERMITIDAS.test(a.name) ? 'Tipo de archivo no permitido' : a.size > MAX_MB * 1048576 ? `Supera ${MAX_MB} MB` : undefined
          nuevos.push({ id: uid(), file: a, ruta: (a as File & { rutaZip?: string }).rutaZip ?? a.name, tipo: tipos[0] ?? 'Otro', adicionales: tipos.slice(1), incluir: !problema, problema, estado: 'pendiente' })
        }
      }
      if (!nuevos.length) setError('No se encontraron archivos dentro del ZIP.')
      setArchivos((p) => [...p, ...nuevos].sort((a, b) => a.ruta.localeCompare(b.ruta)))
    } catch (e) { setError((e as Error).message) }
    setLeyendo(false)
  }
  const actualizar = (id: string, cambios: Partial<Archivo>) => setArchivos((l) => l.map((a) => (a.id === id ? { ...a, ...cambios } : a)))
  const soltar = (e: DragEvent) => { e.preventDefault(); setArrastrando(false); if (e.dataTransfer.files.length) agregar(e.dataTransfer.files) }

  const seleccionados = archivos.filter((a) => a.incluir && !a.problema)
  const cubiertos = DOCUMENTOS_REQUERIDOS.filter((t) => seleccionados.some((a) => a.tipo === t || a.adicionales.includes(t)) || existentes.some((d) => cubre(d, t)))
  const foto = seleccionados.find((a) => (a.tipo === 'Fotografía' || a.adicionales.includes('Fotografía')) && a.file.type.startsWith('image/') && a.file.type !== 'image/heic')
  const puedeFoto = !!foto && !!c && puede('colaboradores', 'editar')
  const subidos = archivos.filter((a) => a.estado === 'listo').length
  const errores = archivos.filter((a) => a.estado === 'error')

  const subir = async () => {
    if (!c) return
    setFase('subiendo')
    let ok = 0
    for (const a of seleccionados) {
      actualizar(a.id, { estado: 'subiendo' })
      try {
        const id = uid()
        const ruta = await subirArchivo(a.file, empresa.id, c.id, id)
        const doc: Documento = { id, empresaId: empresa.id, colaboradorId: c.id, tipo: a.tipo, tiposAdicionales: a.adicionales.length ? a.adicionales : undefined, nombre: a.file.name, ruta, mime: a.file.type, tamano: a.file.size, fecha: hoy() }
        guardarItem('documentos', doc)
        actualizar(a.id, { estado: 'listo' })
        ok++
      } catch (e) {
        actualizar(a.id, { estado: 'error', error: (e as Error).message })
      }
    }
    if (puedeFoto && usarFoto && foto) {
      try { guardarItem('colaboradores', { ...c, foto: await redimensionarImagen(foto.file) }) } catch { /* la foto es opcional */ }
    }
    if (ok) guardarItem('eventos', { id: uid(), empresaId: empresa.id, colaboradorId: c.id, fecha: new Date().toISOString().slice(0, 16), modulo: 'Expedientes', accion: `Expediente cargado: ${ok} documento(s) de ${nombreCompleto(c)}` })
    setFase('terminado')
  }

  return (
    <Modal open onClose={fase === 'subiendo' ? () => {} : onClose} title="Subir expediente completo" wide
      footer={fase === 'terminado'
        ? <button className="btn-primary" onClick={onClose}>Listo</button>
        : <>
          <button className="btn-secondary" disabled={fase === 'subiendo'} onClick={onClose}>Cancelar</button>
          <button className="btn-accent" disabled={!c || !seleccionados.length || fase === 'subiendo'} onClick={subir}>
            {fase === 'subiendo' ? <><Loader2 size={16} className="animate-spin" /> Subiendo {subidos + errores.length + 1} de {seleccionados.length}…</> : <><UploadCloud size={16} /> Subir {seleccionados.length} documento{seleccionados.length === 1 ? '' : 's'}</>}
          </button>
        </>}>
      <div className="space-y-4">
        {!fijo && <Field label="Colaborador *"><ColaboradorSelect value={colaboradorId} onChange={setColaboradorId} incluirBajas required /></Field>}
        {fijo && c && <p className="text-sm text-slate-600">Expediente de <b className="text-primary-800">{nombreCompleto(c)}</b></p>}

        {fase === 'seleccion' && (
          <label onDragOver={(e) => { e.preventDefault(); setArrastrando(true) }} onDragLeave={() => setArrastrando(false)} onDrop={soltar}
            className={cx('flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed p-6 text-center transition', arrastrando ? 'border-accent-500 bg-accent-50' : 'border-primary-300 bg-primary-50/40 hover:border-accent-500')}>
            {leyendo ? <Loader2 className="animate-spin text-primary-500" size={32} /> : <FileArchive className="text-primary-600" size={32} />}
            <span className="font-semibold text-primary-800">{leyendo ? 'Abriendo archivos…' : 'Arrastra aquí la carpeta comprimida (.zip) o haz clic para elegirla'}</span>
            <span className="text-xs text-slate-500">También puedes elegir varios archivos sueltos a la vez (PDF, imágenes, Word). Máximo {MAX_MB} MB por archivo.</span>
            <input type="file" multiple className="hidden" accept=".zip,application/zip,.pdf,image/*,.doc,.docx,.xls,.xlsx" onChange={(e) => { if (e.target.files?.length) agregar(e.target.files); e.target.value = '' }} />
          </label>
        )}
        {error && <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>}

        {archivos.length > 0 && (
          <>
            <div className="overflow-hidden rounded-lg border border-slate-200">
              <div className="flex items-center justify-between bg-primary-600 px-3 py-2 text-sm font-bold text-white">
                <span>{archivos.length} archivo{archivos.length === 1 ? '' : 's'} encontrado{archivos.length === 1 ? '' : 's'}</span>
                <span className="font-normal text-white/80">Revisa el tipo detectado de cada documento</span>
              </div>
              <ul className="max-h-[45vh] divide-y divide-slate-100 overflow-y-auto">
                {archivos.map((a) => (
                  <li key={a.id} className={cx('flex flex-wrap items-center gap-3 px-3 py-2.5', (!a.incluir || a.problema) && 'bg-slate-50 opacity-70')}>
                    {fase === 'seleccion'
                      ? <input type="checkbox" className="h-4 w-4 accent-primary-600" disabled={!!a.problema} checked={a.incluir && !a.problema} onChange={(e) => actualizar(a.id, { incluir: e.target.checked })} aria-label={`Incluir ${a.file.name}`} />
                      : a.estado === 'listo' ? <CheckCircle2 size={18} className="text-accent-600" /> : a.estado === 'error' ? <AlertTriangle size={18} className="text-rose-600" /> : a.estado === 'subiendo' ? <Loader2 size={18} className="animate-spin text-primary-500" /> : <FileText size={18} className="text-slate-400" />}
                    <div className="min-w-[12rem] flex-1">
                      <div className="truncate text-sm font-semibold text-primary-900" title={a.ruta}>{a.file.name}</div>
                      <div className="truncate text-xs text-slate-500">{a.ruta !== a.file.name ? `${a.ruta} · ` : ''}{fmtTamano(a.file.size)}{a.problema && <b className="text-rose-600"> · {a.problema}</b>}{a.error && <b className="text-rose-600"> · {a.error}</b>}</div>
                      {a.adicionales.length > 0 && (
                        <div className="mt-1 flex flex-wrap gap-1">
                          <span className="text-[11px] text-slate-500">También incluye:</span>
                          {a.adicionales.map((t) => (
                            <span key={t} className="inline-flex items-center gap-1 rounded bg-accent-100 px-1.5 text-[11px] font-semibold text-accent-800">{t}
                              {fase === 'seleccion' && <button onClick={() => actualizar(a.id, { adicionales: a.adicionales.filter((x) => x !== t) })} aria-label={`Quitar ${t}`}><X size={11} /></button>}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                    <Select className="w-56 py-1.5 text-xs" disabled={fase !== 'seleccion' || !!a.problema} value={a.tipo} onChange={(e) => actualizar(a.id, { tipo: e.target.value, adicionales: a.adicionales.filter((x) => x !== e.target.value) })}>
                      {TIPOS_DOCUMENTO.map((t) => <option key={t}>{t}</option>)}
                    </Select>
                    {fase === 'seleccion' && <button className="text-slate-400 hover:text-rose-600" onClick={() => setArchivos((l) => l.filter((x) => x.id !== a.id))} aria-label="Quitar de la lista"><X size={16} /></button>}
                  </li>
                ))}
              </ul>
            </div>

            {c && (
              <div className="rounded-lg border border-slate-200 p-3">
                <div className="mb-2 flex items-center justify-between text-sm">
                  <span className="font-semibold text-primary-800">Con estos archivos el expediente queda al {Math.round((cubiertos.length / DOCUMENTOS_REQUERIDOS.length) * 100)}%</span>
                  <span className="text-slate-500">{cubiertos.length} de {DOCUMENTOS_REQUERIDOS.length} requeridos</span>
                </div>
                <Progress value={(cubiertos.length / DOCUMENTOS_REQUERIDOS.length) * 100} />
                {cubiertos.length < DOCUMENTOS_REQUERIDOS.length && <p className="mt-2 text-xs text-slate-600"><b>Faltarían:</b> {DOCUMENTOS_REQUERIDOS.filter((t) => !cubiertos.includes(t)).join(', ')}</p>}
              </div>
            )}

            {puedeFoto && fase === 'seleccion' && (
              <label className="flex items-center gap-2 text-sm text-slate-700">
                <input type="checkbox" className="h-4 w-4 accent-primary-600" checked={usarFoto} onChange={(e) => setUsarFoto(e.target.checked)} />
                Usar «{foto!.file.name}» como fotografía de perfil{c?.foto ? ' (reemplaza la actual)' : ''}
              </label>
            )}

            {fase === 'terminado' && (
              <p className={cx('rounded-lg px-3 py-2 text-sm font-semibold', errores.length ? 'bg-amber-50 text-amber-800' : 'bg-accent-100 text-accent-800')}>
                {subidos} documento{subidos === 1 ? '' : 's'} subido{subidos === 1 ? '' : 's'} al expediente{errores.length ? ` · ${errores.length} no se pudieron subir (revisa la lista)` : ' ✓'}
              </p>
            )}
          </>
        )}
      </div>
    </Modal>
  )
}
