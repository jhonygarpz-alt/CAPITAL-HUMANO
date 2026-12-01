import { useRef, useState, type FormEvent } from 'react'
import { Check, History, Plus, Printer, Trash2, X, CalendarDays } from 'lucide-react'
import { diaRegreso, imprimirSolicitudVacaciones } from '../lib/solicitudVacaciones'
import { kardexVacaciones, movimientosVacaciones } from '../lib/vacaciones'
import { useStore } from '../store/Store'
import type { Colaborador, Vacacion } from '../types'
import { diasHabiles, fmtFecha, hoy, nombreCompleto, periodoVacacional, uid } from '../lib/utils'
import { Badge, Empty, Field, Input, Modal, Seccion, Table, Textarea, confirmar } from './ui'
import { ColaboradorSelect } from './ColaboradorSelect'

/** Saldo de vacaciones del periodo vigente. */
export function saldoVacaciones(c: Colaborador, vacaciones: Vacacion[]) {
  const p = periodoVacacional(c.fechaIngreso)
  const usados = vacaciones
    .filter((v) => v.colaboradorId === c.id && v.estatus === 'Aprobada' && v.fechaInicio >= p.inicio && v.fechaInicio <= p.fin)
    .reduce((s, v) => s + v.dias, 0)
  const pendientes = vacaciones.filter((v) => v.colaboradorId === c.id && v.estatus === 'Pendiente').reduce((s, v) => s + v.dias, 0)
  /** saldo puede ser negativo (días anticipados); disponibles nunca es menor que cero */
  return { ...p, usados, pendientes, saldo: p.dias - usados, disponibles: Math.max(0, p.dias - usados) }
}

export function VacacionForm({ open, onClose, colaboradorId }: { open: boolean; onClose: () => void; colaboradorId?: string }) {
  const { empresa, db, guardarItem } = useStore()
  const [v, setV] = useState<Vacacion>({ id: uid(), empresaId: empresa.id, colaboradorId: colaboradorId ?? '', fechaInicio: hoy(), fechaFin: hoy(), dias: 1, estatus: 'Pendiente', fechaSolicitud: hoy() })
  const c = db.colaboradores.find((x) => x.id === v.colaboradorId)
  const saldo = c ? saldoVacaciones(c, db.vacaciones) : null
  const fechas = (ini: string, fin: string) => {
    if (fin < ini) fin = ini
    setV({ ...v, fechaInicio: ini, fechaFin: fin, dias: diasHabiles(ini, fin) })
  }
  const imprimir = useRef(false)
  const submit = (e: FormEvent) => {
    e.preventDefault()
    guardarItem('vacaciones', v, { colaboradorId: v.colaboradorId, accion: v.estatus === 'Aprobada' ? `Vacaciones registradas como tomadas: ${v.dias} día(s) de ${c ? nombreCompleto(c) : ''}` : `Solicitud de ${v.dias} día(s) de vacaciones de ${c ? nombreCompleto(c) : ''}` })
    if (imprimir.current && c) imprimirSolicitudVacaciones(c, v, empresa, db.vacaciones)
    onClose()
  }
  return (
    <Modal open={open} onClose={onClose} title="Registrar vacaciones"
      footer={<><button className="btn-secondary" onClick={onClose}>Cancelar</button><button form="form-vac" className="btn-secondary" disabled={!v.colaboradorId || v.dias < 1} onClick={() => { imprimir.current = false }}>Registrar</button><button form="form-vac" className="btn-accent" disabled={!v.colaboradorId || v.dias < 1} onClick={() => { imprimir.current = true }}><Printer size={16} /> Registrar e imprimir</button></>}>
      <form id="form-vac" onSubmit={submit} className="space-y-3">
        {!colaboradorId && <Field label="Colaborador *"><ColaboradorSelect value={v.colaboradorId} onChange={(id) => setV({ ...v, colaboradorId: id })} required /></Field>}
        <div className="grid gap-2 sm:grid-cols-2">
          {([['Pendiente', 'Solicitud por aprobar', 'El colaborador pide días; se aprueban después'], ['Aprobada', 'Vacaciones ya tomadas o aprobadas', 'Registra días que ya disfrutó o que ya autorizaste']] as const).map(([est, t, d]) => (
            <button type="button" key={est} onClick={() => setV({ ...v, estatus: est })} className={`rounded-lg border-2 p-3 text-left transition ${v.estatus === est ? 'border-accent-500 bg-accent-50' : 'border-slate-200 hover:border-primary-300'}`}>
              <b className="block text-sm text-primary-800">{t}</b><span className="text-xs text-slate-500">{d}</span>
            </button>
          ))}
        </div>
        {saldo && (
          <div className="grid grid-cols-4 gap-2 rounded-xl bg-primary-50 p-3 text-center text-sm">
            <div><div className="text-lg font-bold text-primary-700">{saldo.dias}</div><div className="text-xs text-slate-600">Le corresponden</div></div>
            <div><div className="text-lg font-bold text-primary-700">{saldo.usados}</div><div className="text-xs text-slate-600">Ya tomados</div></div>
            <div><div className="text-lg font-bold text-amber-600">{saldo.pendientes}</div><div className="text-xs text-slate-600">Por aprobar</div></div>
            <div><div className={`text-lg font-bold ${saldo.saldo < 0 ? 'text-rose-600' : 'text-accent-700'}`}>{saldo.saldo}</div><div className="text-xs text-slate-600">{saldo.saldo < 0 ? 'Anticipados' : 'Pendientes'}</div></div>
          </div>
        )}
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Desde"><Input type="date" required value={v.fechaInicio} onChange={(e) => fechas(e.target.value, v.fechaFin)} /></Field>
          <Field label="Hasta"><Input type="date" required value={v.fechaFin} min={v.fechaInicio} onChange={(e) => fechas(v.fechaInicio, e.target.value)} /></Field>
          <Field label="Días hábiles" hint="Lun–vie; puedes ajustar"><Input type="number" min={1} value={v.dias} onChange={(e) => setV({ ...v, dias: Number(e.target.value) })} /></Field>
        </div>
        {saldo && v.dias > saldo.disponibles && <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-700">⚠ Excede los días pendientes ({saldo.disponibles}); quedarán {v.dias - saldo.disponibles} día(s) como anticipados.</p>}
        <Field label="Comentario"><Textarea value={v.comentario ?? ''} onChange={(e) => setV({ ...v, comentario: e.target.value })} /></Field>
      </form>
    </Modal>
  )
}

/** Kardex de vacaciones del colaborador: resumen del periodo vigente, movimientos y saldo por año de servicio. */
export function KardexVacaciones({ c, onNueva }: { c: Colaborador; onNueva: () => void }) {
  const { db, guardarItem, eliminarItem } = useStore()
  const empresa = db.empresas.find((e) => e.id === c.empresaId)
  const periodos = kardexVacaciones(c, db.vacaciones).reverse()
  const vig = periodos[0]
  const propias = db.vacaciones.filter((v) => v.colaboradorId === c.id).sort((a, b) => b.fechaInicio.localeCompare(a.fechaInicio))
  const movs = new Map(movimientosVacaciones(c, db.vacaciones).map((m) => [m.v.id, m]))
  const cambiar = (v: Vacacion, estatus: Vacacion['estatus']) => guardarItem('vacaciones', { ...v, estatus }, { colaboradorId: c.id, accion: `Vacaciones ${estatus.toLowerCase()} (${v.dias} días) de ${nombreCompleto(c)}` })
  const tarjeta = (l: string, val: string | number, cls = 'text-primary-700') => (
    <div className="card border-b-4 border-b-accent-500 p-4"><div className={`text-2xl font-extrabold ${cls}`}>{val}</div><div className="text-sm text-slate-600">{l}</div></div>
  )
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-6">
        {tarjeta('Fecha de ingreso', fmtFecha(c.fechaIngreso), 'text-primary-700 text-lg')}
        {tarjeta('Años cumplidos', vig?.anio ?? 0)}
        {tarjeta('Días que corresponden', vig?.dias ?? 0)}
        {tarjeta('Días tomados', vig?.tomados ?? 0)}
        {tarjeta('Por aprobar', vig?.porAprobar ?? 0, 'text-amber-600')}
        {tarjeta(vig && vig.saldo < 0 ? 'Días anticipados' : 'Días pendientes', vig ? Math.abs(vig.saldo) : 0, vig && vig.saldo < 0 ? 'text-rose-600' : 'text-accent-700')}
      </div>
      {vig && <p className="text-xs text-slate-500">Periodo vigente: {fmtFecha(vig.inicio)} al {fmtFecha(vig.fin)}{vig.anio === 0 ? ' · primer año de servicio: los días se generan al cumplir el primer aniversario; los que tome antes cuentan como anticipados' : ''} (Ley Federal del Trabajo, reforma 2023).</p>}

      <Seccion titulo="Movimientos de vacaciones" icon={CalendarDays} acciones={<button className="btn border border-accent-600 bg-accent-500 py-1.5 text-sm text-primary-900 hover:bg-accent-400" onClick={onNueva}><Plus size={16} /> Registrar vacaciones</button>}>
        {propias.length === 0 ? <Empty title="Sin vacaciones registradas" text="Registra las solicitudes o los días que ya tomó para llevar su saldo." /> : (
          <Table head={<><th className="th">Del</th><th className="th">Al</th><th className="th">Regreso</th><th className="th text-center">Días</th><th className="th text-center">Saldo antes</th><th className="th text-center">Saldo después</th><th className="th">Estatus</th><th className="th" /></>}>
            {propias.map((v) => {
              const m = movs.get(v.id)
              return (
                <tr key={v.id} className="hover:bg-accent-50">
                  <td className="td">{fmtFecha(v.fechaInicio)}</td><td className="td">{fmtFecha(v.fechaFin)}</td><td className="td text-slate-600">{fmtFecha(diaRegreso(v.fechaFin))}</td>
                  <td className="td text-center font-bold">{v.dias}</td>
                  <td className="td text-center">{m ? m.saldoAntes : '—'}</td>
                  <td className={`td text-center font-bold ${m && m.saldoDespues < 0 ? 'text-rose-600' : 'text-primary-800'}`}>{m ? m.saldoDespues : '—'}</td>
                  <td className="td"><Badge>{v.estatus}</Badge></td>
                  <td className="td text-right">
                    <div className="flex justify-end">
                      {v.estatus === 'Pendiente' && <>
                        <button className="btn-ghost px-2 text-accent-700" title="Aprobar" onClick={() => cambiar(v, 'Aprobada')}><Check size={16} /></button>
                        <button className="btn-ghost px-2 text-rose-600" title="Rechazar" onClick={() => cambiar(v, 'Rechazada')}><X size={16} /></button>
                      </>}
                      {empresa && <button className="btn-ghost px-2" title="Imprimir solicitud" onClick={() => imprimirSolicitudVacaciones(c, v, empresa, db.vacaciones)}><Printer size={16} /></button>}
                      <button className="btn-ghost px-2 text-slate-400 hover:text-rose-600" title="Eliminar" onClick={() => confirmar('¿Eliminar este registro de vacaciones?') && eliminarItem('vacaciones', v.id, { colaboradorId: c.id, accion: `Registro de vacaciones eliminado (${v.dias} días)` })}><Trash2 size={16} /></button>
                    </div>
                  </td>
                </tr>
              )
            })}
          </Table>
        )}
      </Seccion>

      <Seccion titulo="Saldo por año de servicio" icon={History}>
        <Table head={<><th className="th">Año de servicio</th><th className="th">Periodo</th><th className="th text-center">Corresponden</th><th className="th text-center">Tomados</th><th className="th text-center">Por aprobar</th><th className="th text-center">Saldo</th></>}>
          {periodos.map((p) => (
            <tr key={p.anio} className={p.vigente ? 'bg-accent-50/60' : ''}>
              <td className="td font-semibold text-primary-800">{p.anio === 0 ? 'Primer año' : `${p.anio}° aniversario`}{p.vigente && <span className="ml-2 rounded bg-accent-500 px-1.5 text-[10px] font-bold text-primary-900">VIGENTE</span>}</td>
              <td className="td text-slate-600">{fmtFecha(p.inicio)} al {fmtFecha(p.fin)}</td>
              <td className="td text-center">{p.dias}</td><td className="td text-center">{p.tomados}</td><td className="td text-center text-amber-600">{p.porAprobar || '—'}</td>
              <td className={`td text-center font-bold ${p.saldo < 0 ? 'text-rose-600' : 'text-accent-700'}`}>{p.saldo}{p.saldo < 0 && <span className="text-xs font-normal"> (anticipados)</span>}</td>
            </tr>
          ))}
        </Table>
        <p className="border-t border-slate-200 px-5 py-3 text-xs text-slate-500">Saldo = días que corresponden − días tomados (aprobados) en ese periodo. Las vacaciones se ubican en el periodo según su fecha de inicio.</p>
      </Seccion>
    </div>
  )
}
