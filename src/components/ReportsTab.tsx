import { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { ChevronLeft, ChevronRight, Download } from 'lucide-react';
import { useTurni } from '../TurniContext';
import type { Dipendente, TurnoCalendario } from '../types';

const MESI_L = ['Gennaio','Febbraio','Marzo','Aprile','Maggio','Giugno',
                'Luglio','Agosto','Settembre','Ottobre','Novembre','Dicembre'];
const MESI_ABBR = ['Gen','Feb','Mar','Apr','Mag','Giu','Lug','Ago','Set','Ott','Nov','Dic'];

type Vista = 'anno' | 'mese';

function calcStats(
  turniSubset: TurnoCalendario[],
  attivi: Dipendente[],
  mesiCount: number,
) {
  return attivi.map(dip => {
    const miei = turniSubset.filter(t => t.dipendenteId === dip.id);
    const mattine = miei.filter(t => t.fascia === 'M').length;
    const pomeriggi = miei.filter(t => t.fascia === 'P').length;
    const lunghi = miei.filter(t => t.fascia === 'L').length;
    const totale = miei.length;

    const oreLavorate = mattine * 6.5 + pomeriggi * 6.5 + lunghi * 13;
    const lunediMiei = miei.filter(t => new Date(t.data + 'T12:00:00').getDay() === 1);
    const oreRiunioni =
      lunediMiei.filter(t => t.fascia === 'M').length * 0.5 +
      lunediMiei.filter(t => t.fascia === 'P').length * 1.0 +
      lunediMiei.filter(t => t.fascia === 'L').length * 1.0;
    const oreTotali = Math.round((oreLavorate + oreRiunioni) * 10) / 10;

    const domeniche = new Set(miei.filter(t => t.stato === 'domenica').map(t => t.data)).size;
    const sost = miei.filter(t => t.eSostituzione === true).length;
    const feriali = miei.filter(t => t.stato === 'normale').length;
    const festivi = new Set(miei.filter(t => t.stato === 'festivo').map(t => t.data)).size;

    const budgetMensile = dip.oreContratto > 0
      ? Math.round(dip.oreContratto / 52 * 4.33 * 10) / 10
      : null;
    const budgetTotale = budgetMensile !== null
      ? Math.round(budgetMensile * mesiCount * 10) / 10
      : null;
    const surplus = budgetTotale !== null
      ? Math.round((oreTotali - budgetTotale) * 10) / 10
      : null;

    return { dip, mattine, pomeriggi, lunghi, totale, oreLavorate, oreRiunioni, oreTotali, domeniche, sost, feriali, festivi, budgetMensile: budgetTotale, surplus };
  });
}

type Stats = ReturnType<typeof calcStats>;

function exportCSV(stats: Stats, turniSubset: TurnoCalendario[], vistaLabel: string, filenamePart: string) {
  const now = new Date();
  const ts = `${now.getFullYear()}${String(now.getMonth()+1).padStart(2,'0')}${String(now.getDate()).padStart(2,'0')}`;
  const fmt = (n: number) => String(n).replace('.', ',');
  const slotTot = turniSubset.length;
  const slotCop = turniSubset.filter(t => t.dipendenteId).length;
  const slotCrit = turniSubset.filter(t => t.stato === 'critico').length;
  const copertura = slotTot > 0 ? Math.round(slotCop / slotTot * 1000) / 10 : 0;

  const lines = [
    '',
    'Gestione Turni',
    'Turni mensili del servizio',
    `Report Turni — ${vistaLabel}`,
    `Generato il: ${now.toLocaleString('it-IT')}`,
    '',
    'DIPENDENTE;RUOLO;UDS;TURNI M;TURNI P;TURNI L;TOTALE TURNI;ORE LAVORATE;ORE RIUNIONI;ORE TOTALI;BUDGET;SURPLUS/DEFICIT;DOMENICHE;FESTIVI;FERIALI;SOSTITUZIONI',
    ...stats.map(s =>
      [
        `${s.dip.cognome} ${s.dip.nome}`, s.dip.ruolo, s.dip.uds,
        s.mattine, s.pomeriggi, s.lunghi, s.totale,
        fmt(s.oreLavorate), fmt(s.oreRiunioni), fmt(s.oreTotali),
        s.budgetMensile !== null ? fmt(s.budgetMensile) : '',
        s.surplus !== null ? fmt(s.surplus) : '',
        s.domeniche, s.festivi, s.feriali, s.sost,
      ].join(';')
    ),
    '',
    ['TOTALE','','',
      stats.reduce((a,s)=>a+s.mattine,0),
      stats.reduce((a,s)=>a+s.pomeriggi,0),
      stats.reduce((a,s)=>a+s.lunghi,0),
      stats.reduce((a,s)=>a+s.totale,0),
      fmt(Math.round(stats.reduce((a,s)=>a+s.oreLavorate,0)*10)/10),
      '','','','','','','','','',
    ].join(';'),
    '',
    'RIEPILOGO',
    `Slot totali generati:;${slotTot}`,
    `Slot coperti:;${slotCop}`,
    `Slot critici:;${slotCrit}`,
    `Copertura:;${fmt(copertura)}%`,
  ];

  const BOM = '﻿';
  const blob = new Blob([BOM + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const filename = `Report_${filenamePart}_${ts}.csv`;

  if ('showSaveFilePicker' in window) {
    (async () => {
      try {
        const handle = await (window as any).showSaveFilePicker({
          suggestedName: filename,
          types: [{ description: 'CSV', accept: { 'text/csv': ['.csv'] } }],
        });
        const writable = await handle.createWritable();
        await writable.write(blob);
        await writable.close();
      } catch { /* cancelled */ }
    })();
    return;
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename; a.click();
  URL.revokeObjectURL(url);
}

const COLONNE = ['Dipendente','Ruolo','M','P','L','Tot','Ore Lav.','Ore Riu.','Ore Tot.','Budget','Surplus/Deficit','Dom.','Festivi','Feriali','Sost.'];

function TabellaReport({ stats, rowKey }: { stats: Stats; rowKey: string }) {
  return (
    <div className="overflow-auto rounded-xl border border-gray-100 dark:border-[#2A2D3E]">
      <table className="w-full text-xs">
        <thead>
          <tr className="bg-gray-50 dark:bg-[#1E2130]">
            {COLONNE.map(h => (
              <th key={h} className="px-3 py-2 text-left font-semibold text-gray-500 dark:text-[#8B8FA8] whitespace-nowrap border-b border-gray-100 dark:border-[#2A2D3E]">{h}</th>
            ))}
          </tr>
        </thead>
        <motion.tbody key={rowKey} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.2 }}>
          {stats.map((s, idx) => (
            <motion.tr key={s.dip.id}
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: stats.length <= 20 ? idx * 0.03 : 0 }}
              className={`border-b border-gray-50 dark:border-[#2A2D3E] hover:bg-gray-50 dark:hover:bg-[#2A2D3E] ${
                idx % 2 === 0 ? 'bg-white dark:bg-[#0F1117]' : 'bg-white dark:bg-[#1A1D27]'
              }`}>
              <td className="px-3 py-2 font-medium text-gray-900 dark:text-[#E8EAF0] whitespace-nowrap">{s.dip.cognome} {s.dip.nome}</td>
              <td className="px-3 py-2 text-gray-500 dark:text-[#8B8FA8] whitespace-nowrap">{s.dip.ruolo}</td>
              <td className="px-3 py-2 text-center">
                <span className="inline-block min-w-[20px] text-center bg-emerald-100 text-emerald-700 rounded px-1 font-medium">{s.mattine}</span>
              </td>
              <td className="px-3 py-2 text-center">
                <span className="inline-block min-w-[20px] text-center bg-indigo-100 text-indigo-700 rounded px-1 font-medium">{s.pomeriggi}</span>
              </td>
              <td className="px-3 py-2 text-center">
                <span className="inline-block min-w-[20px] text-center bg-amber-100 text-amber-700 rounded px-1 font-medium">{s.lunghi}</span>
              </td>
              <td className="px-3 py-2 text-center font-semibold text-gray-700 dark:text-[#E8EAF0]">{s.totale}</td>
              <td className="px-3 py-2 text-center text-gray-600 dark:text-[#E8EAF0]">{s.oreLavorate}h</td>
              <td className="px-3 py-2 text-center text-gray-600 dark:text-[#E8EAF0]">{s.oreRiunioni}h</td>
              <td className="px-3 py-2 text-center font-medium text-gray-800 dark:text-[#E8EAF0]">{s.oreTotali}h</td>
              <td className="px-3 py-2 text-center text-gray-500 dark:text-[#8B8FA8]">{s.budgetMensile !== null ? `${s.budgetMensile}h` : '—'}</td>
              <td className="px-3 py-2 text-center">
                {s.surplus !== null ? (
                  <span className={`font-medium ${s.surplus >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}`}>
                    {s.surplus >= 0 ? '+' : ''}{s.surplus}h
                  </span>
                ) : <span className="dark:text-[#8B8FA8]">—</span>}
              </td>
              <td className="px-3 py-2 text-center text-gray-600 dark:text-[#E8EAF0]">{s.domeniche}</td>
              <td className="px-3 py-2 text-center text-gray-600 dark:text-[#E8EAF0]">{s.festivi}</td>
              <td className="px-3 py-2 text-center text-gray-600 dark:text-[#E8EAF0]">{s.feriali}</td>
              <td className="px-3 py-2 text-center text-gray-600 dark:text-[#E8EAF0]">{s.sost}</td>
            </motion.tr>
          ))}
        </motion.tbody>
      </table>
    </div>
  );
}

export default function ReportsTab() {
  const { dipendenti, turni, selectedYear, selectedMonth, revision, ultimoSalvataggio } = useTurni();
  const [vista, setVista] = useState<Vista>('mese');
  const [anno, setAnno] = useState(selectedYear);
  const [mese, setMese] = useState(selectedMonth);

  const attivi = dipendenti.filter(d => d.attivo);

  const mesePad = String(mese).padStart(2, '0');
  const prefisso = `${anno}-${mesePad}`;
  const turniMese = useMemo(() => turni.filter(t => t.data.startsWith(prefisso)), [turni, prefisso]);

  // "Totale Anno" aggrega solo i mesi dell'anno in navigazione (anno), non l'intero turni[]
  // che ora può contenere più anni persistiti (vedi generateSchedule in TurniContext).
  const turniAnno = useMemo(() => turni.filter(t => t.data.startsWith(`${anno}-`)), [turni, anno]);

  const mesiConTurni = useMemo(() => {
    const set = new Set<string>();
    turniAnno.forEach(t => set.add(t.data.slice(5, 7)));
    return Array.from(set).sort().map(mm => `${anno}-${Number(mm)}`);
  }, [turniAnno, anno]);

  function navMese(delta: number) {
    let m = mese + delta;
    let y = anno;
    if (m < 1) { m = 12; y -= 1; }
    if (m > 12) { m = 1; y += 1; }
    setMese(m); setAnno(y);
  }

  const statsMese = useMemo(() => calcStats(turniMese, attivi, 1), [turniMese, attivi]);
  const statsAnno = useMemo(() => calcStats(turniAnno, attivi, mesiConTurni.length || 1), [turniAnno, attivi, mesiConTurni]);

  const stats = vista === 'anno' ? statsAnno : statsMese;
  const turniSubset = vista === 'anno' ? turniAnno : turniMese;
  const vistaLabel = vista === 'anno' ? `Totale Anno ${anno}` : `${MESI_L[mese - 1]} ${anno}`;
  const filenamePart = vista === 'anno' ? `TotaleAnno_${anno}` : `${MESI_L[mese - 1]}${anno}`;

  return (
    <div className="p-6 space-y-4">
      <div className="text-xs text-gray-400 dark:text-[#8B8FA8] flex items-center gap-3">
        <span>Ultimo aggiornamento: {ultimoSalvataggio ? new Date(ultimoSalvataggio).toLocaleString('it-IT') : '—'}</span>
        <span>·</span>
        <span>Revisione corrente: Rev {revision}</span>
      </div>
      <div className="flex items-center justify-between flex-wrap gap-3">
        <h2 className="text-lg font-semibold text-gray-900 dark:text-[#E8EAF0]">
          Statistiche Equità — {vistaLabel}
        </h2>
        <div className="flex items-center gap-3">
          <div className="flex rounded-lg overflow-hidden">
            {(['anno', 'mese'] as Vista[]).map(v => (
              <motion.button key={v} onClick={() => setVista(v)}
                whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.97 }} transition={{ duration: 0.15, ease: 'easeOut' }}
                className={`px-3 py-1.5 text-sm font-medium border border-indigo-600 ${
                  vista === v
                    ? 'bg-indigo-600 text-white'
                    : 'bg-transparent text-indigo-600 dark:text-indigo-400'
                }`}>
                {v === 'anno' ? 'Totale Anno' : 'Mese Singolo'}
              </motion.button>
            ))}
          </div>
          <motion.button onClick={() => exportCSV(stats, turniSubset, vistaLabel, filenamePart)}
            whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.97 }} transition={{ type: 'spring', stiffness: 400, damping: 25 }}
            className="flex items-center gap-2 px-3 py-1.5 text-sm border border-gray-200 dark:border-[#2A2D3E] rounded-lg hover:bg-gray-50 dark:hover:bg-[#2A2D3E] text-gray-600 dark:text-[#8B8FA8]">
            <Download size={14} /> Export CSV
          </motion.button>
        </div>
      </div>

      {vista === 'mese' && (
        <div className="flex items-center gap-3">
          <motion.button onClick={() => navMese(-1)} whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.97 }} transition={{ type: 'spring', stiffness: 400, damping: 25 }}
            className="p-1.5 rounded-lg border border-gray-200 dark:border-[#2A2D3E] hover:bg-gray-50 dark:hover:bg-[#2A2D3E] text-gray-600 dark:text-[#8B8FA8]">
            <ChevronLeft size={16} />
          </motion.button>
          <span className="text-sm font-medium text-gray-700 dark:text-[#E8EAF0] min-w-[140px] text-center">
            {MESI_L[mese - 1]} {anno}
          </span>
          <motion.button onClick={() => navMese(1)} whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.97 }} transition={{ type: 'spring', stiffness: 400, damping: 25 }}
            className="p-1.5 rounded-lg border border-gray-200 dark:border-[#2A2D3E] hover:bg-gray-50 dark:hover:bg-[#2A2D3E] text-gray-600 dark:text-[#8B8FA8]">
            <ChevronRight size={16} />
          </motion.button>
        </div>
      )}

      {vista === 'anno' && (
        <p className="text-xs text-gray-400 dark:text-[#8B8FA8]">
          {mesiConTurni.length > 0
            ? <>Dati aggregati da: {mesiConTurni.map(k => MESI_ABBR[Number(k.split('-')[1]) - 1]).join(', ')} {anno} ({mesiConTurni.length} {mesiConTurni.length === 1 ? 'mese generato' : 'mesi generati'})</>
            : `Nessun mese generato per il ${anno}.`
          }
        </p>
      )}

      <TabellaReport stats={stats} rowKey={`${vista}-${anno}-${mese}`} />

      <p className="text-xs text-gray-400 dark:text-[#8B8FA8]">
        Ore turni: M=6.5h · P=6.5h · L=13h. Extra lunedì: M+0.5h · P+1.0h · L+1.0h.
        Budget mensile = ore/sett ÷ 52 × 4.33{vista === 'anno' ? ` × ${mesiConTurni.length || 1} mesi` : ''}.
      </p>
    </div>
  );
}
