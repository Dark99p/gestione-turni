import { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Plus, Pencil, Trash2, X, User } from 'lucide-react';
import { useTurni } from '../TurniContext';
import type { Dipendente, RuoloDipendente, UdsType } from '../types';
import { Dialog } from './ui/Dialog';
import { useDialog } from '../hooks/useDialog';
import { useToast } from '../hooks/useToast';

const RUOLI: RuoloDipendente[] = ['Coordinatore','Assistente Sociale','Educatore','Operatore','Sostituto'];
const UDS_OPTIONS: UdsType[] = ['1', '2', 'Entrambe'];

const RUOLO_COLORS: Record<RuoloDipendente, string> = {
  'Coordinatore':       'bg-indigo-100 text-indigo-700',
  'Assistente Sociale': 'bg-purple-100 text-purple-700',
  'Educatore':          'bg-emerald-100 text-emerald-700',
  'Operatore':          'bg-blue-100 text-blue-700',
  'Sostituto':          'bg-amber-100 text-amber-700',
};

const DEFAULT_FORM: Omit<Dipendente, 'id'> = {
  nome: '', cognome: '', ruolo: 'Educatore', genere: 'F',
  uds: '1', oreContratto: 30, faMattine: true, faPomeriggi: true,
  puoFareLunga: false, eSostituto: false, domenicaFissa: null,
  bancaOre: 0, tettoBancaOre: 100, attivo: true,
};

const INPUT = 'w-full text-sm border border-gray-200 dark:border-[#2A2D3E] dark:bg-[#0F1117] dark:text-[#E8EAF0] dark:placeholder-[#8B8FA8] rounded-lg px-3 py-2 focus:outline-none focus:ring-1 focus:ring-indigo-300';

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="text-xs text-gray-500 dark:text-[#E8EAF0] mb-1 block">{label}</label>
      {children}
    </div>
  );
}

export default function EmployeesTab() {
  const { dipendenti, addDipendente, updateDipendente, deleteDipendente } = useTurni();
  const dialog = useDialog();
  const toast = useToast();
  const [ricerca, setRicerca] = useState('');
  const [filtroUds, setFiltroUds] = useState<'Tutti' | '1' | '2'>('Tutti');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editing, setEditing] = useState<Dipendente | null>(null);
  const [form, setForm] = useState<Omit<Dipendente, 'id'>>(DEFAULT_FORM);

  const filtered = dipendenti.filter(d => {
    const matchNome = `${d.nome} ${d.cognome}`.toLowerCase().includes(ricerca.toLowerCase());
    const matchUds = filtroUds === 'Tutti' || d.uds === filtroUds || d.uds === 'Entrambe';
    return matchNome && matchUds;
  });

  function openNew() {
    setEditing(null);
    setForm(DEFAULT_FORM);
    setDrawerOpen(true);
  }

  function openEdit(d: Dipendente) {
    const { id: _, ...rest } = d;
    setEditing(d);
    setForm(rest);
    setDrawerOpen(true);
  }

  function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!form.nome.trim() || !form.cognome.trim()) { toast.warning('Nome e cognome obbligatori'); return; }
    if (editing) {
      updateDipendente({ ...form, id: editing.id });
    } else {
      addDipendente(form);
    }
    setDrawerOpen(false);
  }

  function handleDelete(d: Dipendente) {
    dialog.conferma(
      'Elimina dipendente',
      `Stai per eliminare ${d.nome} ${d.cognome}.\nI turni storici rimarranno ma il dipendente non sarà più assegnabile.`,
      () => deleteDipendente(d.id),
      { tipo: 'danger', varianteConferma: 'danger', labelConferma: 'Elimina' },
    );
  }

  function setField<K extends keyof typeof form>(k: K, v: typeof form[K]) {
    setForm(f => ({ ...f, [k]: v }));
  }

  return (
    <div className="p-6 space-y-4 relative">
      <Dialog isOpen={dialog.isOpen} config={dialog.config} onClose={dialog.chiudiDialog} />
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold text-gray-900 dark:text-[#E8EAF0]">Personale</h2>
        <div className="flex items-center gap-3">
          <div className="flex rounded-lg border border-gray-200 dark:border-[#2A2D3E] overflow-hidden">
            {(['Tutti', '1', '2'] as const).map(u => (
              <button key={u} onClick={() => setFiltroUds(u)}
                className={`px-3 py-1 text-xs font-medium ${
                  filtroUds === u
                    ? 'bg-indigo-100 text-indigo-700'
                    : 'text-gray-500 dark:text-[#8B8FA8] hover:bg-gray-50 dark:hover:bg-[#2A2D3E]'
                }`}>
                {u === 'Tutti' ? 'Tutti' : `UDS ${u}`}
              </button>
            ))}
          </div>
          <input value={ricerca} onChange={e => setRicerca(e.target.value)}
            placeholder="Cerca nome..."
            className="text-sm border border-gray-200 dark:border-[#2A2D3E] dark:bg-[#0F1117] dark:text-[#E8EAF0] dark:placeholder-[#8B8FA8] rounded-lg px-3 py-1.5 w-48 focus:outline-none focus:ring-1 focus:ring-indigo-300" />
          <motion.button onClick={openNew} whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.97 }} transition={{ type: 'spring', stiffness: 400, damping: 25 }}
            className="flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white text-sm font-medium rounded-lg hover:bg-indigo-700">
            <Plus size={16} /> Aggiungi
          </motion.button>
        </div>
      </div>

      <div className="space-y-2">
        {filtered.length === 0 && <p className="text-sm text-gray-400 dark:text-[#8B8FA8]">Nessun dipendente trovato.</p>}
        {filtered.map((d, i) => (
          <motion.div key={d.id}
            initial={{ opacity: 0, x: -10 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: i * 0.05 }}
            className={`flex items-center gap-4 p-3 rounded-xl border transition-colors ${
            d.attivo
              ? 'bg-white dark:bg-[#1E2130] border-gray-100 dark:border-[#2A2D3E]'
              : 'bg-gray-50 dark:bg-[#0F1117] border-gray-100 dark:border-[#2A2D3E] opacity-60'
          }`}>
            <div className="w-9 h-9 rounded-full bg-gray-100 dark:bg-[#1A1D27] flex items-center justify-center shrink-0">
              <User size={16} className={d.genere === 'M' ? 'text-blue-500' : 'text-pink-500'} />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-semibold text-sm text-gray-900 dark:text-[#E8EAF0]">{d.cognome} {d.nome}</span>
                {!d.attivo && <span className="text-xs text-gray-400 dark:text-[#8B8FA8]">(inattivo)</span>}
              </div>
              <div className="flex items-center gap-2 mt-0.5">
                <span className={`text-xs px-1.5 py-0.5 rounded-full font-medium ${RUOLO_COLORS[d.ruolo]}`}>{d.ruolo}</span>
                <span className="text-xs text-gray-400 dark:text-[#8B8FA8]">UDS {d.uds}</span>
                <span className="text-xs text-gray-400 dark:text-[#8B8FA8]">{d.oreContratto}h/sett</span>
                {d.eSostituto && <span className="text-xs bg-amber-50 text-amber-700 px-1.5 rounded-full">Sostituto</span>}
                <span className="text-xs font-semibold bg-gray-100 dark:bg-[#1A1D27] text-gray-700 dark:text-[#E8EAF0] px-1.5 py-0.5 rounded-full">
                  {[d.faMattine && 'M', d.faPomeriggi && 'P', d.puoFareLunga && 'L'].filter(Boolean).join('+')}
                </span>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <motion.button onClick={() => openEdit(d)} whileHover={{ scale: 1.1 }} whileTap={{ scale: 0.9 }} className="p-1.5 text-gray-400 dark:text-[#8B8FA8] hover:text-indigo-600 hover:bg-indigo-50 dark:hover:bg-indigo-900/20 rounded-lg transition-colors">
                <Pencil size={14} />
              </motion.button>
              <motion.button onClick={() => handleDelete(d)} whileHover={{ scale: 1.1 }} whileTap={{ scale: 0.9 }} className="p-1.5 text-gray-400 dark:text-[#8B8FA8] hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-lg transition-colors">
                <Trash2 size={14} />
              </motion.button>
            </div>
          </motion.div>
        ))}
      </div>

      {/* Drawer laterale */}
      <AnimatePresence>
        {drawerOpen && (
          <motion.div
            key="drawer-overlay"
            className="fixed inset-0 z-40 flex"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
          >
          <div className="flex-1 bg-black/30" onClick={() => setDrawerOpen(false)} />
          <motion.div
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', stiffness: 400, damping: 35 }}
            className="w-96 bg-white dark:bg-[#1E2130] dark:border-l dark:border-[#2A2D3E] shadow-2xl flex flex-col overflow-y-auto">
            <div className="px-5 py-4 border-b border-gray-100 dark:border-[#2A2D3E] flex items-center justify-between shrink-0">
              <h3 className="font-semibold text-gray-900 dark:text-[#E8EAF0]">{editing ? 'Modifica Dipendente' : 'Nuovo Dipendente'}</h3>
              <button onClick={() => setDrawerOpen(false)} className="text-gray-400 dark:text-[#8B8FA8] hover:text-gray-600 dark:hover:text-[#E8EAF0]"><X size={18} /></button>
            </div>
            <form onSubmit={handleSave} className="p-5 space-y-4 flex-1">
              <div className="grid grid-cols-2 gap-3">
                <Field label="Nome">
                  <input value={form.nome} onChange={e => setField('nome', e.target.value)} required className={INPUT} />
                </Field>
                <Field label="Cognome">
                  <input value={form.cognome} onChange={e => setField('cognome', e.target.value)} required className={INPUT} />
                </Field>
              </div>

              <Field label="Ruolo">
                <select value={form.ruolo} onChange={e => setField('ruolo', e.target.value as RuoloDipendente)} className={INPUT}>
                  {RUOLI.map(r => <option key={r} value={r}>{r}</option>)}
                </select>
              </Field>

              <div className="grid grid-cols-2 gap-3">
                <Field label="Genere">
                  <div className="flex gap-3 pt-1">
                    {(['M','F'] as const).map(g => (
                      <label key={g} className="flex items-center gap-1.5 text-sm cursor-pointer text-gray-900 dark:text-[#E8EAF0]">
                        <input type="radio" name="genere" value={g} checked={form.genere === g}
                          onChange={() => setField('genere', g)} className="accent-indigo-600" />
                        {g === 'M' ? 'Uomo' : 'Donna'}
                      </label>
                    ))}
                  </div>
                </Field>
                <Field label="UDS">
                  <select value={form.uds} onChange={e => setField('uds', e.target.value as UdsType)} className={INPUT}>
                    {UDS_OPTIONS.map(u => <option key={u} value={u}>{u}</option>)}
                  </select>
                </Field>
              </div>

              <Field label="Ore contratto settimanali">
                <input type="number" min={0} max={40} value={form.oreContratto}
                  onChange={e => setField('oreContratto', Number(e.target.value))} className={INPUT} />
              </Field>

              <div>
                <label className="text-xs text-gray-500 dark:text-[#E8EAF0] mb-2 block">Fasce abilitate</label>
                <div className="flex gap-4">
                  {([
                    { label: 'Mattine',    key: 'faMattine' as const },
                    { label: 'Pomeriggi',  key: 'faPomeriggi' as const },
                    { label: 'Lunga (13h)', key: 'puoFareLunga' as const },
                  ]).map(({ label, key }) => (
                    <label key={key} className="flex items-center gap-1.5 text-sm cursor-pointer text-gray-900 dark:text-[#E8EAF0]">
                      <input type="checkbox" checked={form[key]} onChange={e => setField(key, e.target.checked)}
                        className="accent-indigo-600" />
                      {label}
                    </label>
                  ))}
                </div>
              </div>

              <label className="flex items-center gap-2 text-sm cursor-pointer text-gray-900 dark:text-[#E8EAF0]">
                <input type="checkbox" checked={form.eSostituto}
                  onChange={e => setField('eSostituto', e.target.checked)} className="accent-indigo-600" />
                È Sostituto cooperativa
              </label>

              {form.eSostituto && (
                <Field label="Domenica fissa (1-5, ordine nel mese)">
                  <select value={form.domenicaFissa ?? ''}
                    onChange={e => setField('domenicaFissa', e.target.value ? Number(e.target.value) : null)}
                    className={INPUT}>
                    <option value="">Nessuna</option>
                    {[1,2,3,4,5].map(n => <option key={n} value={n}>{n}ª domenica</option>)}
                  </select>
                </Field>
              )}

              <div className="grid grid-cols-2 gap-3">
                <Field label="Banca ore iniziale">
                  <input type="number" value={form.bancaOre}
                    onChange={e => setField('bancaOre', Number(e.target.value))} className={INPUT} />
                </Field>
                <Field label="Tetto banca ore">
                  <input type="number" min={0} value={form.tettoBancaOre}
                    onChange={e => setField('tettoBancaOre', Number(e.target.value))} className={INPUT} />
                </Field>
              </div>

              <label className="flex items-center gap-2 text-sm cursor-pointer text-gray-900 dark:text-[#E8EAF0]">
                <input type="checkbox" checked={form.attivo}
                  onChange={e => setField('attivo', e.target.checked)} className="accent-indigo-600" />
                Dipendente attivo
              </label>

              <div className="flex gap-3 pt-2">
                <motion.button type="button" onClick={() => setDrawerOpen(false)} whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.97 }} transition={{ type: 'spring', stiffness: 400, damping: 25 }}
                  className="flex-1 py-2 border border-gray-200 dark:border-[#2A2D3E] dark:text-[#8B8FA8] dark:hover:bg-[#2A2D3E] dark:hover:text-[#E8EAF0] text-sm text-gray-600 rounded-lg hover:bg-gray-50">
                  Annulla
                </motion.button>
                <motion.button type="submit" whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.97 }} transition={{ type: 'spring', stiffness: 400, damping: 25 }}
                  className="flex-1 py-2 bg-indigo-600 text-white text-sm font-medium rounded-lg hover:bg-indigo-700">
                  {editing ? 'Salva' : 'Aggiungi'}
                </motion.button>
              </div>
            </form>
          </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
