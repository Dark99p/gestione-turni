import { useState, useEffect, useRef } from 'react';
import { motion } from 'motion/react';
import { Play, UserPlus, ShieldCheck, Download, Loader2, AlertTriangle, Users, CalendarCheck, XCircle, Sun, Moon, Clock } from 'lucide-react';
import { useTurni } from '../TurniContext';
import { getFestiviNomi, getGiorniRiunione } from '../initialData';
import { Dialog } from './ui/Dialog';
import { useDialog } from '../hooks/useDialog';
import { useToast } from '../hooks/useToast';

const MESI = ['Gennaio','Febbraio','Marzo','Aprile','Maggio','Giugno',
               'Luglio','Agosto','Settembre','Ottobre','Novembre','Dicembre'];

const kpiContainerVariants = {
  hidden: { opacity: 0 },
  visible: { opacity: 1, transition: { staggerChildren: 0.08 } },
};
const kpiCardVariants = {
  hidden: { opacity: 0, y: 20 },
  visible: { opacity: 1, y: 0, transition: { type: 'spring' as const, stiffness: 300, damping: 25 } },
};

function useCountUp(target: number, duration = 650) {
  const [val, setVal] = useState(0);
  const valRef = useRef(0);
  useEffect(() => {
    const from = valRef.current;
    const start = performance.now();
    let rafId: number;
    const step = (now: number) => {
      const t = Math.min((now - start) / duration, 1);
      const eased = 1 - Math.pow(1 - t, 3);
      const cur = Math.round(from + (target - from) * eased);
      valRef.current = cur;
      setVal(cur);
      if (t < 1) rafId = requestAnimationFrame(step);
    };
    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [target, duration]);
  return val;
}

export default function DashboardTab() {
  const {
    dipendenti, turni, indisponibilita, auditLogs,
    selectedYear, selectedMonth, isGenerating,
    generateSchedule, updateTurnoAssegnamento, exportBackup,
  } = useTurni();

  const dialog = useDialog();
  const toast = useToast();

  function verifyIntegrity() {
    const dipIds = new Set(dipendenti.map(d => d.id));
    const errors = [
      ...dipendenti.filter(d => !d.nome.trim() || !d.cognome.trim())
        .map(d => `Dipendente senza nome/cognome: ${d.id}`),
      ...turni.filter(t => t.dipendenteId && !dipIds.has(t.dipendenteId))
        .map(t => `Turno ${t.data} ${t.fascia} UDS${t.uds}: dipendenteId "${t.dipendenteId}" non trovato`),
      ...indisponibilita.filter(i => !dipIds.has(i.dipendenteId))
        .map(i => `Indisponibilità orfana ${i.data}: dipendente "${i.dipendenteId}" non trovato`),
    ];
    if (errors.length === 0) {
      dialog.successo('✓ Dati consistenti', 'Tutti i dati sono integri. Nessun problema rilevato.');
    } else {
      dialog.mostraDialog({
        tipo: 'danger',
        titolo: 'Problemi rilevati',
        messaggio: (
          <ul className="list-disc list-inside space-y-0.5">
            {errors.map((e, i) => <li key={i}>{e}</li>)}
          </ul>
        ),
        pulsanti: [{ label: 'Chiudi', variante: 'secondary', onClick: dialog.chiudiDialog }],
      });
    }
  }

  async function backupDati() {
    const json = exportBackup();
    const filename = `backup_turni_${new Date().toISOString().slice(0, 10)}.json`;
    if (window.electronAPI?.exportBackup) {
      await window.electronAPI.exportBackup(json);
    } else if ('showSaveFilePicker' in window) {
      try {
        const handle = await (window as Window & { showSaveFilePicker: Function }).showSaveFilePicker({
          suggestedName: filename,
          types: [{ description: 'JSON', accept: { 'application/json': ['.json'] } }],
        });
        const writable = await handle.createWritable();
        await writable.write(json);
        await writable.close();
      } catch { return; /* user cancelled */ }
    } else {
      const a = document.createElement('a');
      a.href = 'data:application/json,' + encodeURIComponent(json);
      a.download = filename;
      a.click();
    }
    toast.success('File salvato correttamente.', 'Backup esportato');
  }

  // Toast di completamento generazione, indipendente da quello in CalendarTab
  // (solo uno dei due componenti è montato alla volta, essendo tab esclusive).
  const eraGenerando = useRef(isGenerating);
  useEffect(() => {
    if (eraGenerando.current && !isGenerating) {
      const critici2 = turni.filter(t => t.data.startsWith(`${selectedYear}-${String(selectedMonth).padStart(2, '0')}`) && t.stato === 'critico').length;
      const totali2 = turni.filter(t => t.data.startsWith(`${selectedYear}-${String(selectedMonth).padStart(2, '0')}`)).length;
      toast.success(`${MESI[selectedMonth - 1]} ${selectedYear} — ${totali2} slot, ${critici2} critici`, 'Turni generati');
    }
    eraGenerando.current = isGenerating;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isGenerating]);

  const dipMap = new Map(dipendenti.map(d => [d.id, d]));

  const _oggi = new Date();
  const oggiStr = `${_oggi.getFullYear()}-${String(_oggi.getMonth()+1).padStart(2,'0')}-${String(_oggi.getDate()).padStart(2,'0')}`;
  const oggiDow = _oggi.getDay();
  const festNomiMap = getFestiviNomi(_oggi.getFullYear());
  const oggiNomeFestivo = festNomiMap.get(oggiStr);
  const oggiLabel = _oggi.toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const turniOggi = turni.filter(t => t.data === oggiStr);
  const isOggiRiunione = getGiorniRiunione(
    _oggi.getMonth() + 1, _oggi.getFullYear(), new Set(festNomiMap.keys())
  ).has(oggiStr);

  // turni[] persiste più mesi (vedi generateSchedule in TurniContext): le KPI vanno
  // scoped al mese in visualizzazione, altrimenti mischiano dati di mesi diversi.
  const prefissoMese = `${selectedYear}-${String(selectedMonth).padStart(2, '0')}`;
  const turniMese = turni.filter(t => t.data.startsWith(prefissoMese));
  const attivi = dipendenti.filter(d => d.attivo).length;
  const totaleSlot = turniMese.length;
  const slotCoperti = turniMese.filter(t => t.dipendenteId !== null).length;
  const copertura = totaleSlot > 0 ? Math.round((slotCoperti / totaleSlot) * 100) : 0;
  const critici = turniMese.filter(t => t.stato === 'critico');
  const sostituzioniMese = turniMese.filter(t => t.eSostituzione === true).length;

  return (
    <div className="p-6 space-y-6">
      <Dialog isOpen={dialog.isOpen} config={dialog.config} onClose={dialog.chiudiDialog} />
      {/* Intestazione */}
      <div>
        <h1 className="text-2xl font-bold text-gray-900 dark:text-[#E8EAF0] tracking-tight">Pannello di Controllo</h1>
        <p className="text-sm text-gray-500 dark:text-[#8B8FA8] mt-1">{MESI[selectedMonth - 1]} {selectedYear}</p>
      </div>

      {/* KPI cards */}
      <motion.div
        className="grid grid-cols-3 gap-4"
        variants={kpiContainerVariants}
        initial="hidden"
        animate="visible"
      >
        <motion.div variants={kpiCardVariants} whileHover={{ y: -3 }}>
          <KpiCard
            icon={<Users size={20} className="text-indigo-600" />}
            label="Personale Attivo"
            value={String(attivi)}
            sub={`di ${dipendenti.length} totali`}
            color="indigo"
          />
        </motion.div>
        <motion.div variants={kpiCardVariants} whileHover={{ y: -3 }}>
          <KpiCard
            icon={<CalendarCheck size={20} className="text-emerald-600" />}
            label="Copertura Turni"
            value={`${copertura}%`}
            sub={`${slotCoperti}/${totaleSlot} slot`}
            color={copertura >= 90 ? 'emerald' : 'amber'}
            progress={copertura}
          />
        </motion.div>
        <motion.div variants={kpiCardVariants} whileHover={{ y: -3 }}>
          <KpiCard
            icon={<XCircle size={20} className="text-red-500" />}
            label="Turni Critici"
            value={String(critici.length)}
            sub="da coprire"
            color={critici.length > 0 ? 'red' : 'emerald'}
          />
        </motion.div>
      </motion.div>

      {/* Turni di Oggi */}
      <div>
        <h2 className="text-sm font-semibold text-gray-700 dark:text-[#E8EAF0] mb-3">
          Turni di Oggi — {oggiLabel.charAt(0).toUpperCase() + oggiLabel.slice(1)}
        </h2>
        {(oggiDow === 0 || oggiNomeFestivo) && (
          <div className="mb-3 px-3 py-2 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-700 font-medium">
            📅 Oggi è {oggiNomeFestivo ?? 'domenica'}
          </div>
        )}
        {isOggiRiunione && (
          <div className="mb-3 px-3 py-2 bg-purple-50 border border-purple-200 rounded-lg">
            <div className="text-xs text-purple-700 font-medium">📋 Oggi c'è la riunione settimanale — 13:00/15:00</div>
            <div className="text-[10px] text-purple-500 mt-0.5">Straordinari automatici per chi è in turno</div>
          </div>
        )}
        {turniOggi.length === 0 ? (
          <p className="text-sm text-gray-400 dark:text-[#8B8FA8]">Nessun turno generato per oggi.</p>
        ) : (
          <div className="grid grid-cols-2 gap-4">
            {(['1','2'] as const).map(uds => (
              <div key={uds}>
                <div className="text-xs font-semibold text-gray-500 dark:text-[#8B8FA8] mb-2 uppercase tracking-wide">UDS {uds}</div>
                <div className="space-y-2">
                  {(['M','P','L'] as const).map(fascia => {
                    const slots = turniOggi.filter(t => t.uds === uds && t.fascia === fascia);
                    if (fascia === 'L' && !slots.some(t => t.dipendenteId !== null)) return null;
                    const Icon = fascia === 'M' ? Sun : fascia === 'P' ? Moon : Clock;
                    const label = fascia === 'M' ? 'Mattina 07:30–14:00' : fascia === 'P' ? 'Pomeriggio 14:00–20:30' : 'Lunga 07:30–20:30';
                    const cls = fascia === 'M'
                      ? 'bg-emerald-50 border-emerald-200 dark:bg-emerald-900/20 dark:border-emerald-700'
                      : fascia === 'P'
                      ? 'bg-indigo-50 border-indigo-200 dark:bg-indigo-900/20 dark:border-indigo-700'
                      : 'bg-amber-50 border-amber-200 dark:bg-amber-900/20 dark:border-amber-700';
                    const iconCls = fascia === 'M' ? 'text-emerald-600' : fascia === 'P' ? 'text-indigo-600' : 'text-amber-600';
                    return (
                      <div key={fascia} className={`p-2.5 rounded-lg border ${cls}`}>
                        <div className={`flex items-center gap-1.5 text-xs font-semibold mb-1.5 ${iconCls}`}>
                          <Icon size={12} />
                          {label}
                        </div>
                        {slots.length === 0 || slots.every(t => t.dipendenteId === null) ? (
                          <div className="text-xs text-red-500 font-medium">⚠ Da coprire</div>
                        ) : (
                          <div className="space-y-0.5">
                            {slots.map(t => (
                              <div key={t.id} className="text-xs text-gray-700 dark:text-[#E8EAF0]">
                                {t.dipendenteId
                                  ? (() => { const dip = dipMap.get(t.dipendenteId!); return dip ? `${dip.cognome} ${dip.nome[0]}.` : '?'; })()
                                  : <span className="text-red-500">⚠ Da coprire</span>
                                }
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Quick actions */}
      <div>
        <h2 className="text-xs font-semibold text-gray-400 dark:text-[#8B8FA8] uppercase tracking-widest mb-3">Azioni Rapide</h2>
        <div className="flex gap-3 flex-wrap">
          <motion.button
            onClick={() => { toast.info(`Elaborazione turni ${MESI[selectedMonth - 1]} ${selectedYear}`, 'Generazione in corso...'); generateSchedule(); }}
            disabled={isGenerating}
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.97 }}
            transition={{ type: 'spring', stiffness: 400, damping: 25 }}
            className={`flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white text-sm font-semibold rounded-lg hover:bg-indigo-700 disabled:opacity-60 transition-colors${isGenerating ? ' btn-generating' : ''}`}
          >
            {isGenerating
              ? <Loader2 size={16} className="animate-spin" />
              : <Play size={16} />}
            {isGenerating ? 'Generazione...' : 'Genera Turni'}
          </motion.button>
          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.97 }}
            transition={{ type: 'spring', stiffness: 400, damping: 25 }}
            className="flex items-center gap-2 px-4 py-2 bg-white dark:bg-[#1E2130] border border-gray-200 dark:border-[#2A2D3E] text-gray-700 dark:text-[#E8EAF0] text-sm font-medium rounded-lg hover:bg-gray-50 dark:hover:bg-[#2A2D3E] transition-colors"
          >
            <UserPlus size={16} />
            Aggiungi Dipendente
          </motion.button>
          <motion.button
            onClick={verifyIntegrity}
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.97 }}
            transition={{ type: 'spring', stiffness: 400, damping: 25 }}
            className="flex items-center gap-2 px-4 py-2 bg-white dark:bg-[#1E2130] border border-gray-200 dark:border-[#2A2D3E] text-gray-700 dark:text-[#E8EAF0] text-sm font-medium rounded-lg hover:bg-gray-50 dark:hover:bg-[#2A2D3E] transition-colors"
          >
            <ShieldCheck size={16} />
            Verifica Integrità
          </motion.button>
          <motion.button
            onClick={backupDati}
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.97 }}
            transition={{ type: 'spring', stiffness: 400, damping: 25 }}
            className="flex items-center gap-2 px-4 py-2 bg-white dark:bg-[#1E2130] border border-gray-200 dark:border-[#2A2D3E] text-gray-700 dark:text-[#E8EAF0] text-sm font-medium rounded-lg hover:bg-gray-50 dark:hover:bg-[#2A2D3E] transition-colors"
          >
            <Download size={16} />
            Backup Dati
          </motion.button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-6">
        {/* Turni critici */}
        <div>
          <h2 className="text-xs font-semibold text-gray-400 dark:text-[#8B8FA8] uppercase tracking-widest mb-3 flex items-center gap-2">
            <AlertTriangle size={12} className="text-red-500" />
            Turni Critici da Coprire
          </h2>
          {sostituzioniMese > 0 && (
            <p className="text-xs text-purple-600 dark:text-purple-400 font-medium mb-2">
              Sostituzioni questo mese: {sostituzioniMese}
            </p>
          )}
          {critici.length === 0 ? (
            <p className="text-sm text-gray-400 dark:text-[#8B8FA8]">Nessun turno critico.</p>
          ) : (
            <div className="space-y-2 max-h-64 overflow-y-auto">
              {critici.slice(0, 20).map((t, i) => (
                <motion.div
                  key={t.id}
                  initial={{ opacity: 0, x: -15 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: i * 0.04 }}
                  className="flex items-center justify-between p-2 bg-red-50 border border-red-100 rounded-lg">
                  <div className="text-xs">
                    <span className="font-medium text-gray-800 dark:text-[#E8EAF0]">
                      {new Date(t.data + 'T12:00:00').toLocaleDateString('it-IT', { weekday: 'short', day: 'numeric', month: 'short' })}
                    </span>
                    <span className="mx-2 text-gray-400 dark:text-[#8B8FA8]">·</span>
                    <span className={`font-semibold ${t.fascia === 'M' ? 'text-emerald-700' : t.fascia === 'P' ? 'text-indigo-700' : 'text-amber-700'}`}>
                      {t.fascia === 'M' ? 'Mattina' : t.fascia === 'P' ? 'Pomeriggio' : 'Lunga'}
                    </span>
                    <span className="mx-2 text-gray-400 dark:text-[#8B8FA8]">·</span>
                    <span className="text-gray-500 dark:text-[#8B8FA8]">UDS {t.uds}</span>
                  </div>
                  <select
                    className="text-xs border border-gray-200 dark:border-[#2A2D3E] rounded px-2 py-1 bg-white dark:bg-[#1E2130] dark:text-[#E8EAF0]"
                    defaultValue=""
                    onChange={e => { if (e.target.value) updateTurnoAssegnamento(t.id, e.target.value); }}
                  >
                    <option value="">Assegna...</option>
                    {dipendenti.filter(d => d.attivo && !turni.some(o =>
                      o.data === t.data && o.uds === t.uds && o.fascia === t.fascia && o.id !== t.id && o.dipendenteId === d.id,
                    )).map(d => (
                      <option key={d.id} value={d.id}>{d.cognome} {d.nome}</option>
                    ))}
                  </select>
                </motion.div>
              ))}
              {critici.length > 20 && (
                <p className="text-xs text-gray-400 dark:text-[#8B8FA8] text-center">+{critici.length - 20} altri</p>
              )}
            </div>
          )}
        </div>

        {/* Feed audit log */}
        <div>
          <h2 className="text-xs font-semibold text-gray-400 dark:text-[#8B8FA8] uppercase tracking-widest mb-3">Registro Operazioni Recenti</h2>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.2 }}
            className="space-y-1 max-h-64 overflow-y-auto"
          >
            {auditLogs.length === 0 && <p className="text-sm text-gray-400 dark:text-[#8B8FA8]">Nessuna operazione.</p>}
            {auditLogs.slice(0, 10).map(log => (
              <div key={log.id} className="flex items-start gap-2 py-1.5 border-b border-gray-50 dark:border-[#2A2D3E] text-xs">
                <span className="text-gray-400 dark:text-[#8B8FA8] shrink-0">
                  {new Date(log.timestamp).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })}
                </span>
                <span className="text-gray-700 dark:text-[#E8EAF0]">{log.azione}</span>
                {log.dettagli && <span className="text-gray-400 dark:text-[#8B8FA8] truncate">{log.dettagli}</span>}
              </div>
            ))}
          </motion.div>
        </div>
      </div>
    </div>
  );
}

interface KpiCardProps {
  icon: React.ReactNode;
  label: string;
  value: string;
  sub: string;
  color: 'indigo' | 'emerald' | 'amber' | 'red';
  progress?: number;
}

function KpiCard({ icon, label, value, sub, color, progress }: KpiCardProps) {
  const bg  = { indigo: 'bg-indigo-50',  emerald: 'bg-emerald-50',  amber: 'bg-amber-50',  red: 'bg-red-50'  }[color];
  const bar = { indigo: 'bg-indigo-500', emerald: 'bg-emerald-500', amber: 'bg-amber-500', red: 'bg-red-500' }[color];

  const match = value.match(/^(\d+)(%?)$/);
  const numTarget = match ? parseInt(match[1]) : null;
  const suffix = match?.[2] ?? '';
  const counted = useCountUp(numTarget ?? 0);
  const displayValue = numTarget !== null ? `${counted}${suffix}` : value;

  return (
    <div className="bg-white dark:bg-[#1E2130] border border-gray-100 dark:border-[#2A2D3E] rounded-xl p-4 shadow-sm">
      <div className={`w-10 h-10 ${bg} rounded-xl flex items-center justify-center mb-3`}>{icon}</div>
      <div className="text-4xl font-black text-gray-900 dark:text-[#E8EAF0] tabular-nums">{displayValue}</div>
      <div className="text-xs font-semibold text-gray-600 dark:text-[#8B8FA8] mt-1">{label}</div>
      <div className="text-xs text-gray-400 dark:text-[#8B8FA8] mt-0.5">{sub}</div>
      {progress !== undefined && (
        <div className="mt-2.5 h-1.5 bg-gray-100 dark:bg-[#2A2D3E] rounded-full overflow-hidden">
          <div className={`h-full ${bar} rounded-full transition-all duration-700`} style={{ width: `${progress}%` }} />
        </div>
      )}
    </div>
  );
}
