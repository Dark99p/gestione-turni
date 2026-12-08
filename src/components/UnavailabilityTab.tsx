import { useState } from 'react';
import { motion } from 'motion/react';
import { Trash2, AlertCircle, X, CalendarMinus } from 'lucide-react';
import { useTurni } from '../TurniContext';
import type { TipoIndisponibilita } from '../types';
import { useToast } from '../hooks/useToast';
import { useDialog } from '../hooks/useDialog';
import { Dialog } from './ui/Dialog';

const TIPI: TipoIndisponibilita[] = ['Ferie', 'Permesso', 'Malattia', 'Legge 104', 'Altro'];

const TIPO_COLORS: Record<TipoIndisponibilita, string> = {
  'Ferie':     'bg-blue-100 text-blue-700',
  'Permesso':  'bg-purple-100 text-purple-700',
  'Malattia':  'bg-red-100 text-red-700',
  'Legge 104': 'bg-amber-100 text-amber-700',
  'Altro':     'bg-gray-100 text-gray-600',
};

export default function UnavailabilityTab() {
  const { dipendenti, indisponibilita, turni, selectedYear, selectedMonth,
          addIndisponibilitaRange, deleteIndisponibilita } = useTurni();
  const toast = useToast();
  const dialog = useDialog();

  const [dipId, setDipId] = useState('');
  const [tipo, setTipo] = useState<TipoIndisponibilita>('Ferie');
  const [dataInizio, setDataInizio] = useState('');
  const [dataFine, setDataFine] = useState('');
  const [note, setNote] = useState('');
  const [filtroDip, setFiltroDip] = useState('');
  const [viewYear, setViewYear] = useState(selectedYear);
  const [viewMonth, setViewMonth] = useState(selectedMonth);
  const [gestOpen, setGestOpen] = useState(false);
  const [gestDipId, setGestDipId] = useState('');
  const [toRemove, setToRemove] = useState(new Set<string>());

  function prevMonth() {
    if (viewMonth === 1) { setViewYear(y => y - 1); setViewMonth(12); }
    else setViewMonth(m => m - 1);
  }
  function nextMonth() {
    if (viewMonth === 12) { setViewYear(y => y + 1); setViewMonth(1); }
    else setViewMonth(m => m + 1);
  }

  const attivi = dipendenti.filter(d => d.attivo);
  const dipMap = new Map(dipendenti.map(d => [d.id, d]));

  const mesePad = String(viewMonth).padStart(2, '0');
  const numGiorni = new Date(viewYear, viewMonth, 0).getDate();
  const giorni = Array.from({ length: numGiorni }, (_, i) =>
    `${viewYear}-${mesePad}-${String(i + 1).padStart(2, '0')}`,
  );

  const indMese = indisponibilita.filter(i => i.data.startsWith(`${viewYear}-${mesePad}`));

  const listaSorted = indMese
    .filter(i => !filtroDip || i.dipendenteId === filtroDip)
    .sort((a, b) => a.data.localeCompare(b.data));

  const grigliaMap = new Map<string, Map<string, TipoIndisponibilita>>();
  for (const ind of indMese) {
    if (!grigliaMap.has(ind.dipendenteId)) grigliaMap.set(ind.dipendenteId, new Map());
    grigliaMap.get(ind.dipendenteId)!.set(ind.data, ind.tipo);
  }

  const ha104 = attivi.some(d => indisponibilita.some(i => i.dipendenteId === d.id && i.tipo === 'Legge 104'));

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!dipId || !dataInizio || !dataFine) return;
    if (dataFine < dataInizio) { toast.warning('Data fine prima di data inizio'); return; }

    const eseguiAggiunta = () => {
      const turniLiberati = addIndisponibilitaRange(dipId, dataInizio, dataFine, tipo, note || undefined);
      setDataInizio(''); setDataFine(''); setNote('');
      if (turniLiberati > 0) {
        const nomeDip = dipMap.get(dipId);
        toast.warning(
          `${turniLiberati} turno/i di ${nomeDip ? `${nomeDip.nome} ${nomeDip.cognome}` : ''} diventati critici.`,
          'Turni liberati',
        );
      }
    };

    const giorniConTurni = new Set(
      turni.filter(t => t.dipendenteId === dipId && t.data >= dataInizio && t.data <= dataFine).map(t => t.data),
    ).size;

    if (giorniConTurni > 0) {
      const nomeDip = dipMap.get(dipId);
      dialog.conferma(
        'Turni da liberare',
        `${nomeDip ? `${nomeDip.nome} ${nomeDip.cognome}` : 'Il dipendente'} ha turni assegnati in ${giorniConTurni} giorno/i del periodo selezionato. Diventeranno critici e andranno coperti da un'altra persona. Continuare?`,
        eseguiAggiunta,
        { tipo: 'warning', labelConferma: 'Aggiungi e libera turni' },
      );
    } else {
      eseguiAggiunta();
    }
  }

  return (
    <div className="p-6 space-y-6">
      <h2 className="text-lg font-semibold text-gray-900 dark:text-[#E8EAF0]">Indisponibilità</h2>

      {ha104 && (
        <div className="flex items-start gap-2 p-3 bg-amber-50 border border-amber-200 rounded-lg text-sm text-amber-800">
          <AlertCircle size={16} className="shrink-0 mt-0.5" />
          <span>Alcuni dipendenti hanno giorni Legge 104 nel sistema. Verifica che siano inseriti correttamente.</span>
        </div>
      )}

      {/* Form */}
      <form onSubmit={handleSubmit} className="bg-gray-50 dark:bg-[#0F1117] rounded-xl p-4 space-y-3">
        <h3 className="text-sm font-semibold text-gray-700 dark:text-[#E8EAF0]">Aggiungi Indisponibilità</h3>
        <div className="grid grid-cols-2 gap-3">
          <div className="col-span-2">
            <label className="text-xs text-gray-500 dark:text-[#8B8FA8] mb-1 block">Dipendente</label>
            <select value={dipId} onChange={e => setDipId(e.target.value)} required
              className="w-full text-sm border border-gray-200 dark:border-[#2A2D3E] dark:bg-[#1E2130] dark:text-[#E8EAF0] rounded-lg px-3 py-2 focus:outline-none focus:ring-1 focus:ring-indigo-300">
              <option value="">Seleziona dipendente...</option>
              {attivi.map(d => <option key={d.id} value={d.id}>{d.cognome} {d.nome}</option>)}
            </select>
          </div>
          <div>
            <label className="text-xs text-gray-500 dark:text-[#8B8FA8] mb-1 block">Tipo</label>
            <select value={tipo} onChange={e => setTipo(e.target.value as TipoIndisponibilita)}
              className="w-full text-sm border border-gray-200 dark:border-[#2A2D3E] dark:bg-[#1E2130] dark:text-[#E8EAF0] rounded-lg px-3 py-2 focus:outline-none focus:ring-1 focus:ring-indigo-300">
              {TIPI.map(t => <option key={t} value={t}>{t}</option>)}
            </select>
          </div>
          <div>
            <label className="text-xs text-gray-500 dark:text-[#8B8FA8] mb-1 block">Note (opzionale)</label>
            <input value={note} onChange={e => setNote(e.target.value)} placeholder="Note..."
              className="w-full text-sm border border-gray-200 dark:border-[#2A2D3E] dark:bg-[#1E2130] dark:text-[#E8EAF0] dark:placeholder-[#8B8FA8] rounded-lg px-3 py-2 focus:outline-none focus:ring-1 focus:ring-indigo-300" />
          </div>
          <div>
            <label className="text-xs text-gray-500 dark:text-[#8B8FA8] mb-1 block">Data inizio</label>
            <input type="date" value={dataInizio} onChange={e => setDataInizio(e.target.value)} required
              className="w-full text-sm border border-gray-200 dark:border-[#2A2D3E] dark:bg-[#1E2130] dark:text-[#E8EAF0] rounded-lg px-3 py-2 focus:outline-none focus:ring-1 focus:ring-indigo-300" />
          </div>
          <div>
            <label className="text-xs text-gray-500 dark:text-[#8B8FA8] mb-1 block">Data fine</label>
            <input type="date" value={dataFine} onChange={e => setDataFine(e.target.value)} required
              className="w-full text-sm border border-gray-200 dark:border-[#2A2D3E] dark:bg-[#1E2130] dark:text-[#E8EAF0] rounded-lg px-3 py-2 focus:outline-none focus:ring-1 focus:ring-indigo-300" />
          </div>
        </div>
        <motion.button type="submit" whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.97 }} transition={{ type: 'spring', stiffness: 400, damping: 25 }}
          className="px-4 py-2 bg-indigo-600 text-white text-sm font-medium rounded-lg hover:bg-indigo-700">
          Aggiungi
        </motion.button>
      </form>

      {/* Griglia mensile */}
      <div>
        <div className="flex items-center gap-2 mb-3">
          <h3 className="text-sm font-semibold text-gray-700 dark:text-[#E8EAF0]">Griglia Mese</h3>
          <div className="ml-auto flex items-center gap-1">
            <motion.button onClick={prevMonth} whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.97 }} transition={{ type: 'spring', stiffness: 400, damping: 25 }}
              className="px-2 py-1 text-sm border border-gray-200 dark:border-[#2A2D3E] dark:text-[#E8EAF0] dark:hover:bg-[#2A2D3E] rounded hover:bg-gray-50">←</motion.button>
            <input
              type="month"
              value={`${viewYear}-${mesePad}`}
              onChange={e => { const [y, m] = e.target.value.split('-'); setViewYear(+y); setViewMonth(+m); }}
              className="text-xs border border-gray-200 dark:border-[#2A2D3E] dark:bg-[#1E2130] dark:text-[#E8EAF0] rounded px-2 py-1 focus:outline-none focus:ring-1 focus:ring-indigo-300"
            />
            <motion.button onClick={nextMonth} whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.97 }} transition={{ type: 'spring', stiffness: 400, damping: 25 }}
              className="px-2 py-1 text-sm border border-gray-200 dark:border-[#2A2D3E] dark:text-[#E8EAF0] dark:hover:bg-[#2A2D3E] rounded hover:bg-gray-50">→</motion.button>
          </div>
        </div>
        <div className="overflow-auto">
          <table className="text-xs border-collapse">
            <thead>
              <tr>
                <th className="sticky left-0 bg-white dark:bg-[#1E2130] px-3 py-2 text-left text-gray-500 dark:text-[#8B8FA8] border-b border-r border-gray-100 dark:border-[#2A2D3E] min-w-[120px]">
                  Dipendente
                </th>
                {giorni.map(d => (
                  <th key={d} className="px-1 py-2 text-center text-gray-400 dark:text-[#8B8FA8] border-b border-gray-100 dark:border-[#2A2D3E] min-w-[24px]">
                    {parseInt(d.slice(8))}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {attivi.map(dip => (
                <tr key={dip.id} className="hover:bg-gray-50 dark:hover:bg-[#1A1D27]">
                  <td className="sticky left-0 bg-white dark:bg-[#1E2130] px-3 py-1 font-medium text-gray-800 dark:text-[#E8EAF0] border-b border-r border-gray-100 dark:border-[#2A2D3E] whitespace-nowrap">
                    {dip.cognome} {dip.nome[0]}.
                  </td>
                  {giorni.map(data => {
                    const tipoInd = grigliaMap.get(dip.id)?.get(data);
                    return (
                      <td key={data} className="border-b border-gray-50 dark:border-[#2A2D3E] text-center px-0.5">
                        {tipoInd && (
                          <span className={`inline-block w-4 h-4 rounded text-[8px] font-bold leading-4 ${TIPO_COLORS[tipoInd]}`}>
                            {tipoInd[0]}
                          </span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Lista */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-semibold text-gray-700 dark:text-[#E8EAF0]">Lista Indisponibilità</h3>
          <div className="flex items-center gap-2">
            <motion.button
              onClick={() => { setGestDipId(filtroDip); setToRemove(new Set()); setGestOpen(true); }}
              whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.97 }} transition={{ type: 'spring', stiffness: 400, damping: 25 }}
              className="flex items-center gap-1.5 px-3 py-1 text-xs border border-gray-200 dark:border-[#2A2D3E] rounded-lg text-gray-600 dark:text-[#E8EAF0] hover:bg-gray-50 dark:bg-[#1E2130] dark:hover:bg-[#2A2D3E] transition-colors"
            >
              <CalendarMinus size={12} className="dark:text-[#8B8FA8]" /> Gestisci giorni
            </motion.button>
            <select value={filtroDip} onChange={e => setFiltroDip(e.target.value)}
              className="text-xs border border-gray-200 dark:border-[#6366F1] dark:bg-[#1E2130] dark:text-[#E8EAF0] rounded px-2 py-1 focus:outline-none dark:focus:border-[#6366F1]">
              <option value="">Tutti i dipendenti</option>
              {attivi.map(d => <option key={d.id} value={d.id}>{d.cognome} {d.nome}</option>)}
            </select>
          </div>
        </div>
        {listaSorted.length === 0
          ? <p className="text-sm text-gray-400 dark:text-[#8B8FA8]">Nessuna indisponibilità nel mese selezionato.</p>
          : (
            <div className="space-y-1 dark:bg-[#0F1117]">
              {listaSorted.map((ind, i) => {
                const dip = dipMap.get(ind.dipendenteId);
                return (
                  <motion.div key={ind.id}
                    initial={{ opacity: 0, x: -10 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: i * 0.05 }}
                    className="flex items-center gap-3 py-2 border-b border-gray-50 dark:border-[#2A2D3E] dark:hover:bg-[#1A1D27]">
                    <span className="text-xs text-gray-500 dark:text-[#8B8FA8] w-24 shrink-0">
                      {new Date(ind.data + 'T12:00:00').toLocaleDateString('it-IT', { weekday: 'short', day: 'numeric', month: 'short' })}
                    </span>
                    <span className="text-sm font-medium text-gray-800 dark:text-[#E8EAF0] flex-1">
                      {dip ? `${dip.cognome} ${dip.nome}` : ind.dipendenteId}
                    </span>
                    <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${TIPO_COLORS[ind.tipo]}`}>
                      {ind.tipo}
                    </span>
                    {ind.note && <span className="text-xs text-gray-400 dark:text-[#8B8FA8]">{ind.note}</span>}
                    <motion.button onClick={() => deleteIndisponibilita(ind.id)} whileHover={{ scale: 1.1 }} whileTap={{ scale: 0.9 }}
                      className="text-gray-300 dark:text-[#8B8FA8] hover:text-red-500 dark:hover:text-red-400 transition-colors">
                      <Trash2 size={14} />
                    </motion.button>
                  </motion.div>
                );
              })}
            </div>
          )
        }
      </div>

      {/* Modal gestisci giorni per dipendente */}
      {gestOpen && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center" onClick={() => setGestOpen(false)}>
          <div className="bg-white dark:bg-[#1E2130] dark:border dark:border-[#2A2D3E] rounded-xl w-80 max-h-[70vh] flex flex-col shadow-xl" onClick={e => e.stopPropagation()}>
            <div className="px-4 py-3 border-b border-gray-100 dark:border-[#2A2D3E] flex items-center justify-between">
              <h3 className="font-semibold text-sm text-gray-900 dark:text-[#E8EAF0]">Gestisci Indisponibilità</h3>
              <button onClick={() => setGestOpen(false)} className="text-gray-400 dark:text-[#8B8FA8] hover:text-gray-600 dark:hover:text-[#E8EAF0]"><X size={16} /></button>
            </div>
            <div className="p-4 space-y-3 overflow-y-auto flex-1">
              <select
                value={gestDipId}
                onChange={e => { setGestDipId(e.target.value); setToRemove(new Set()); }}
                className="w-full text-sm border border-gray-200 dark:border-[#2A2D3E] dark:bg-[#0F1117] dark:text-[#E8EAF0] rounded-lg px-3 py-2 focus:outline-none focus:ring-1 focus:ring-indigo-300"
              >
                <option value="">Seleziona dipendente...</option>
                {attivi.map(d => <option key={d.id} value={d.id}>{d.cognome} {d.nome}</option>)}
              </select>
              {gestDipId && (() => {
                const dipInd = [...indisponibilita]
                  .filter(i => i.dipendenteId === gestDipId)
                  .sort((a, b) => a.data.localeCompare(b.data));
                return dipInd.length === 0
                  ? <p className="text-sm text-gray-400 dark:text-[#8B8FA8] text-center py-2">Nessuna indisponibilità.</p>
                  : (
                    <div className="space-y-1">
                      <p className="text-xs text-gray-500 dark:text-[#8B8FA8] mb-2">Deseleziona i giorni da rimuovere, poi salva.</p>
                      {dipInd.map(ind => (
                        <label key={ind.id} className="flex items-center gap-2 px-2 py-1.5 bg-white dark:bg-[#0F1117] border-b border-transparent dark:border-[#2A2D3E] hover:bg-gray-50 dark:hover:bg-[#1A1D27] rounded cursor-pointer">
                          <input
                            type="checkbox"
                            checked={!toRemove.has(ind.id)}
                            onChange={e => setToRemove(prev => {
                              const next = new Set(prev);
                              if (!e.target.checked) next.add(ind.id); else next.delete(ind.id);
                              return next;
                            })}
                            className="accent-indigo-600 dark:accent-[#6366F1] dark:border-[#6366F1]"
                          />
                          <span className="text-xs text-gray-700 dark:text-[#E8EAF0] flex-1">
                            {new Date(ind.data + 'T12:00:00').toLocaleDateString('it-IT', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}
                          </span>
                          <span className={`text-xs px-1.5 py-0.5 rounded-full font-medium ${TIPO_COLORS[ind.tipo]}`}>{ind.tipo}</span>
                        </label>
                      ))}
                    </div>
                  );
              })()}
            </div>
            <div className="px-4 py-3 border-t border-gray-100 dark:border-[#2A2D3E] flex gap-2">
              <motion.button onClick={() => setGestOpen(false)} whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.97 }} transition={{ type: 'spring', stiffness: 400, damping: 25 }}
                className="flex-1 py-1.5 text-xs border border-gray-200 dark:border-[#2A2D3E] dark:text-[#8B8FA8] dark:hover:bg-[#2A2D3E] dark:hover:text-[#E8EAF0] rounded-lg hover:bg-gray-50 text-gray-600">
                Annulla
              </motion.button>
              <motion.button
                disabled={toRemove.size === 0}
                onClick={() => {
                  toRemove.forEach(id => deleteIndisponibilita(id));
                  setGestOpen(false);
                  setToRemove(new Set());
                }}
                whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.97 }} transition={{ type: 'spring', stiffness: 400, damping: 25 }}
                className="flex-1 py-1.5 text-xs bg-red-600 text-white rounded-lg hover:bg-red-700 disabled:opacity-40 transition-colors"
              >
                Rimuovi{toRemove.size > 0 ? ` (${toRemove.size})` : ''}
              </motion.button>
            </div>
          </div>
        </div>
      )}

      <Dialog isOpen={dialog.isOpen} config={dialog.config} onClose={dialog.chiudiDialog} />
    </div>
  );
}
