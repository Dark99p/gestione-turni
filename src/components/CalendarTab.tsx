import { useState, useMemo, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ChevronLeft, ChevronRight, RotateCcw, RotateCw, Save, Trash2, X, Play, Loader2, FileText } from 'lucide-react';
import { useTurni } from '../TurniContext';
import { getFestiviNomi, getFestiviPerAnno, getGiorniRiunione } from '../initialData';
import { exportCalendarioPDF } from '../utils/exportCalendarioPDF';
import type { TurnoCalendario, Dipendente, FasciaTurno } from '../types';
import { Dialog } from './ui/Dialog';
import { useDialog } from '../hooks/useDialog';
import { useToast } from '../hooks/useToast';

const MESI = ['Gennaio','Febbraio','Marzo','Aprile','Maggio','Giugno',
               'Luglio','Agosto','Settembre','Ottobre','Novembre','Dicembre'];

type ViewType = 'calendar' | 'matrix';
type FiltroFascia = 'M' | 'P' | 'L' | 'Tutti';
type FiltroUds = '1' | '2' | 'Entrambe';

export default function CalendarTab() {
  const {
    turni, dipendenti,
    selectedYear, selectedMonth, setSelectedYear, setSelectedMonth,
    updateTurnoAssegnamento, swapTurni, undo, redo, saveRevision,
    undoStack, redoStack, generateSchedule, isGenerating, revision,
    isCalendarioSalvato, haModifichePostSalvataggio, isMeseBloccato,
  } = useTurni();
  const dialog = useDialog();
  const toast = useToast();

  function handleSalvaRevisione() {
    const primoSalvataggio = saveRevision();
    const ts = new Date().toLocaleString('it-IT');
    if (primoSalvataggio) {
      dialog.successo(
        '✓ Calendario Salvato',
        `Il calendario di ${MESI[selectedMonth - 1]} ${selectedYear} è stato salvato ufficialmente.\nRevisione ${revision + 1} — ${ts}\n\nDa questo momento tutte le modifiche apportate saranno tracciate come sostituzioni nel report.`,
      );
    } else {
      toast.success(`Revisione ${revision + 1} salvata — ${ts}`);
    }
  }

  const [viewType, setViewType] = useState<ViewType>('calendar');
  const [filtroFascia, setFiltroFascia] = useState<FiltroFascia>('Tutti');
  const [filtroUds, setFiltroUds] = useState<FiltroUds>('Entrambe');
  const [soloCritici, setSoloCritici] = useState(false);
  const [ricerca, setRicerca] = useState('');
  const [selectedTurno, setSelectedTurno] = useState<TurnoCalendario | null>(null);
  const [swapSlotA, setSwapSlotA] = useState<TurnoCalendario | null>(null);
  const [pdfGenerating, setPdfGenerating] = useState(false);

  const dipMap = new Map(dipendenti.map(d => [d.id, d]));

  const _oggi = new Date();
  const oggiStr = `${_oggi.getFullYear()}-${String(_oggi.getMonth()+1).padStart(2,'0')}-${String(_oggi.getDate()).padStart(2,'0')}`;
  const festNomi = getFestiviNomi(selectedYear);
  const giorniRiunione = getGiorniRiunione(selectedMonth, selectedYear, getFestiviPerAnno(selectedYear));

  const mesePad = String(selectedMonth).padStart(2, '0');
  const prefisso = `${selectedYear}-${mesePad}`;
  const turniMeseAll = turni.filter(t => t.data.startsWith(prefisso));
  const q = ricerca.toLowerCase();
  const meseBloccato = isMeseBloccato(selectedYear, selectedMonth);
  const meseGenerato = turniMeseAll.length > 0;

  function handleGeneraTurni() {
    if (meseBloccato) {
      dialog.avviso(
        'Mese bloccato',
        `Non è possibile rigenerare ${MESI[selectedMonth - 1]} ${selectedYear}. Questo mese è bloccato perché è già iniziato il mese successivo.`,
      );
      return;
    }
    const esegui = () => {
      toast.info(`Elaborazione turni ${MESI[selectedMonth - 1]} ${selectedYear}`, 'Generazione in corso...');
      generateSchedule();
    };
    if (meseGenerato) {
      dialog.conferma(
        'Rigenera calendario',
        `Il mese di ${MESI[selectedMonth - 1]} ${selectedYear} ha già turni generati. Rigenerando verranno sostituiti solo i turni di questo mese.\nI mesi precedenti non saranno modificati.`,
        esegui,
        { tipo: 'warning', labelConferma: 'Rigenera' },
      );
      return;
    }
    esegui();
  }

  // Toast di completamento generazione (isGenerating true->false), senza richiedere
  // che generateSchedule esponga una promise/callback.
  const eraGenerando = useRef(isGenerating);
  useEffect(() => {
    if (eraGenerando.current && !isGenerating) {
      const critici = turniMeseAll.filter(t => t.stato === 'critico').length;
      toast.success(`${MESI[selectedMonth - 1]} ${selectedYear} — ${turniMeseAll.length} slot, ${critici} critici`, 'Turni generati');
    }
    eraGenerando.current = isGenerating;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isGenerating]);

  // ponytail: useMemo per evitare ricalcolo ad ogni render del parent
  const turniMese = useMemo(() =>
    turniMeseAll
      .filter(t => filtroFascia === 'Tutti' || t.fascia === filtroFascia)
      .filter(t => filtroUds === 'Entrambe' || t.uds === filtroUds)
      .filter(t => !soloCritici || t.stato === 'critico')
      .filter(t => {
        if (!q) return true;
        const d = dipMap.get(t.dipendenteId ?? '');
        return !!d && `${d.nome} ${d.cognome}`.toLowerCase().includes(q);
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [turniMeseAll, filtroFascia, filtroUds, soloCritici, q],
  );

  function prevMese() {
    if (selectedMonth === 1) { setSelectedYear(selectedYear - 1); setSelectedMonth(12); }
    else setSelectedMonth(selectedMonth - 1);
  }
  function nextMese() {
    if (selectedMonth === 12) { setSelectedYear(selectedYear + 1); setSelectedMonth(1); }
    else setSelectedMonth(selectedMonth + 1);
  }

  const numGiorni = new Date(selectedYear, selectedMonth, 0).getDate();
  const giorni = Array.from({ length: numGiorni }, (_, i) => {
    const dd = String(i + 1).padStart(2, '0');
    return `${prefisso}-${dd}`;
  });

  return (
    <div className="flex flex-col h-full">
      <Dialog isOpen={dialog.isOpen} config={dialog.config} onClose={dialog.chiudiDialog} />
      {/* Toolbar */}
      <div className="px-6 py-3 border-b border-gray-100 dark:border-[#2A2D3E] dark:bg-[#1E2130] flex items-center gap-3 flex-wrap shrink-0">
        <div className="flex items-center gap-2">
          <motion.button onClick={prevMese} whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.97 }} transition={{ type: 'spring', stiffness: 400, damping: 25 }}
            className="p-1 hover:bg-gray-100 dark:hover:bg-[#2A2D3E] dark:text-[#E8EAF0] rounded">
            <ChevronLeft size={16} />
          </motion.button>
          <span
            className="text-sm font-semibold text-gray-800 dark:text-[#E8EAF0] dark:font-medium min-w-[130px] text-center"
            title={meseBloccato ? 'Mese bloccato (sola lettura)' : meseGenerato ? 'Turni generati per questo mese' : 'Nessun turno generato per questo mese'}
          >
            {meseBloccato ? '🔒 ' : meseGenerato ? '● ' : '○ '}
            {MESI[selectedMonth - 1]} {selectedYear}
          </span>
          <motion.button onClick={nextMese} whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.97 }} transition={{ type: 'spring', stiffness: 400, damping: 25 }}
            className="p-1 hover:bg-gray-100 dark:hover:bg-[#2A2D3E] dark:text-[#E8EAF0] rounded">
            <ChevronRight size={16} />
          </motion.button>
        </div>

        <div className="h-4 w-px bg-gray-200 dark:bg-[#2A2D3E]" />

        {(['Entrambe','1','2'] as FiltroUds[]).map(u => (
          <motion.button key={u} onClick={() => setFiltroUds(u)} whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.97 }} transition={{ type: 'spring', stiffness: 400, damping: 25 }}
            className={`px-2 py-1 text-xs rounded font-medium ${
              filtroUds === u
                ? 'bg-indigo-100 text-indigo-700 dark:bg-[#6366F1] dark:text-white'
                : 'text-gray-500 dark:text-[#8B8FA8] hover:bg-gray-100 dark:hover:bg-[#2A2D3E]'
            }`}>
            {u === 'Entrambe' ? 'UDS 1+2' : `UDS ${u}`}
          </motion.button>
        ))}

        <div className="h-4 w-px bg-gray-200 dark:bg-[#2A2D3E]" />

        <div className="flex rounded-lg border border-gray-200 dark:border-[#2A2D3E] overflow-hidden">
          <motion.button onClick={() => setViewType('calendar')} whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.97 }} transition={{ type: 'spring', stiffness: 400, damping: 25 }}
            className={`px-3 py-1 text-xs font-medium ${
              viewType === 'calendar'
                ? 'bg-gray-100 dark:bg-[#1A1D27] text-gray-900 dark:text-[#E8EAF0]'
                : 'text-gray-500 dark:text-[#8B8FA8] hover:bg-gray-50 dark:hover:bg-[#2A2D3E]'
            }`}>
            Calendario
          </motion.button>
          <motion.button onClick={() => setViewType('matrix')} whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.97 }} transition={{ type: 'spring', stiffness: 400, damping: 25 }}
            className={`px-3 py-1 text-xs font-medium ${
              viewType === 'matrix'
                ? 'bg-gray-100 dark:bg-[#1A1D27] text-gray-900 dark:text-[#E8EAF0]'
                : 'text-gray-500 dark:text-[#8B8FA8] hover:bg-gray-50 dark:hover:bg-[#2A2D3E]'
            }`}>
            Matrix
          </motion.button>
        </div>

        {(['Tutti','M','P','L'] as FiltroFascia[]).map(f => (
          <motion.button key={f} onClick={() => setFiltroFascia(f)} whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.97 }} transition={{ type: 'spring', stiffness: 400, damping: 25 }}
            className={`px-2 py-1 text-xs rounded font-medium border ${
              filtroFascia === f
                ? 'bg-gray-800 dark:bg-[#6366F1] text-white dark:border-[#6366F1]'
                : 'text-gray-500 dark:text-[#8B8FA8] border-transparent dark:border-[#2A2D3E] hover:bg-gray-100 dark:hover:bg-[#2A2D3E]'
            }`}>
            {f}
          </motion.button>
        ))}

        <motion.button onClick={() => setSoloCritici(v => !v)} whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.97 }} transition={{ type: 'spring', stiffness: 400, damping: 25 }}
          className={`px-2 py-1 text-xs rounded font-medium border ${
            soloCritici
              ? 'bg-red-100 text-red-700 border-red-200 dark:bg-red-900/30 dark:text-red-400 dark:border-red-700'
              : 'text-gray-500 dark:text-[#8B8FA8] border-transparent dark:border-[#2A2D3E] hover:bg-gray-100 dark:hover:bg-[#2A2D3E]'
          }`}>
          Critici
        </motion.button>

        <input
          value={ricerca} onChange={e => setRicerca(e.target.value)}
          placeholder="Cerca nome..."
          className="px-2 py-1 text-xs border border-gray-200 dark:border-[#2A2D3E] dark:bg-[#0F1117] dark:text-[#E8EAF0] dark:placeholder-[#8B8FA8] rounded w-28 focus:outline-none focus:ring-1 focus:ring-indigo-300"
        />

        <div className="ml-auto flex items-center gap-2">
          <motion.button
            onClick={handleGeneraTurni}
            disabled={isGenerating}
            whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.97 }} transition={{ type: 'spring', stiffness: 400, damping: 25 }}
            className={`flex items-center gap-1.5 px-3 py-1.5 text-xs bg-indigo-600 text-white font-semibold rounded-lg hover:bg-indigo-700 disabled:opacity-60 transition-colors${isGenerating ? ' btn-generating' : ''}`}
          >
            {isGenerating ? <Loader2 size={12} className="animate-spin" /> : <Play size={12} />}
            {isGenerating ? 'Generazione...' : 'Genera Turni'}
          </motion.button>
          <div className="w-px h-4 bg-gray-200 dark:bg-[#2A2D3E]" />
          <motion.button onClick={undo} disabled={meseBloccato || undoStack.length === 0} whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.97 }} transition={{ type: 'spring', stiffness: 400, damping: 25 }}
            className="flex items-center gap-1 px-2 py-1 text-xs text-gray-600 dark:text-[#8B8FA8] border border-gray-200 dark:border-[#2A2D3E] rounded hover:bg-gray-50 dark:hover:bg-[#2A2D3E] disabled:opacity-40">
            <RotateCcw size={12} /> Undo
          </motion.button>
          <motion.button onClick={redo} disabled={meseBloccato || redoStack.length === 0} whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.97 }} transition={{ type: 'spring', stiffness: 400, damping: 25 }}
            className="flex items-center gap-1 px-2 py-1 text-xs text-gray-600 dark:text-[#8B8FA8] border border-gray-200 dark:border-[#2A2D3E] rounded hover:bg-gray-50 dark:hover:bg-[#2A2D3E] disabled:opacity-40">
            <RotateCw size={12} /> Redo
          </motion.button>
          <div className="flex items-center gap-1.5">
            {!meseBloccato && isCalendarioSalvato && haModifichePostSalvataggio && (
              <span className="w-2 h-2 bg-amber-500 rounded-full animate-pulse" title="Modifiche non salvate" />
            )}
            <motion.button
              onClick={handleSalvaRevisione}
              disabled={meseBloccato || (isCalendarioSalvato && !haModifichePostSalvataggio)}
              whileHover={meseBloccato || (isCalendarioSalvato && !haModifichePostSalvataggio) ? {} : { scale: 1.02 }}
              whileTap={meseBloccato || (isCalendarioSalvato && !haModifichePostSalvataggio) ? {} : { scale: 0.97 }}
              transition={{ type: 'spring', stiffness: 400, damping: 25 }}
              title={
                meseBloccato
                  ? 'Mese bloccato — sola lettura'
                  : isCalendarioSalvato && !haModifichePostSalvataggio
                  ? 'Calendario già salvato. Apporta modifiche per poter salvare una nuova revisione.'
                  : `Salva le modifiche apportate (Rev ${revision + 1})`
              }
              className={`flex items-center gap-1 px-3 py-1 text-xs rounded ${
                meseBloccato || (isCalendarioSalvato && !haModifichePostSalvataggio)
                  ? 'opacity-40 cursor-not-allowed bg-gray-300 dark:bg-gray-700 text-gray-500 dark:text-gray-400'
                  : 'bg-indigo-600 text-white hover:bg-indigo-700 cursor-pointer opacity-100'
              }`}>
              <Save size={12} /> Salva Revisione
            </motion.button>
          </div>
          <div className="w-px h-4 bg-gray-200 dark:bg-[#2A2D3E]" />
          {([1, 2] as const).map(u => (
            <motion.button key={u}
              onClick={() => exportCalendarioPDF(u, selectedMonth, selectedYear, turniMeseAll, dipendenti, revision, giorniRiunione, {
                onStart: () => { setPdfGenerating(true); toast.info('Generazione PDF in corso…'); },
                onEnd:   () => { setPdfGenerating(false); toast.success('PDF pronto!'); },
              })}
              disabled={pdfGenerating}
              whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.97 }} transition={{ type: 'spring', stiffness: 400, damping: 25 }}
              className="flex items-center gap-1 px-2 py-1 text-xs text-indigo-600 border border-indigo-200 rounded hover:bg-indigo-50 disabled:opacity-40">
              <FileText size={12} /> PDF UDS {u}
            </motion.button>
          ))}
          {!meseBloccato && (
            <>
              <div className="w-px h-4 bg-gray-200 dark:bg-[#2A2D3E]" />
              <motion.button
                onClick={() => dialog.conferma(
                  'Azzera tutti i turni',
                  `Stai per cancellare tutti i turni di ${MESI[selectedMonth - 1]} ${selectedYear}. Questa operazione non è reversibile.`,
                  () => turniMese.forEach(t => updateTurnoAssegnamento(t.id, null)),
                  { tipo: 'danger', varianteConferma: 'danger', labelConferma: 'Azzera' },
                )}
                whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.97 }} transition={{ type: 'spring', stiffness: 400, damping: 25 }}
                className="flex items-center gap-1 px-2 py-1 text-xs text-red-600 border border-red-200 rounded hover:bg-red-50">
                <Trash2 size={12} /> Azzera
              </motion.button>
            </>
          )}
        </div>
      </div>

      {/* Banner mese bloccato */}
      {meseBloccato && (
        <div className="px-6 py-2 bg-amber-50 dark:bg-amber-900/20 border-b border-amber-200 dark:border-amber-700 text-xs text-amber-800 dark:text-amber-300 font-medium">
          🔒 Questo mese è bloccato — {MESI[selectedMonth - 1]} {selectedYear} non può essere modificato perché è già iniziato il mese successivo.
        </div>
      )}

      {/* Swap banner */}
      {swapSlotA && (
        <div className="px-6 py-2 bg-amber-50 border-b border-amber-200 flex items-center gap-3 text-xs">
          <span className="font-medium text-amber-800">
            Seleziona il secondo slot da scambiare con: {swapSlotA.data} {swapSlotA.fascia} UDS{swapSlotA.uds}
          </span>
          <button onClick={() => setSwapSlotA(null)} className="ml-auto text-amber-600 hover:text-amber-800">
            <X size={14} />
          </button>
        </div>
      )}

      {/* Content */}
      <div className="flex-1 overflow-auto p-6">
        <motion.div
          key={`${selectedYear}-${selectedMonth}-${viewType}`}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.2 }}
        >
          {viewType === 'calendar'
            ? <CalendarView
                giorni={giorni}
                turniMese={turniMese}
                dipMap={dipMap}
                onSlotClick={t => {
                  if (meseBloccato) { toast.warning(`${MESI[selectedMonth - 1]} ${selectedYear} non può essere modificato.`, 'Mese bloccato'); return; }
                  if (swapSlotA) {
                    swapTurni(swapSlotA.id, t.id);
                    setSwapSlotA(null);
                  } else {
                    setSelectedTurno(t);
                  }
                }}
                swapSlotAId={swapSlotA?.id}
                oggiStr={oggiStr}
                festNomi={festNomi}
                giorniRiunione={giorniRiunione}
              />
            : <MatrixView
                giorni={giorni}
                turniMese={turniMese}
                dipendenti={dipendenti.filter(d => d.attivo)}
                dipMap={dipMap}
                onSlotClick={t => meseBloccato ? toast.warning(`${MESI[selectedMonth - 1]} ${selectedYear} non può essere modificato.`, 'Mese bloccato') : setSelectedTurno(t)}
                oggiStr={oggiStr}
                festNomi={festNomi}
                giorniRiunione={giorniRiunione}
              />
          }
        </motion.div>
      </div>

      {/* Modal assegnazione */}
      <AnimatePresence>
        {selectedTurno && (
          <AssignModal
            key={selectedTurno.id}
            turno={selectedTurno}
            dipendenti={dipendenti.filter(d => d.attivo)}
            turni={turniMeseAll}
            dipMap={dipMap}
            onAssign={dipId => { updateTurnoAssegnamento(selectedTurno.id, dipId); setSelectedTurno(null); }}
            onRemove={() => { updateTurnoAssegnamento(selectedTurno.id, null); setSelectedTurno(null); }}
            onSwap={() => { setSwapSlotA(selectedTurno); setSelectedTurno(null); }}
            onClose={() => setSelectedTurno(null)}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

// ── CalendarView ─────────────────────────────────────────────────────────────

const RIUNIONE_TOOLTIP = 'Riunione settimanale 13:00-15:00\n+0,5h straordinari per turno Mattina\n+1,0h straordinari per turno Pomeriggio\n+1,0h straordinari per turno Lunga';

function CalendarView({ giorni, turniMese, dipMap, onSlotClick, swapSlotAId, oggiStr, festNomi, giorniRiunione }: {
  giorni: string[];
  turniMese: TurnoCalendario[];
  dipMap: Map<string, Dipendente>;
  onSlotClick: (t: TurnoCalendario) => void;
  swapSlotAId?: string;
  oggiStr: string;
  festNomi: Map<string, string>;
  giorniRiunione: Set<string>;
}) {
  const turniPerData = new Map<string, TurnoCalendario[]>();
  for (const t of turniMese) {
    if (!turniPerData.has(t.data)) turniPerData.set(t.data, []);
    turniPerData.get(t.data)!.push(t);
  }

  const primoGiorno = new Date(giorni[0] + 'T12:00:00').getDay();
  const offset = primoGiorno === 0 ? 6 : primoGiorno - 1;

  return (
    <div>
      <div className="grid grid-cols-7 gap-1 mb-1">
        {['Lun','Mar','Mer','Gio','Ven','Sab','Dom'].map((g, i) => (
          <div key={g} className={`text-center text-xs font-semibold py-1 ${
            i === 6
              ? 'text-red-500 dark:text-red-400 bg-red-50 dark:bg-red-900/20 rounded'
              : 'text-gray-400 dark:text-[#8B8FA8]'
          }`}>{g}</div>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-1">
        {Array(offset).fill(null).map((_, i) => (
          <div key={`empty-${i}`} className="dark:bg-[#0F1117] rounded-lg min-h-[80px]" />
        ))}
        {giorni.map(data => {
          const slots = turniPerData.get(data) ?? [];
          const dow = new Date(data + 'T12:00:00').getDay();
          const isDom = dow === 0;
          const isFest = festNomi.has(data);
          const isOggi = data === oggiStr;
          const nomeFestivo = festNomi.get(data);
          const giorno = parseInt(data.slice(8));
          const isRiu = giorniRiunione.has(data);
          const cellCls = isOggi
            ? `${isDom ? 'bg-red-50' : isFest ? 'bg-amber-50' : dow === 6 ? 'bg-indigo-50' : 'bg-white dark:bg-[#1E2130]'} border-2 border-indigo-400`
            : isDom ? 'bg-red-50 dark:bg-red-900/10 border border-red-200 dark:border-red-900/30'
            : isFest ? 'bg-amber-50 dark:bg-amber-900/10 border border-amber-300 dark:border-amber-900/30'
            : dow === 6 ? 'bg-indigo-50 dark:bg-indigo-900/10 border border-indigo-100 dark:border-indigo-900/30'
            : 'bg-white dark:bg-[#1E2130] border border-gray-100 dark:border-[#2A2D3E]';
          return (
            <div key={data} className={`rounded-lg p-1 min-h-[80px] ${cellCls} ${isRiu ? 'border-l-4 border-purple-400' : ''}`}>
              <div className="flex items-start justify-between mb-1">
                {isOggi
                  ? <div className="flex flex-col items-center"><div className="w-6 h-6 bg-indigo-600 text-white rounded-full flex items-center justify-center text-[10px] font-bold">{giorno}</div><div className="text-[8px] text-indigo-500 text-center">Oggi</div></div>
                  : <div className={`text-xs font-semibold ${isDom ? 'text-red-500 dark:text-red-400' : 'text-gray-500 dark:text-[#8B8FA8]'}`}>{giorno}</div>
                }
                <div className="flex flex-col items-end gap-0.5">
                  {isDom && !isFest && <span className="text-[9px] font-bold text-red-500 dark:text-red-400">DOM</span>}
                  {isFest && <span className="text-[9px] font-bold text-amber-600 dark:text-amber-400 text-right leading-tight">🎉 {nomeFestivo}</span>}
                </div>
              </div>
              {isRiu && (
                <div className="text-[9px] bg-purple-100 dark:bg-purple-900/30 text-purple-700 dark:text-purple-300 rounded px-1 py-0.5 font-medium mb-1 cursor-default" title={RIUNIONE_TOOLTIP}>
                  📋 Riunione 13:00
                </div>
              )}
              <div className="space-y-0.5">
                {slots.map((t, slotIdx) => {
                  const dip = t.dipendenteId ? dipMap.get(t.dipendenteId) : null;
                  const isCritico = t.stato === 'critico';
                  const isSwapA = t.id === swapSlotAId;
                  const badgeColorClass =
                    isSwapA ? '' :
                    isCritico ? '' :
                    t.fascia === 'M' ? 'badge-M' :
                    t.fascia === 'P' ? 'badge-P' :
                    'badge-L';
                  return (
                    <button
                      key={t.id}
                      onClick={() => onSlotClick(t)}
                      style={{ animationDelay: `${slotIdx * 35}ms` }}
                      className={`badge-stagger relative w-full text-left px-1 py-0.5 rounded text-[10px] font-medium border ${badgeColorClass} ${
                        isSwapA ? 'bg-amber-100 border-amber-400 ring-1 ring-amber-400 text-amber-900' :
                        isCritico ? 'bg-red-50 border-red-300 animate-pulse text-red-700' : ''
                      }`}
                    >
                      {t.eSostituzione && (
                        <span
                          title="Turno di sostituzione"
                          className="absolute -top-1 -right-1 bg-purple-500 text-white text-[9px] font-bold w-4 h-4 rounded-full flex items-center justify-center"
                        >
                          S
                        </span>
                      )}
                      <span className="font-bold">{t.fascia}</span>
                      <span className="text-[9px] opacity-60 ml-0.5">UDS{t.uds}</span>
                      <span className="block truncate">{dip ? dip.cognome : '—'}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ── MatrixView ────────────────────────────────────────────────────────────────

function MatrixView({ giorni, turniMese, dipendenti, dipMap: _dipMap, onSlotClick, oggiStr, festNomi, giorniRiunione }: {
  giorni: string[];
  turniMese: TurnoCalendario[];
  dipendenti: Dipendente[];
  dipMap: Map<string, Dipendente>;
  onSlotClick: (t: TurnoCalendario) => void;
  oggiStr: string;
  festNomi: Map<string, string>;
  giorniRiunione: Set<string>;
}) {
  const idx = new Map<string, TurnoCalendario[]>();
  for (const t of turniMese) {
    if (!t.dipendenteId) continue;
    const key = `${t.dipendenteId}_${t.data}`;
    if (!idx.has(key)) idx.set(key, []);
    idx.get(key)!.push(t);
  }

  return (
    <div className="overflow-auto">
      <table className="text-xs border-collapse">
        <thead>
          <tr>
            <th className="sticky left-0 bg-white dark:bg-[#1E2130] z-10 px-3 py-2 text-left font-semibold text-gray-600 dark:text-[#8B8FA8] border-b border-r border-gray-100 dark:border-[#2A2D3E] min-w-[120px]">
              Dipendente
            </th>
            {giorni.map(data => {
              const dow = new Date(data + 'T12:00:00').getDay();
              const isDom = dow === 0;
              const isFest = festNomi.has(data);
              const isOggi = data === oggiStr;
              const isRiu = giorniRiunione.has(data);
              const num = parseInt(data.slice(8));
              const thBg = isOggi ? 'bg-indigo-50 dark:bg-indigo-900/20'
                : isDom ? 'bg-red-50 dark:bg-red-900/20'
                : isFest ? 'bg-amber-50 dark:bg-amber-900/20'
                : isRiu ? 'bg-purple-50 dark:bg-purple-900/20'
                : dow === 6 ? 'bg-indigo-50 dark:bg-indigo-900/10' : '';
              const thText = isDom ? 'text-red-500 dark:text-red-400'
                : isFest ? 'text-amber-600 dark:text-amber-400'
                : isRiu ? 'text-purple-600 dark:text-purple-400'
                : dow === 6 ? 'text-indigo-600 dark:text-indigo-400'
                : 'text-gray-500 dark:text-[#8B8FA8]';
              return (
                <th key={data} className={`px-1 py-2 text-center font-medium border-b border-gray-100 dark:border-[#2A2D3E] min-w-[32px] ${thBg} ${thText}`}>
                  {isOggi
                    ? <span className="w-5 h-5 bg-indigo-600 text-white rounded-full flex items-center justify-center mx-auto font-bold text-[10px]">{num}</span>
                    : num
                  }
                  {isRiu && <div className="text-[8px] leading-none">📋</div>}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {dipendenti.map(dip => (
            <tr key={dip.id} className="hover:bg-gray-50 dark:hover:bg-[#1A1D27]">
              <td className="sticky left-0 bg-white dark:bg-[#1E2130] z-10 px-3 py-1.5 font-medium text-gray-800 dark:text-[#E8EAF0] border-b border-r border-gray-100 dark:border-[#2A2D3E] whitespace-nowrap">
                {dip.cognome} {dip.nome[0]}.
              </td>
              {giorni.map(data => {
                const slots = idx.get(`${dip.id}_${data}`) ?? [];
                const dow2 = new Date(data + 'T12:00:00').getDay();
                const isRiuTd = giorniRiunione.has(data);
                const tdBg = dow2 === 0 ? 'bg-red-50 dark:bg-red-900/10'
                  : festNomi.has(data) ? 'bg-amber-50 dark:bg-amber-900/10'
                  : data === oggiStr ? 'bg-indigo-50 dark:bg-indigo-900/10' : '';
                return (
                  <td key={data} className={`border-b border-gray-50 dark:border-[#2A2D3E] px-0.5 py-0.5 text-center ${tdBg} ${isRiuTd ? 'border-l-2 border-purple-300 dark:border-purple-700' : ''}`}>
                    {slots.map(t => (
                      <button
                        key={t.id}
                        onClick={() => onSlotClick(t)}
                        className={`w-full rounded px-0.5 font-bold ${
                          t.fascia === 'M' ? 'bg-emerald-100 text-emerald-700' :
                          t.fascia === 'P' ? 'bg-indigo-100 text-indigo-700' :
                          'bg-amber-100 text-amber-700'
                        }`}
                      >
                        {t.fascia}
                      </button>
                    ))}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ── AssignModal ───────────────────────────────────────────────────────────────

function AssignModal({ turno, dipendenti, turni, dipMap, onAssign, onRemove, onSwap, onClose }: {
  turno: TurnoCalendario;
  dipendenti: Dipendente[];
  turni: TurnoCalendario[];
  dipMap: Map<string, Dipendente>;
  onAssign: (dipId: string) => void;
  onRemove: () => void;
  onSwap: () => void;
  onClose: () => void;
}) {
  const { swapTurni, updateTurnoAssegnamento, getAvvisiLunga, applicaConversione, mergeInLunga } = useTurni();
  const dialog = useDialog();
  const toast = useToast();
  const [filtroUds, setFiltroUds] = useState<'Tutti' | '1' | '2'>(turno.uds as '1' | '2');
  const [subSlot, setSubSlot] = useState<TurnoCalendario | null>(null);
  const [convModal, setConvModal] = useState<{
    target: TurnoCalendario;
    nuovaFascia: FasciaTurno;
    slotDaRimuovereId: string | null;
    assegnaSubito: boolean;
    candidatoId: string | null;
  } | null>(null);

  const corrente = turno.dipendenteId ? dipMap.get(turno.dipendenteId) : null;
  const altriTurni = turni.filter(t => t.data === turno.data && t.uds === turno.uds && t.id !== turno.id);

  function slotSpeculareDefault(target: TurnoCalendario): string | null {
    const specFascia = target.fascia === 'M' ? 'P' : 'M';
    const s = turni.find(t => t.data === target.data && t.uds === target.uds && t.fascia === specFascia && t.id !== target.id);
    return s ? s.id : null;
  }

  function apriConversione(id: string) {
    const target = turni.find(t => t.id === id);
    if (!target?.dipendenteId) return;
    const nuovaFascia: FasciaTurno = target.fascia === 'L' ? 'M' : 'L';
    const apri = () => setConvModal({
      target, nuovaFascia,
      slotDaRimuovereId: nuovaFascia === 'L' ? slotSpeculareDefault(target) : null,
      assegnaSubito: false, candidatoId: null,
    });
    if (nuovaFascia === 'L') {
      const avvisi = getAvvisiLunga(id);
      if (avvisi.length > 0) { dialog.confermaInSequenza('Conversione in Lunga', avvisi, apri); return; }
    }
    apri();
  }

  function selezionaFasciaConversione(f: FasciaTurno) {
    if (!convModal || f === convModal.target.fascia) return;
    const applica = () => setConvModal({
      ...convModal, nuovaFascia: f,
      slotDaRimuovereId: f === 'L' ? slotSpeculareDefault(convModal.target) : null,
      assegnaSubito: false, candidatoId: null,
    });
    if (f === 'L') {
      const avvisi = getAvvisiLunga(convModal.target.id);
      if (avvisi.length > 0) { dialog.confermaInSequenza('Conversione in Lunga', avvisi, applica); return; }
    }
    applica();
  }

  function confermaConversione() {
    if (!convModal) return;
    const { target, nuovaFascia, slotDaRimuovereId, assegnaSubito, candidatoId } = convModal;
    const applica = () => {
      applicaConversione(target.id, nuovaFascia, { slotDaRimuovereId, assegnaCandidatoId: assegnaSubito ? candidatoId : null });
      setConvModal(null);
      toast.success(`${dipMap.get(target.dipendenteId ?? '')?.cognome ?? ''} — ${nuovaFascia} il ${target.data} UDS ${target.uds}`, 'Turno convertito');
      onClose();
    };
    if (target.fascia !== 'L' && nuovaFascia === 'L' && slotDaRimuovereId) {
      const slot = turni.find(t => t.id === slotDaRimuovereId);
      if (slot?.dipendenteId) {
        const d = dipMap.get(slot.dipendenteId);
        dialog.conferma(
          'Rimozione turno assegnato',
          `Rimuovendo lo slot ${slot.fascia}, ${d ? `${d.nome} ${d.cognome}` : 'la persona assegnata'} perderà il turno del ${target.data}.\nIl turno NON sarà segnato come critico.`,
          applica,
          { tipo: 'warning', labelConferma: 'Rimuovi' },
        );
        return;
      }
    }
    applica();
  }

  // ponytail: useMemo evita ricalcolo candidati ad ogni keystroke filtroUds
  const candidatiRaw = useMemo(() =>
    dipendenti.map(d => {
      const miei = turni.filter(t => t.dipendenteId === d.id);
      const ore = miei.reduce((s, t) => s + (t.fascia === 'L' ? 13 : 6.5), 0);
      // ponytail: proxy eSostituto; aggiornare con eSostituzione su TurnoCalendario quando la feature sostituzione malattia sarà implementata
      const sost = d.eSostituto ? miei.length : 0;
      const festivi = new Set(miei.filter(t => t.stato === 'festivo' || t.stato === 'domenica').map(t => t.data)).size;
      return { d, ore, sost, festivi };
    }).sort((a, b) => a.ore - b.ore || a.sost - b.sost || a.festivi - b.festivi),
    [dipendenti, turni],
  );

  const candidati = filtroUds === 'Tutti'
    ? candidatiRaw
    : candidatiRaw.filter(({ d }) => d.uds === filtroUds || d.uds === 'Entrambe');

  const tierBg: Record<string, string> = {
    green:  'bg-emerald-50 border-emerald-200',
    yellow: 'bg-amber-50 border-amber-200',
    red:    'bg-red-50 border-red-200',
  };
  const tierLabel: Record<string, string> = { green: 'Consigliato', yellow: 'Nella media', red: 'Meno consigliato' };
  const tierText: Record<string, string> = { green: 'text-emerald-700', yellow: 'text-amber-700', red: 'text-red-700' };

  // Candidati per la Sezione 3 (assegna subito lo slot creato da L→M / L→P)
  const candidatiConversione = convModal && convModal.target.fascia === 'L' && convModal.nuovaFascia !== 'L'
    ? candidatiRaw.filter(({ d }) => {
        if (d.uds !== 'Entrambe' && d.uds !== convModal.target.uds) return false;
        const altraFascia = convModal.nuovaFascia === 'M' ? 'P' : 'M';
        if (altraFascia === 'M' && !d.faMattine) return false;
        if (altraFascia === 'P' && !d.faPomeriggi) return false;
        return !turni.some(t => t.data === convModal.target.data && t.uds === convModal.target.uds && t.dipendenteId === d.id);
      })
    : [];
  const nConv = candidatiConversione.length;
  const tierConv = (i: number) => i < Math.ceil(nConv / 3) ? 'green' : i < Math.ceil(2 * nConv / 3) ? 'yellow' : 'red';

  // Esclude chi ha già uno slot della STESSA fascia lo stesso giorno/UDS (impossibile
  // lavorare due volte la stessa fascia). Chi ha l'ALTRA fascia (M/P complementare) resta
  // candidabile: selezionarlo propone la fusione in un unico turno Lunga (vedi handlePick).
  function candidatiPerSlot(target: TurnoCalendario) {
    const occupati = new Set(
      turni.filter(t => t.data === target.data && t.uds === target.uds && t.fascia === target.fascia && t.id !== target.id && t.dipendenteId !== null)
        .map(t => t.dipendenteId),
    );
    return candidati.filter(({ d }) => !occupati.has(d.id));
  }

  const CandidatiList = ({ target, activeId, onPick }: { target: TurnoCalendario; activeId: string | null; onPick: (id: string) => void }) => {
    const list = candidatiPerSlot(target);
    const nn = list.length;
    const tierOf = (i: number) => i < Math.ceil(nn / 3) ? 'green' : i < Math.ceil(2 * nn / 3) ? 'yellow' : 'red';

    function handlePick(dipId: string) {
      const specFascia: FasciaTurno | null = target.fascia === 'M' ? 'P' : target.fascia === 'P' ? 'M' : null;
      const altroSlot = specFascia
        ? turni.find(t => t.data === target.data && t.uds === target.uds && t.fascia === specFascia && t.dipendenteId === dipId)
        : null;
      if (altroSlot) {
        const dip = dipMap.get(dipId);
        dialog.conferma(
          'Converti in Lunga?',
          `${dip?.nome} ${dip?.cognome} ha già un turno ${altroSlot.fascia} il ${target.data} UDS ${target.uds}.\n\nVuoi convertire entrambi i turni in un unico turno Lunga (07:30-20:30)?`,
          () => {
            mergeInLunga(target.id, altroSlot.id, dipId);
            toast.success(`${dip?.nome} ${dip?.cognome} — Lunga il ${target.data} UDS ${target.uds}`, 'Turno convertito');
            onClose();
          },
          { labelConferma: 'Converti in Lunga' },
        );
        return;
      }
      onPick(dipId);
    }

    return (
      <>
        {list.map(({ d, ore, sost, festivi }, i) => {
          const t = tierOf(i);
          const showHeader = t !== (i === 0 ? null : tierOf(i - 1));
          return (
            <div key={d.id}>
              {showHeader && (
                <div className={`px-2 py-1 text-[10px] font-semibold uppercase tracking-wider mt-1 ${tierText[t]}`}>
                  {tierLabel[t]}
                </div>
              )}
              <button
                onClick={() => handlePick(d.id)}
                className={`w-full text-left px-3 py-2 rounded-lg text-sm mb-0.5 border flex items-center gap-2 ${
                  d.id === activeId ? 'bg-indigo-50 border-indigo-200 text-indigo-700 font-medium' : tierBg[t]
                }`}
              >
                <span className="w-5 h-5 rounded-full bg-gray-200 flex items-center justify-center text-[10px] font-bold shrink-0">
                  {d.nome[0]}
                </span>
                <span className="flex-1 truncate text-gray-900">{d.cognome} {d.nome}</span>
                <span className="ml-auto text-[10px] text-gray-500 shrink-0 space-x-2">
                  <span>{ore}h</span><span>{sost}s</span><span>{festivi}f</span>
                </span>
              </button>
            </div>
          );
        })}
      </>
    );
  };

  // Sub-view: modal unificato di conversione turno (M/P/L in ogni direzione)
  if (convModal) {
    const { target, nuovaFascia, slotDaRimuovereId, assegnaSubito, candidatoId } = convModal;
    const dipTarget = target.dipendenteId ? dipMap.get(target.dipendenteId) : null;
    const fasciaLabel = (f: FasciaTurno) => f === 'M' ? 'Mattina' : f === 'P' ? 'Pomeriggio' : 'Lunga';
    const altraFasciaCreata: FasciaTurno = nuovaFascia === 'M' ? 'P' : 'M';
    const slotFasciaOpposta = target.fascia !== 'L' && nuovaFascia === 'L'
      ? turni.filter(t => t.data === target.data && t.uds === target.uds && t.fascia === (target.fascia === 'M' ? 'P' : 'M') && t.id !== target.id)
      : [];

    return (
      <div className="fixed inset-0 bg-black/50 backdrop-blur-[2px] z-50 flex items-center justify-center" onClick={onClose}>
        <Dialog isOpen={dialog.isOpen} config={dialog.config} onClose={dialog.chiudiDialog} />
        <motion.div
          initial={{ opacity: 0, y: 40, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 20, scale: 0.98 }}
          transition={{ duration: 0.24, ease: [0.23, 1, 0.32, 1] }}
          className="bg-white dark:bg-[#1E2130] rounded-xl shadow-xl w-96 max-h-[85vh] flex flex-col"
          onClick={(e: React.MouseEvent) => e.stopPropagation()}
        >
          <div className="px-4 py-3 border-b border-gray-100 dark:border-[#2A2D3E] flex items-center gap-2">
            <button onClick={() => setConvModal(null)} className="text-sm text-gray-400 dark:text-[#8B8FA8] hover:text-gray-600 dark:hover:text-[#E8EAF0]">←</button>
            <div>
              <div className="font-semibold text-sm text-gray-900 dark:text-[#E8EAF0]">
                Converti Turno — {dipTarget ? `${dipTarget.nome} ${dipTarget.cognome}` : '—'}
              </div>
              <div className="text-xs text-gray-500 dark:text-[#8B8FA8]">
                {new Date(target.data + 'T12:00:00').toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' })} — UDS {target.uds}
              </div>
            </div>
            <button onClick={onClose} className="ml-auto text-gray-400 dark:text-[#8B8FA8] hover:text-gray-600 dark:hover:text-[#E8EAF0]"><X size={16} /></button>
          </div>

          <div className="overflow-y-auto flex-1 p-4 space-y-4">
            {/* Sezione 1: Converti in */}
            <div>
              <div className="text-[10px] font-semibold text-gray-400 dark:text-[#8B8FA8] uppercase tracking-wider mb-1.5">Converti in</div>
              <div className="flex gap-2">
                {(['M', 'P', 'L'] as FasciaTurno[]).map(f => (
                  <button key={f}
                    disabled={f === target.fascia}
                    onClick={() => selezionaFasciaConversione(f)}
                    className={`flex-1 py-1.5 text-xs rounded-lg border font-medium ${
                      f === target.fascia
                        ? 'opacity-40 cursor-not-allowed bg-gray-100 dark:bg-[#0F1117] border-gray-200 dark:border-[#2A2D3E] text-gray-400 dark:text-[#8B8FA8]'
                        : nuovaFascia === f
                        ? 'bg-indigo-600 border-indigo-600 text-white'
                        : 'border-gray-200 dark:border-[#2A2D3E] text-gray-600 dark:text-[#8B8FA8] hover:bg-gray-50 dark:hover:bg-[#2A2D3E]'
                    }`}>
                    {fasciaLabel(f)}
                  </button>
                ))}
              </div>
            </div>

            {/* Sezione 2: M/P -> L */}
            {target.fascia !== 'L' && nuovaFascia === 'L' && (
              <div>
                <div className="text-[10px] font-semibold text-gray-400 dark:text-[#8B8FA8] uppercase tracking-wider mb-1.5">Gestisci turni giornata</div>
                <div className="text-xs text-gray-500 dark:text-[#8B8FA8] mb-2">
                  Seleziona quale slot {target.fascia === 'M' ? 'Pomeriggio' : 'Mattina'} rimuovere:
                </div>
                <div className="space-y-1.5">
                  {slotFasciaOpposta.map(s => {
                    const sDip = s.dipendenteId ? dipMap.get(s.dipendenteId) : null;
                    return (
                      <label key={s.id} className="flex items-center gap-2 px-3 py-2 rounded-lg border border-gray-200 dark:border-[#2A2D3E] text-sm cursor-pointer hover:bg-gray-50 dark:hover:bg-[#2A2D3E]">
                        <input type="radio" name="slotDaRimuovere" checked={slotDaRimuovereId === s.id} onChange={() => setConvModal({ ...convModal, slotDaRimuovereId: s.id })} />
                        <span className="text-gray-700 dark:text-[#E8EAF0]">{sDip ? `${sDip.nome} ${sDip.cognome}` : 'Vuoto'} — {s.fascia}</span>
                      </label>
                    );
                  })}
                  <label className="flex items-center gap-2 px-3 py-2 rounded-lg border border-gray-200 dark:border-[#2A2D3E] text-sm cursor-pointer hover:bg-gray-50 dark:hover:bg-[#2A2D3E]">
                    <input type="radio" name="slotDaRimuovere" checked={slotDaRimuovereId === null} onChange={() => setConvModal({ ...convModal, slotDaRimuovereId: null })} />
                    <span className="text-gray-700 dark:text-[#E8EAF0]">Non rimuovere nessuno slot {target.fascia === 'M' ? 'P' : 'M'}</span>
                  </label>
                </div>
              </div>
            )}

            {/* Sezione 2: L -> M/P */}
            {target.fascia === 'L' && nuovaFascia !== 'L' && (
              <div>
                <div className="text-[10px] font-semibold text-gray-400 dark:text-[#8B8FA8] uppercase tracking-wider mb-1.5">Gestisci turni giornata</div>
                <div className="text-xs text-gray-500 dark:text-[#8B8FA8] mb-2">
                  Sarà creato un nuovo slot {fasciaLabel(altraFasciaCreata)}.
                </div>
                <div className="flex gap-2">
                  <button onClick={() => setConvModal({ ...convModal, assegnaSubito: true })}
                    className={`flex-1 py-1.5 text-xs rounded-lg border font-medium ${assegnaSubito ? 'bg-indigo-600 border-indigo-600 text-white' : 'border-gray-200 dark:border-[#2A2D3E] text-gray-600 dark:text-[#8B8FA8] hover:bg-gray-50 dark:hover:bg-[#2A2D3E]'}`}>
                    Assegna subito
                  </button>
                  <button onClick={() => setConvModal({ ...convModal, assegnaSubito: false, candidatoId: null })}
                    className={`flex-1 py-1.5 text-xs rounded-lg border font-medium ${!assegnaSubito ? 'bg-indigo-600 border-indigo-600 text-white' : 'border-gray-200 dark:border-[#2A2D3E] text-gray-600 dark:text-[#8B8FA8] hover:bg-gray-50 dark:hover:bg-[#2A2D3E]'}`}>
                    Lascia critico
                  </button>
                </div>
              </div>
            )}

            {/* Sezione 3: assegna slot creato */}
            {target.fascia === 'L' && nuovaFascia !== 'L' && assegnaSubito && (
              <div>
                <div className="text-[10px] font-semibold text-gray-400 dark:text-[#8B8FA8] uppercase tracking-wider mb-1.5">Assegna slot creato</div>
                <div className="text-xs text-gray-500 dark:text-[#8B8FA8] mb-2">
                  Seleziona chi coprirà {altraFasciaCreata === 'M' ? 'la Mattina' : 'il Pomeriggio'}:
                </div>
                <div className="space-y-1 max-h-56 overflow-y-auto">
                  {candidatiConversione.map(({ d, ore, sost }, i) => {
                    const t = tierConv(i);
                    return (
                      <button key={d.id} onClick={() => setConvModal({ ...convModal, candidatoId: d.id })}
                        className={`w-full text-left px-3 py-2 rounded-lg text-sm mb-0.5 border flex items-center gap-2 ${
                          d.id === candidatoId ? 'bg-indigo-50 border-indigo-200 text-indigo-700 font-medium' : tierBg[t]
                        }`}>
                        <span className="flex-1 truncate text-gray-900">{d.cognome} {d.nome}</span>
                        <span className="text-[10px] text-gray-500 shrink-0">{ore}h · {sost}s</span>
                      </button>
                    );
                  })}
                  {candidatiConversione.length === 0 && <p className="text-xs text-gray-400 dark:text-[#8B8FA8]">Nessun candidato eligibile.</p>}
                </div>
              </div>
            )}
          </div>

          <div className="px-4 py-3 border-t border-gray-100 dark:border-[#2A2D3E] flex gap-2">
            <button onClick={() => setConvModal(null)} className="flex-1 py-1.5 text-xs text-gray-600 dark:text-[#8B8FA8] border border-gray-200 dark:border-[#2A2D3E] rounded-lg hover:bg-gray-50 dark:hover:bg-[#2A2D3E]">
              Annulla
            </button>
            <button onClick={confermaConversione} className="flex-1 py-1.5 text-xs bg-amber-600 text-white rounded-lg hover:bg-amber-700">
              Conferma Conversione
            </button>
          </div>
        </motion.div>
      </div>
    );
  }

  // Sub-view: riassegna un altro slot della stessa giornata
  if (subSlot) {
    return (
      <div className="fixed inset-0 bg-black/50 backdrop-blur-[2px] z-50 flex items-center justify-center" onClick={onClose}>
        <Dialog isOpen={dialog.isOpen} config={dialog.config} onClose={dialog.chiudiDialog} />
        <motion.div
          initial={{ opacity: 0, y: 40, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 20, scale: 0.98 }}
          transition={{ duration: 0.24, ease: [0.23, 1, 0.32, 1] }}
          className="bg-white dark:bg-[#1E2130] rounded-xl shadow-xl w-96 max-h-[80vh] flex flex-col"
          onClick={(e: React.MouseEvent) => e.stopPropagation()}
        >
          <div className="px-4 py-3 border-b border-gray-100 dark:border-[#2A2D3E] flex items-center gap-2">
            <button onClick={() => setSubSlot(null)} className="text-sm text-gray-400 dark:text-[#8B8FA8] hover:text-gray-600 dark:hover:text-[#E8EAF0]">←</button>
            <div>
              <div className="font-semibold text-sm text-gray-900 dark:text-[#E8EAF0]">
                Cambia: {subSlot.fascia === 'M' ? 'Mattina' : subSlot.fascia === 'P' ? 'Pomeriggio' : 'Lunga'} UDS{subSlot.uds}
              </div>
              <div className="text-xs text-gray-500 dark:text-[#8B8FA8]">
                {dipMap.get(subSlot.dipendenteId ?? '')?.cognome ?? 'Vuoto'} → seleziona nuovo
              </div>
            </div>
            <button onClick={onClose} className="ml-auto text-gray-400 dark:text-[#8B8FA8] hover:text-gray-600 dark:hover:text-[#E8EAF0]"><X size={16} /></button>
          </div>
          <div className="overflow-y-auto flex-1 p-2">
            <CandidatiList
              target={subSlot}
              activeId={subSlot.dipendenteId}
              onPick={id => { updateTurnoAssegnamento(subSlot.id, id); setSubSlot(null); onClose(); }}
            />
          </div>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-[2px] z-50 flex items-center justify-center" onClick={onClose}>
      <Dialog isOpen={dialog.isOpen} config={dialog.config} onClose={dialog.chiudiDialog} />
      <motion.div
        initial={{ opacity: 0, y: 48, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 24, scale: 0.98 }}
        transition={{ duration: 0.26, ease: [0.23, 1, 0.32, 1] }}
        className="bg-white dark:bg-[#1E2130] rounded-xl shadow-xl w-96 max-h-[80vh] flex flex-col"
        onClick={(e: React.MouseEvent) => e.stopPropagation()}
      >
        <div className="px-4 py-3 border-b border-gray-100 dark:border-[#2A2D3E] flex items-center justify-between">
          <div>
            <div className="font-semibold text-sm text-gray-900 dark:text-[#E8EAF0]">
              {new Date(turno.data + 'T12:00:00').toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' })}
            </div>
            <div className="text-xs text-gray-500 dark:text-[#8B8FA8]">
              {turno.fascia === 'M' ? 'Mattina' : turno.fascia === 'P' ? 'Pomeriggio' : 'Lunga'} · UDS {turno.uds}
            </div>
          </div>
          <button onClick={onClose} className="text-gray-400 dark:text-[#8B8FA8] hover:text-gray-600 dark:hover:text-[#E8EAF0]"><X size={16} /></button>
        </div>

        {corrente && (
          <div className="px-4 py-2 bg-gray-50 dark:bg-[#0F1117] text-xs text-gray-600 dark:text-[#8B8FA8] border-b border-gray-100 dark:border-[#2A2D3E]">
            Assegnato: <span className="font-semibold dark:text-[#E8EAF0]">{corrente.cognome} {corrente.nome}</span>
          </div>
        )}

        {turno.dipendenteId && (
          <div className="px-4 py-2 border-b border-gray-100 dark:border-[#2A2D3E]">
            <button
              onClick={() => apriConversione(turno.id)}
              className="px-3 py-1 text-xs text-amber-700 border border-amber-200 rounded-lg hover:bg-amber-50"
            >
              Converti Turno
            </button>
          </div>
        )}

        <div className="px-4 py-2 border-b border-gray-100 dark:border-[#2A2D3E] flex gap-1">
          {(['Tutti', '1', '2'] as const).map(u => (
            <button key={u} onClick={() => setFiltroUds(u)}
              className={`px-2 py-0.5 text-xs rounded font-medium ${filtroUds === u ? 'bg-indigo-100 text-indigo-700' : 'text-gray-500 dark:text-[#8B8FA8] hover:bg-gray-100 dark:hover:bg-[#2A2D3E]'}`}>
              {u === 'Tutti' ? 'Tutti' : `UDS ${u}`}
            </button>
          ))}
        </div>

        <div className="overflow-y-auto flex-1 p-2">
          <CandidatiList target={turno} activeId={turno.dipendenteId} onPick={onAssign} />
        </div>

        {altriTurni.length > 0 && (
          <div className="border-t border-gray-100 dark:border-[#2A2D3E] px-4 py-2">
            <div className="text-[10px] font-semibold text-gray-400 dark:text-[#8B8FA8] uppercase tracking-wider mb-1.5">
              Altri turni di oggi · UDS {turno.uds}
            </div>
            <div className="space-y-1">
              {altriTurni.map(at => {
                const atDip = at.dipendenteId ? dipMap.get(at.dipendenteId) : null;
                return (
                  <div key={at.id} className="flex items-center gap-1.5 text-xs">
                    <span className={`w-5 text-center font-bold rounded text-[10px] py-0.5 ${
                      at.fascia === 'M' ? 'bg-emerald-100 text-emerald-700' :
                      at.fascia === 'P' ? 'bg-indigo-100 text-indigo-700' :
                      'bg-amber-100 text-amber-700'
                    }`}>
                      {at.fascia}
                    </span>
                    <span className="flex-1 text-gray-700 dark:text-[#E8EAF0] truncate">{atDip ? atDip.cognome : 'Vuoto'}</span>
                    {at.dipendenteId && (
                      <button
                        onClick={() => apriConversione(at.id)}
                        className="px-1.5 py-0.5 text-[10px] text-amber-700 border border-amber-200 rounded hover:bg-amber-50"
                      >
                        Converti
                      </button>
                    )}
                    <button
                      onClick={() => { swapTurni(turno.id, at.id); onClose(); }}
                      className="px-1.5 py-0.5 text-[10px] text-indigo-600 border border-indigo-200 rounded hover:bg-indigo-50"
                    >
                      Scambia
                    </button>
                    <button
                      onClick={() => setSubSlot(at)}
                      className="px-1.5 py-0.5 text-[10px] text-gray-600 dark:text-[#8B8FA8] border border-gray-200 dark:border-[#2A2D3E] rounded hover:bg-gray-50 dark:hover:bg-[#2A2D3E]"
                    >
                      Cambia
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <div className="px-4 py-3 border-t border-gray-100 dark:border-[#2A2D3E] flex gap-2">
          {turno.dipendenteId && (
            <button onClick={onRemove} className="flex-1 py-1.5 text-xs text-red-600 border border-red-200 rounded-lg hover:bg-red-50">
              Rimuovi
            </button>
          )}
          <button onClick={onSwap} className="flex-1 py-1.5 text-xs text-indigo-600 border border-indigo-200 rounded-lg hover:bg-indigo-50">
            Scambia
          </button>
        </div>
      </motion.div>
    </div>
  );
}
