import { useState } from 'react';
import { motion } from 'motion/react';
import { Download, Upload, RotateCcw, FlaskConical, BookOpen } from 'lucide-react';
import { useTurni, isElectron } from '../TurniContext';
import { generateManualePDF } from '../utils/generateManuale';
import { Dialog } from './ui/Dialog';
import { useDialog } from '../hooks/useDialog';
import { useToast } from '../hooks/useToast';

export default function SettingsTab() {
  const { impostazioni, updateImpostazioni, exportBackup, importBackup, resetAllData, seminaDatiTest,
          turni, dipendenti, selectedMonth, selectedYear } = useTurni();
  const dialog = useDialog();
  const toast = useToast();
  const [importJson, setImportJson] = useState('');
  const [importError, setImportError] = useState('');
  const [importOk, setImportOk] = useState(false);

  const pesi = impostazioni.pesi;

  function setPeso(k: keyof typeof pesi, v: number) {
    updateImpostazioni({ ...impostazioni, pesi: { ...pesi, [k]: v } });
  }

  function setTetto(v: number) {
    updateImpostazioni({ ...impostazioni, tettoBancaOreDefault: v });
  }

  async function handleExport() {
    const json = exportBackup();
    if (isElectron) {
      await window.electronAPI!.exportBackup(json);
    } else {
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = `backup_turni_${new Date().toISOString().slice(0,10)}.json`; a.click();
      URL.revokeObjectURL(url);
    }
    toast.success('File salvato correttamente.', 'Backup esportato');
  }

  function eseguiImport(json: string) {
    const ok = importBackup(json);
    if (ok) { setImportOk(true); setImportJson(''); }
    else setImportError('JSON non valido o struttura non riconosciuta.');
  }

  function handleImport() {
    setImportError(''); setImportOk(false);
    if (!importJson.trim()) return;
    dialog.conferma(
      'Importa backup',
      "L'import sovrascriverà TUTTI i dati attuali con quelli del backup. Assicurati di importare il file corretto.",
      () => eseguiImport(importJson),
      { tipo: 'warning', labelConferma: 'Importa e sovrascrivi' },
    );
  }

  async function handleImportFile() {
    setImportError(''); setImportOk(false);
    const json = await window.electronAPI!.importBackup();
    if (!json) return;
    dialog.conferma(
      'Importa backup',
      "L'import sovrascriverà TUTTI i dati attuali con quelli del backup. Assicurati di importare il file corretto.",
      () => eseguiImport(json),
      { tipo: 'warning', labelConferma: 'Importa e sovrascrivi' },
    );
  }

  function handleReset() {
    dialog.conferma(
      'Reset totale dati',
      "Stai per cancellare TUTTI i dati dell'applicazione: dipendenti, turni, indisponibilità e impostazioni.\nL'elenco del personale tornerà vuoto.\nQuesta operazione non è reversibile.",
      resetAllData,
      { tipo: 'danger', varianteConferma: 'danger', labelConferma: 'Reset completo' },
    );
  }

  return (
    <div className="p-6 space-y-8 max-w-2xl">
      <Dialog isOpen={dialog.isOpen} config={dialog.config} onClose={dialog.chiudiDialog} />
      <h2 className="text-lg font-semibold text-gray-900 dark:text-[#E8EAF0]">Impostazioni</h2>

      {/* Pesi algoritmo */}
      <section className="space-y-4">
        <h3 className="text-sm font-semibold text-gray-700 dark:text-[#E8EAF0] border-b border-gray-100 dark:border-[#2A2D3E] pb-2">Pesi Algoritmo</h3>
        <p className="text-xs text-gray-400 dark:text-[#8B8FA8]">Modificano il punteggio nella Fase 3 (giorni feriali). Score più basso = candidato preferito.</p>
        {([
          { key: 'squilibrioMP' as const,     label: 'Squilibrio Mattina/Pomeriggio', desc: "Penalizza chi ha troppi M o P rispetto all'altro" },
          { key: 'rotazioneColleghi' as const, label: 'Rotazione Colleghi',            desc: 'Penalizza chi lavora spesso con gli stessi colleghi' },
          { key: 'turniTotaliMese' as const,   label: 'Turni Totali Mese',             desc: 'Penalizza chi ha già più turni nel mese' },
        ]).map(({ key, label, desc }) => (
          <div key={key} className="flex items-center gap-4">
            <div className="flex-1">
              <div className="text-sm font-medium text-gray-800 dark:text-[#E8EAF0]">{label}</div>
              <div className="text-xs text-gray-400 dark:text-[#8B8FA8]">{desc}</div>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="range" min={0} max={50} value={pesi[key]}
                onChange={e => setPeso(key, Number(e.target.value))}
                className="w-28 accent-indigo-600"
              />
              <span className="text-sm font-mono font-semibold text-indigo-600 w-8 text-right">{pesi[key]}</span>
            </div>
          </div>
        ))}
      </section>

      {/* Tetto banca ore */}
      <section className="space-y-3">
        <h3 className="text-sm font-semibold text-gray-700 dark:text-[#E8EAF0] border-b border-gray-100 dark:border-[#2A2D3E] pb-2">Tetto Banca Ore Default</h3>
        <div className="flex items-center gap-4">
          <p className="text-xs text-gray-400 dark:text-[#8B8FA8] flex-1">Applicato ai nuovi dipendenti creati.</p>
          <input
            type="number" min={0} max={500} value={impostazioni.tettoBancaOreDefault}
            onChange={e => setTetto(Number(e.target.value))}
            className="w-24 text-sm border border-gray-200 dark:border-[#2A2D3E] dark:bg-[#0F1117] dark:text-[#E8EAF0] rounded-lg px-3 py-2 focus:outline-none focus:ring-1 focus:ring-indigo-300"
          />
          <span className="text-sm text-gray-500 dark:text-[#8B8FA8]">ore</span>
        </div>
      </section>

      {/* Backup / Restore */}
      <section className="space-y-4">
        <h3 className="text-sm font-semibold text-gray-700 dark:text-[#E8EAF0] border-b border-gray-100 dark:border-[#2A2D3E] pb-2">Backup e Ripristino</h3>
        <div className="flex gap-3 flex-wrap">
          <motion.button onClick={handleExport} whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.97 }} transition={{ type: 'spring', stiffness: 400, damping: 25 }}
            className="flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white text-sm font-medium rounded-lg hover:bg-indigo-700">
            <Download size={15} /> Export Backup JSON
          </motion.button>
          <motion.button onClick={() => generateManualePDF(turni, dipendenti, selectedMonth, selectedYear)} whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.97 }} transition={{ type: 'spring', stiffness: 400, damping: 25 }}
            className="flex items-center gap-2 px-4 py-2 border border-indigo-200 text-indigo-700 text-sm font-medium rounded-lg hover:bg-indigo-50">
            <BookOpen size={15} /> Scarica Manuale PDF
          </motion.button>
        </div>
        {isElectron && (
          <motion.button onClick={handleImportFile} whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.97 }} transition={{ type: 'spring', stiffness: 400, damping: 25 }}
            className="flex items-center gap-2 px-4 py-2 border border-gray-200 dark:border-[#2A2D3E] dark:text-[#E8EAF0] dark:hover:bg-[#2A2D3E] text-gray-700 text-sm font-medium rounded-lg hover:bg-gray-50">
            <Upload size={15} /> Importa Backup da File
          </motion.button>
        )}
        <div className="space-y-2">
          <label className="text-xs text-gray-500 dark:text-[#8B8FA8] block">Import Backup (incolla JSON)</label>
          <textarea
            value={importJson} onChange={e => setImportJson(e.target.value)}
            placeholder='{"dipendenti": [...], "turni": [...], ...}'
            rows={4}
            className="w-full text-xs border border-gray-200 dark:border-[#2A2D3E] dark:bg-[#0F1117] dark:text-[#E8EAF0] dark:placeholder-[#8B8FA8] rounded-lg px-3 py-2 font-mono focus:outline-none focus:ring-1 focus:ring-indigo-300 resize-none"
          />
          {importError && <p className="text-xs text-red-600">{importError}</p>}
          {importOk && <p className="text-xs text-emerald-600">Backup importato con successo.</p>}
          <motion.button onClick={handleImport} disabled={!importJson.trim()} whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.97 }} transition={{ type: 'spring', stiffness: 400, damping: 25 }}
            className="flex items-center gap-2 px-4 py-2 border border-gray-200 dark:border-[#2A2D3E] dark:text-[#E8EAF0] dark:hover:bg-[#2A2D3E] text-gray-700 text-sm font-medium rounded-lg hover:bg-gray-50 disabled:opacity-40">
            <Upload size={15} /> Importa e Sovrascrivi
          </motion.button>
        </div>
      </section>

      {/* Azioni avanzate */}
      <section className="space-y-3">
        <h3 className="text-sm font-semibold text-gray-700 dark:text-[#E8EAF0] border-b border-gray-100 dark:border-[#2A2D3E] pb-2">Azioni Avanzate</h3>
        <div className="flex gap-3">
          <motion.button onClick={seminaDatiTest} whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.97 }} transition={{ type: 'spring', stiffness: 400, damping: 25 }}
            className="flex items-center gap-2 px-4 py-2 border border-gray-200 dark:border-[#2A2D3E] text-gray-600 dark:text-[#8B8FA8] dark:hover:bg-[#2A2D3E] text-sm font-medium rounded-lg hover:bg-gray-50">
            <FlaskConical size={15} /> Semina Dati Test
          </motion.button>
          <motion.button onClick={handleReset} whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.95 }} transition={{ type: 'spring', stiffness: 400, damping: 25 }}
            className="flex items-center gap-2 px-4 py-2 border border-red-200 text-red-600 text-sm font-medium rounded-lg hover:bg-red-50">
            <RotateCcw size={15} /> Reset Totale Dati
          </motion.button>
        </div>
        <p className="text-xs text-gray-400 dark:text-[#8B8FA8]">
          Reset totale: cancella tutto e ripristina i dati iniziali (nessun dipendente).
        </p>
      </section>
    </div>
  );
}
