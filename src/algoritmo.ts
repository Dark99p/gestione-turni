import type {
  Dipendente, TurnoCalendario, Indisponibilita,
  IncompatibilitaPersonale, PesiAlgoritmo, FasciaTurno,
  StatoTurno,
} from './types';
import { getFestiviPerAnno } from './initialData';

// ─── helpers interni ────────────────────────────────────────────────────────

function getGiorniMese(anno: number, mese: number): string[] {
  const giorni: string[] = [];
  const totale = new Date(anno, mese, 0).getDate();
  for (let g = 1; g <= totale; g++) {
    const mm = String(mese).padStart(2, '0');
    const dd = String(g).padStart(2, '0');
    giorni.push(`${anno}-${mm}-${dd}`);
  }
  return giorni;
}

function isDomenica(data: string): boolean {
  return new Date(data + 'T12:00:00').getDay() === 0;
}

function budgetSettimanale(dip: Dipendente): number {
  if (dip.ruolo === 'Coordinatore') return 3;
  return Math.floor(dip.oreContratto / 6.5);
}

function getSettimanaKey(data: string): string {
  const d = new Date(data + 'T12:00:00');
  const day = d.getDay() === 0 ? 7 : d.getDay();
  const lunedi = new Date(d);
  lunedi.setDate(d.getDate() - (day - 1));
  return lunedi.toISOString().slice(0, 10);
}

function calcolaTurniInSettimana(
  dipId: string,
  data: string,
  slots: SlotInterno[],
): number {
  const sett = getSettimanaKey(data);
  return slots
    .filter(s => !s.skip && s.assegnatoId === dipId && getSettimanaKey(s.data) === sett)
    .reduce((acc, s) => acc + (s.fascia === 'L' ? 2 : 1), 0);
}

function calcolaGiorniConsecutivi(
  dipId: string,
  data: string,
  slots: SlotInterno[],
): number {
  let count = 0;
  const d = new Date(data + 'T12:00:00');
  for (let i = 1; i <= 8; i++) {
    const prev = new Date(d);
    prev.setDate(d.getDate() - i);
    const prevStr = prev.toISOString().slice(0, 10);
    if (slots.some(s => !s.skip && s.data === prevStr && s.assegnatoId === dipId)) {
      count++;
    } else {
      break;
    }
  }
  return count;
}

function haIncompatibilitaOraria11h(
  dipId: string,
  data: string,
  fascia: FasciaTurno,
  slots: SlotInterno[],
): boolean {
  const d = new Date(data + 'T12:00:00');
  const ieri = new Date(d); ieri.setDate(d.getDate() - 1);
  const domani = new Date(d); domani.setDate(d.getDate() + 1);
  const ieriStr = ieri.toISOString().slice(0, 10);
  const domaniStr = domani.toISOString().slice(0, 10);

  // M o L oggi: ieri P o L → riposo < 11h (20:00 → 07:00)
  if (fascia === 'M' || fascia === 'L') {
    if (slots.some(s => !s.skip && s.data === ieriStr && s.assegnatoId === dipId && (s.fascia === 'P' || s.fascia === 'L'))) return true;
  }
  // P o L oggi: domani M o L → riposo < 11h (20:00 → 07:00)
  if (fascia === 'P' || fascia === 'L') {
    if (slots.some(s => !s.skip && s.data === domaniStr && s.assegnatoId === dipId && (s.fascia === 'M' || s.fascia === 'L'))) return true;
  }
  return false;
}

// ─── struttura interna slot ──────────────────────────────────────────────────

interface SlotInterno {
  id: string;
  data: string;
  fascia: FasciaTurno;
  uds: '1' | '2';
  assegnatoId: string | null;
  tipo: 'feriale' | 'domenica' | 'festivo';
  skip: boolean;
}

// ─── generateTurni ───────────────────────────────────────────────────────────

export function generateTurni(
  anno: number,
  mese: number,
  dipendenti: Dipendente[],
  indisponibilita: Indisponibilita[],
  incompatibilita: IncompatibilitaPersonale[],
  pesi: PesiAlgoritmo,
): TurnoCalendario[] {
  const festivi = getFestiviPerAnno(anno);
  const giorni = getGiorniMese(anno, mese);
  const activeDip = dipendenti.filter(d => d.attivo);

  // ── Fase 0: preparazione ──────────────────────────────────────────────────

  const indisponibilitaMappa = new Map<string, Set<string>>();
  for (const ind of indisponibilita) {
    if (!indisponibilitaMappa.has(ind.dipendenteId)) indisponibilitaMappa.set(ind.dipendenteId, new Set());
    indisponibilitaMappa.get(ind.dipendenteId)!.add(ind.data);
  }

  const incompatibiliSet = new Set<string>();
  for (const inc of incompatibilita) {
    incompatibiliSet.add(`${inc.dipendenteAId}_${inc.dipendenteBId}`);
    incompatibiliSet.add(`${inc.dipendenteBId}_${inc.dipendenteAId}`);
  }

  const countDomeniche = new Map<string, number>();
  const countFestivi   = new Map<string, number>();
  const countLunghe    = new Map<string, number>();
  const countTotali    = new Map<string, number>();
  const countMattine   = new Map<string, number>();
  const countPomeriggi = new Map<string, number>();
  const coppieInsieme  = new Map<string, number>();
  for (const d of activeDip) {
    countDomeniche.set(d.id, 0);
    countFestivi.set(d.id, 0);
    countLunghe.set(d.id, 0);
    countTotali.set(d.id, 0);
    countMattine.set(d.id, 0);
    countPomeriggi.set(d.id, 0);
  }

  const tuttiSlot: SlotInterno[] = [];
  let slotIdx = 0;

  // Crea solo slot base 2M + 2P per UDS — nessuno slot L in Fase 0
  for (const data of giorni) {
    const efest = festivi.has(data);
    const tipo: 'feriale' | 'domenica' | 'festivo' = efest ? 'festivo' : isDomenica(data) ? 'domenica' : 'feriale';
    for (const uds of ['1', '2'] as const) {
      tuttiSlot.push(
        { id: `slot_${slotIdx++}`, data, fascia: 'M', uds, assegnatoId: null, tipo, skip: false },
        { id: `slot_${slotIdx++}`, data, fascia: 'M', uds, assegnatoId: null, tipo, skip: false },
        { id: `slot_${slotIdx++}`, data, fascia: 'P', uds, assegnatoId: null, tipo, skip: false },
        { id: `slot_${slotIdx++}`, data, fascia: 'P', uds, assegnatoId: null, tipo, skip: false },
      );
    }
  }

  // ── helpers chiusura ─────────────────────────────────────────────────────

  function hard(dip: Dipendente, data: string, fascia: FasciaTurno, uds: '1' | '2', tipo: 'feriale' | 'domenica' | 'festivo'): boolean {
    if (!dip.attivo) return false;
    if (!dip.eSostituto && dip.uds !== 'Entrambe' && dip.uds !== uds) return false;
    if (indisponibilitaMappa.get(dip.id)?.has(data)) return false;
    if (fascia === 'M' && !dip.faMattine) return false;
    if (fascia === 'P' && !dip.faPomeriggi) return false;
    if (fascia === 'L' && !dip.puoFareLunga) return false;
    if (tuttiSlot.some(s => !s.skip && s.data === data && s.assegnatoId === dip.id)) return false;
    if (haIncompatibilitaOraria11h(dip.id, data, fascia, tuttiSlot)) return false;
    if (!dip.eSostituto && calcolaGiorniConsecutivi(dip.id, data, tuttiSlot) >= 7) return false;
    if (!dip.eSostituto && tipo === 'domenica' && (countDomeniche.get(dip.id) ?? 0) >= 1) return false;
    if (fascia === 'L' && (countLunghe.get(dip.id) ?? 0) >= 1) return false;
    if (fascia === 'L' && tuttiSlot.some(s => s.data === data && s.uds === uds && s.fascia === 'L' && s.assegnatoId !== null)) return false;
    if (!dip.eSostituto && calcolaTurniInSettimana(dip.id, data, tuttiSlot) >= budgetSettimanale(dip)) return false;
    const colleghi = tuttiSlot.filter(s => !s.skip && s.data === data && s.assegnatoId !== null).map(s => s.assegnatoId as string);
    for (const cId of colleghi) if (incompatibiliSet.has(`${dip.id}_${cId}`)) return false;
    return true;
  }

  function assegna(slot: SlotInterno, dipId: string) {
    slot.assegnatoId = dipId;
    countTotali.set(dipId, (countTotali.get(dipId) ?? 0) + 1);
    if (slot.fascia === 'M') countMattine.set(dipId, (countMattine.get(dipId) ?? 0) + 1);
    if (slot.fascia === 'P') countPomeriggi.set(dipId, (countPomeriggi.get(dipId) ?? 0) + 1);
    if (slot.fascia === 'L') countLunghe.set(dipId, (countLunghe.get(dipId) ?? 0) + 1);
    if (slot.tipo === 'domenica') countDomeniche.set(dipId, (countDomeniche.get(dipId) ?? 0) + 1);
    if (slot.tipo === 'festivo')  countFestivi.set(dipId, (countFestivi.get(dipId) ?? 0) + 1);
    const colleghi = tuttiSlot.filter(s => !s.skip && s.data === slot.data && s.assegnatoId !== null && s.assegnatoId !== dipId).map(s => s.assegnatoId as string);
    for (const cId of colleghi) {
      const key = [dipId, cId].sort().join('_');
      coppieInsieme.set(key, (coppieInsieme.get(key) ?? 0) + 1);
    }
  }

  function scoreFor(dipId: string, data: string, eSostituto: boolean): number {
    const rot = tuttiSlot.filter(s => !s.skip && s.data === data && s.assegnatoId !== null).reduce((acc, s) => {
      const key = [dipId, s.assegnatoId!].sort().join('_');
      return acc + (coppieInsieme.get(key) ?? 0);
    }, 0);
    return Math.abs((countMattine.get(dipId) ?? 0) - (countPomeriggi.get(dipId) ?? 0)) * pesi.squilibrioMP
      + rot * pesi.rotazioneColleghi
      + (countTotali.get(dipId) ?? 0) * pesi.turniTotaliMese
      + (eSostituto ? 50 : 0);
  }

  function assegnaMigliore(dips: Dipendente[], slot: SlotInterno) {
    const scored = dips.map(d => ({ d, s: scoreFor(d.id, slot.data, d.eSostituto) }));
    const min = Math.min(...scored.map(x => x.s));
    const top = scored.filter(x => x.s === min);
    assegna(slot, top[Math.floor(Math.random() * top.length)].d.id);
  }

  function sortSpeciale(arr: Dipendente[]) {
    arr.sort((a, b) => {
      const dA = countDomeniche.get(a.id) ?? 0, dB = countDomeniche.get(b.id) ?? 0;
      if (dA !== dB) return dA - dB;
      const fA = countFestivi.get(a.id) ?? 0, fB = countFestivi.get(b.id) ?? 0;
      if (fA !== fB) return fA - fB;
      return (countTotali.get(a.id) ?? 0) - (countTotali.get(b.id) ?? 0);
    });
  }

  // ponytail: la capacità di Lunghe per giorno/UDS non è un contatore fisso — ogni Lunga
  // consuma 1 slot M + 1 slot P liberi, quindi il tetto reale è quante coppie M+P restano
  // disponibili quel giorno per quella UDS (di norma 2). tentaLunga va richiamata in loop
  // finché non restituisce false.
  function tentaLunga(data: string, uds: '1' | '2', tipo: 'feriale' | 'domenica' | 'festivo'): boolean {
    const mSkip = tuttiSlot.find(s => s.data === data && s.uds === uds && s.fascia === 'M' && !s.skip && s.assegnatoId === null);
    const pSkip = tuttiSlot.find(s => s.data === data && s.uds === uds && s.fascia === 'P' && !s.skip && s.assegnatoId === null);
    if (!mSkip || !pSkip) return false; // nessuna coppia M+P libera da convertire
    const cL = activeDip.filter(d => hard(d, data, 'L', uds, tipo));
    if (cL.length === 0) return false;
    const lSlot: SlotInterno = { id: `slot_${slotIdx++}`, data, fascia: 'L', uds, assegnatoId: null, tipo, skip: false };
    tuttiSlot.push(lSlot);
    if (tipo === 'feriale') assegnaMigliore(cL, lSlot); else { sortSpeciale(cL); assegna(lSlot, cL[0].id); }
    mSkip.skip = true;
    pSkip.skip = true;
    return true;
  }

  // Pre-assegna sostituti domenica fissa
  const domenicheDelMese = giorni.filter(d => isDomenica(d));
  for (const dip of activeDip.filter(d => d.eSostituto && d.domenicaFissa !== null)) {
    const idx = (dip.domenicaFissa as number) - 1;
    if (idx < domenicheDelMese.length) {
      const slot = tuttiSlot.find(s => s.data === domenicheDelMese[idx] && s.fascia === 'M' && s.uds === '1' && s.assegnatoId === null && !s.skip);
      if (slot) assegna(slot, dip.id);
    }
  }

  // ── Fase 2: giorni speciali (domeniche + festivi) ─────────────────────────

  const dateSpeciali = [...new Set(tuttiSlot.filter(s => s.tipo !== 'feriale').map(s => s.data))].sort();

  for (const data of dateSpeciali) {
    const tipo = tuttiSlot.find(s => s.data === data)!.tipo as 'domenica' | 'festivo';
    for (const uds of ['1', '2'] as const) {
      while (tentaLunga(data, uds, tipo)) { /* converte finché c'è capacità M+P */ }
      for (const slot of tuttiSlot.filter(s => s.data === data && s.uds === uds && !s.skip && s.assegnatoId === null)) {
        const c = activeDip.filter(d => hard(d, data, slot.fascia, uds, tipo));
        sortSpeciale(c);
        if (c.length > 0) assegna(slot, c[0].id);
      }
    }
  }

  const dateFeriali = [...new Set(tuttiSlot.filter(s => s.tipo === 'feriale').map(s => s.data))].sort();

  // ── Fase 2.5: garanzia Lunga per chi può farla ───────────────────────────

  const dipSenzaLunga = activeDip
    .filter(d => d.puoFareLunga && (countLunghe.get(d.id) ?? 0) === 0)
    .sort((a, b) => (countTotali.get(a.id) ?? 0) - (countTotali.get(b.id) ?? 0));

  for (const dip of dipSenzaLunga) {
    type Cand = { data: string; uds: '1' | '2'; slotCount: number };
    const cands: Cand[] = [];
    for (const data of dateFeriali) {
      for (const uds of ['1', '2'] as const) {
        if (!hard(dip, data, 'L', uds, 'feriale')) continue;
        const mLibero = tuttiSlot.some(s => s.data === data && s.uds === uds && s.fascia === 'M' && !s.skip && s.assegnatoId === null);
        const pLibero = tuttiSlot.some(s => s.data === data && s.uds === uds && s.fascia === 'P' && !s.skip && s.assegnatoId === null);
        if (!mLibero || !pLibero) continue; // nessuna coppia M+P libera da convertire (più di una Lunga già presente possibile, non è più un limite di per sé)
        // ponytail: controlla solo candidati senza simulare l'assegnazione — rischio critico se L-assignee è incompatibile con tutti gli altri
        const mCand = activeDip.filter(d => d.id !== dip.id && hard(d, data, 'M', uds, 'feriale'));
        const pCand = activeDip.filter(d => d.id !== dip.id && hard(d, data, 'P', uds, 'feriale'));
        if (mCand.length === 0 || pCand.length === 0) continue;
        cands.push({ data, uds, slotCount: tuttiSlot.filter(s => s.data === data && s.uds === uds && !s.skip && s.assegnatoId !== null).length });
      }
    }
    if (cands.length === 0) {
      console.warn(`Impossibile assegnare Lunga a ${dip.nome} ${dip.cognome}`);
      continue;
    }
    cands.sort((a, b) => a.slotCount - b.slotCount);
    const { data, uds } = cands[0];
    const lSlot: SlotInterno = { id: `slot_${slotIdx++}`, data, fascia: 'L', uds, assegnatoId: null, tipo: 'feriale', skip: false };
    tuttiSlot.push(lSlot);
    assegna(lSlot, dip.id);
    const mSkip = tuttiSlot.find(s => s.data === data && s.uds === uds && s.fascia === 'M' && !s.skip && s.assegnatoId === null);
    const pSkip = tuttiSlot.find(s => s.data === data && s.uds === uds && s.fascia === 'P' && !s.skip && s.assegnatoId === null);
    if (mSkip) mSkip.skip = true;
    if (pSkip) pSkip.skip = true;
  }

  // ── Fase 3: giorni feriali ────────────────────────────────────────────────

  for (const data of dateFeriali) {
    for (const uds of ['1', '2'] as const) {
      while (tentaLunga(data, uds, 'feriale')) { /* converte finché c'è capacità M+P */ }
      for (const slot of tuttiSlot.filter(s => s.data === data && s.uds === uds && !s.skip && s.assegnatoId === null)) {
        const c = activeDip.filter(d => hard(d, data, slot.fascia, uds, 'feriale'));
        if (c.length > 0) assegnaMigliore(c, slot);
      }
    }
  }

  // ── Fase 4: output ────────────────────────────────────────────────────────

  console.log('Lunghe assegnate:');
  for (const d of activeDip.filter(x => x.puoFareLunga)) {
    const n = countLunghe.get(d.id) ?? 0;
    console.log(`  ${d.nome} ${d.cognome}: ${n} ${n === 1 ? '✅' : '❌'}`);
  }

  return tuttiSlot
    .filter(s => !s.skip)
    .map(slot => ({
      id: slot.id,
      data: slot.data,
      fascia: slot.fascia,
      uds: slot.uds,
      dipendenteId: slot.assegnatoId,
      stato: (slot.assegnatoId === null ? 'critico' : slot.tipo === 'festivo' ? 'festivo' : slot.tipo === 'domenica' ? 'domenica' : 'normale') as StatoTurno,
    }));
}
