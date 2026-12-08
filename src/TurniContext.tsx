import React, { createContext, useContext, useState, useEffect, useCallback, useMemo, useRef } from 'react';
import type {
  Dipendente, TurnoCalendario, Indisponibilita, IncompatibilitaPersonale,
  Impostazioni, AuditLogEntry, TipoIndisponibilita, StatoApp, FasciaTurno,
} from './types';
import { INITIAL_DIPENDENTI, INITIAL_INCOMPATIBILITA, INITIAL_IMPOSTAZIONI } from './initialData';
import { generateTurni } from './algoritmo';

// I dati "vivi" (dipendenti, turni, ecc.) persistono su file JSON via Electron IPC quando
// disponibile, così sono legati alla cartella dati e non al singolo profilo browser/PC
// (localStorage resta solo come fallback per lo sviluppo in browser).
export const isElectron = typeof window !== 'undefined' && typeof window.electronAPI !== 'undefined';

// ─── tipi context ────────────────────────────────────────────────────────────

interface TurniContextType {
  // stato
  dipendenti: Dipendente[];
  turni: TurnoCalendario[];
  indisponibilita: Indisponibilita[];
  incompatibilita: IncompatibilitaPersonale[];
  impostazioni: Impostazioni;
  auditLogs: AuditLogEntry[];
  selectedYear: number;
  selectedMonth: number;
  isGenerating: boolean;
  revision: number;
  undoStack: TurnoCalendario[][];
  redoStack: TurnoCalendario[][];
  isCalendarioSalvato: boolean;
  haModifichePostSalvataggio: boolean;
  ultimoSalvataggio: string | null;
  // actions
  setSelectedYear: (y: number) => void;
  setSelectedMonth: (m: number) => void;
  generateSchedule: () => void;
  updateTurnoAssegnamento: (turnoId: string, dipId: string | null) => void;
  swapTurni: (turnoAId: string, turnoBId: string) => boolean;
  getAvvisiLunga: (turnoId: string) => string[];
  applicaConversione: (
    turnoId: string,
    nuovaFascia: FasciaTurno,
    opts?: { slotDaRimuovereId?: string | null; assegnaCandidatoId?: string | null },
  ) => boolean;
  mergeInLunga: (slotAId: string, slotBId: string, dipId: string) => boolean;
  isMeseBloccato: (anno: number, mese: number) => boolean;
  undo: () => void;
  redo: () => void;
  saveRevision: () => boolean;
  addDipendente: (dip: Omit<Dipendente, 'id'>) => void;
  updateDipendente: (dip: Dipendente) => void;
  deleteDipendente: (id: string) => void;
  addIndisponibilitaRange: (
    dipId: string, start: string, end: string,
    tipo: TipoIndisponibilita, note?: string
  ) => number;
  deleteIndisponibilita: (id: string) => void;
  addIncompatibilita: (aId: string, bId: string) => void;
  deleteIncompatibilita: (id: string) => void;
  updateImpostazioni: (imp: Impostazioni) => void;
  exportBackup: () => string;
  importBackup: (json: string) => boolean;
  resetAllData: () => void;
  seminaDatiTest: () => void;
}

// ─── Electron API global type ────────────────────────────────────────────────

declare global {
  interface Window {
    electronAPI?: {
      loadData:     () => Promise<StatoApp | null>;
      saveData:     (data: unknown) => Promise<boolean>;
      getDataPath:  () => Promise<string>;
      exportBackup: (json: string) => Promise<void>;
      importBackup: () => Promise<string | null>;
      onMenuSave:   (cb: () => void) => () => void;
      onMenuUndo:   (cb: () => void) => () => void;
      onMenuRedo:   (cb: () => void) => () => void;
    };
  }
}

// ─── localStorage helpers ────────────────────────────────────────────────────

function load<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

// ─── context ─────────────────────────────────────────────────────────────────

const TurniContext = createContext<TurniContextType | null>(null);

export function TurniProvider({ children }: { children: React.ReactNode }) {
  const [isLoading, setIsLoading] = useState(true);
  const [dipendenti, setDipendenti] = useState<Dipendente[]>([]);
  const [turni, setTurni] = useState<TurnoCalendario[]>([]);
  const [indisponibilita, setIndisponibilita] = useState<Indisponibilita[]>([]);
  const [incompatibilita, setIncompatibilita] = useState<IncompatibilitaPersonale[]>([]);
  const [impostazioni, setImpostazioni] = useState<Impostazioni>(INITIAL_IMPOSTAZIONI);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  // navigazione UI, non "dati": resta su localStorage per PC, non serve sincronizzarla cross-PC
  const [selectedYear, setSelectedYear] = useState<number>(() =>
    load('turni_selected_year', 2026),
  );
  const [selectedMonth, setSelectedMonth] = useState<number>(() =>
    load('turni_selected_month', 6),
  );
  const [revision, setRevision] = useState<number>(() =>
    load('turni_revision', 0),
  );
  const [isGenerating, setIsGenerating] = useState(false);
  const [undoStack, setUndoStack] = useState<TurnoCalendario[][]>([]);
  const [redoStack, setRedoStack] = useState<TurnoCalendario[][]>([]);
  // mesi ("YYYY-M") salvati ufficialmente: da quel momento le modifiche sono sostituzioni
  const [calendariSalvati, setCalendariSalvati] = useState<Set<string>>(new Set());
  const [haModifichePostSalvataggio, setHaModifichePostSalvataggio] = useState(false);
  const [ultimoSalvataggio, setUltimoSalvataggio] = useState<string | null>(null);

  const isCalendarioSalvato = useMemo(() => {
    const key = `${selectedYear}-${selectedMonth}`;
    return calendariSalvati.has(key);
  }, [calendariSalvati, selectedYear, selectedMonth]);

  // ── persistenza con debounce ──────────────────────────────────────────────
  // ponytail: un timer per chiave evita perdita dati quando più stati cambiano insieme
  const saveTimers = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const debouncedSave = useCallback((key: string, value: unknown) => {
    clearTimeout(saveTimers.current.get(key));
    saveTimers.current.set(key, setTimeout(() =>
      localStorage.setItem(key, JSON.stringify(value))
    , 500));
  }, []);

  useEffect(() => { debouncedSave('turni_revision', revision); }, [revision, debouncedSave]);
  useEffect(() => { debouncedSave('turni_selected_year', selectedYear); }, [selectedYear, debouncedSave]);
  useEffect(() => { debouncedSave('turni_selected_month', selectedMonth); }, [selectedMonth, debouncedSave]);

  // ── caricamento dati: file su disco via Electron IPC, localStorage in dev browser ───
  // Se in Electron non c'è ancora un file dati ma localStorage ne ha (build precedenti
  // che scrivevano solo lì), migra automaticamente e ripulisce localStorage.

  const daLocalStorage = useCallback((): StatoApp => ({
    dipendenti: load('turni_dipendenti', []),
    turni: load('turni_turni', []),
    indisponibilita: load('turni_indisponibilita', []),
    incompatibilita: load('turni_incompatibilita', []),
    impostazioni: load('turni_impostazioni', INITIAL_IMPOSTAZIONI),
    auditLogs: load('turni_audit_logs', []),
    calendariSalvati: load('turni_calendari_salvati', []),
    ultimoSalvataggio: load('turni_ultimo_salvataggio', null),
  }), []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      let stato: StatoApp | null = null;
      let migrato = false;

      if (isElectron) {
        stato = await window.electronAPI!.loadData() as StatoApp | null;
        if (!stato) {
          const statoLS = daLocalStorage();
          if (statoLS.dipendenti.length > 0) {
            await window.electronAPI!.saveData(statoLS);
            ['dipendenti', 'turni', 'indisponibilita', 'incompatibilita', 'impostazioni', 'audit_logs']
              .forEach(k => localStorage.removeItem(`turni_${k}`));
            stato = statoLS;
            migrato = true;
          }
        }
        const p = await window.electronAPI!.getDataPath();
        console.log('[Turni] Dati salvati in:', p);
      } else {
        const statoLS = daLocalStorage();
        stato = statoLS.dipendenti.length > 0 ? statoLS : null;
      }

      if (cancelled) return;
      if (stato && stato.dipendenti.length > 0) {
        setDipendenti(stato.dipendenti);
        setTurni(stato.turni ?? []);
        setIndisponibilita(stato.indisponibilita ?? []);
        setIncompatibilita(stato.incompatibilita?.length ? stato.incompatibilita : INITIAL_INCOMPATIBILITA);
        setImpostazioni(stato.impostazioni ?? INITIAL_IMPOSTAZIONI);
        setAuditLogs(stato.auditLogs ?? []);
        setCalendariSalvati(new Set(stato.calendariSalvati ?? []));
        setUltimoSalvataggio(stato.ultimoSalvataggio ?? null);
      } else {
        setDipendenti(INITIAL_DIPENDENTI);
        setIncompatibilita(INITIAL_INCOMPATIBILITA);
      }
      if (migrato) {
        setAuditLogs(prev => [{
          id: `log_${Date.now()}_mig`,
          timestamp: new Date().toISOString(),
          azione: 'Migrazione dati',
          dettagli: 'Dati migrati da localStorage a file su disco',
        }, ...prev].slice(0, 500));
      }
      setIsLoading(false);
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // salvataggio unificato: file su disco in Electron, localStorage in dev browser
  useEffect(() => {
    if (isLoading) return;
    const timer = setTimeout(() => {
      const stato: StatoApp = {
        dipendenti, turni, indisponibilita, incompatibilita, impostazioni, auditLogs,
        calendariSalvati: Array.from(calendariSalvati), ultimoSalvataggio,
      };
      if (isElectron) {
        window.electronAPI!.saveData(stato);
      } else {
        localStorage.setItem('turni_dipendenti', JSON.stringify(stato.dipendenti));
        localStorage.setItem('turni_turni', JSON.stringify(stato.turni));
        localStorage.setItem('turni_indisponibilita', JSON.stringify(stato.indisponibilita));
        localStorage.setItem('turni_incompatibilita', JSON.stringify(stato.incompatibilita));
        localStorage.setItem('turni_impostazioni', JSON.stringify(stato.impostazioni));
        localStorage.setItem('turni_audit_logs', JSON.stringify(stato.auditLogs));
        localStorage.setItem('turni_calendari_salvati', JSON.stringify(stato.calendariSalvati));
        localStorage.setItem('turni_ultimo_salvataggio', JSON.stringify(stato.ultimoSalvataggio));
      }
    }, 500);
    return () => clearTimeout(timer);
  }, [dipendenti, turni, indisponibilita, incompatibilita, impostazioni, auditLogs, calendariSalvati, ultimoSalvataggio, isLoading]);

  // ── audit log ─────────────────────────────────────────────────────────────

  const logAction = useCallback((azione: string, dettagli?: string) => {
    const entry: AuditLogEntry = {
      id: `log_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      timestamp: new Date().toISOString(),
      azione,
      dettagli,
    };
    setAuditLogs(prev => [entry, ...prev].slice(0, 500));
  }, []);

  // ── undo/redo ─────────────────────────────────────────────────────────────

  const pushStateToUndo = useCallback((current: TurnoCalendario[]) => {
    setUndoStack(prev => [...prev.slice(-49), JSON.parse(JSON.stringify(current))]);
    setRedoStack([]);
  }, []);

  const undo = useCallback(() => {
    setUndoStack(prev => {
      if (prev.length === 0) return prev;
      const last = prev[prev.length - 1];
      setRedoStack(r => [...r, JSON.parse(JSON.stringify(turni))]);
      setTurni(last);
      logAction('Undo');
      return prev.slice(0, -1);
    });
  }, [turni, logAction]);

  const redo = useCallback(() => {
    setRedoStack(prev => {
      if (prev.length === 0) return prev;
      const last = prev[prev.length - 1];
      setUndoStack(u => [...u, JSON.parse(JSON.stringify(turni))]);
      setTurni(last);
      logAction('Redo');
      return prev.slice(0, -1);
    });
  }, [turni, logAction]);

  // ── generazione ───────────────────────────────────────────────────────────

  const generateSchedule = useCallback(() => {
    setIsGenerating(true);
    setTimeout(() => {
      const nuoviTurni = generateTurni(
        selectedYear, selectedMonth, dipendenti,
        indisponibilita, incompatibilita, impostazioni.pesi,
      );
      // Sostituisce solo il mese generato: gli altri mesi già in turni[] restano intatti.
      const prefisso = `${selectedYear}-${String(selectedMonth).padStart(2, '0')}`;
      setTurni(prev => [...prev.filter(t => !t.data.startsWith(prefisso)), ...nuoviTurni]);
      setRevision(0);
      setUndoStack([]);
      setRedoStack([]);
      if (calendariSalvati.has(`${selectedYear}-${selectedMonth}`)) setHaModifichePostSalvataggio(true);
      logAction('Generazione turni', `${selectedYear}/${selectedMonth} — ${nuoviTurni.length} slot`);
      setIsGenerating(false);
    }, 0);
  }, [selectedYear, selectedMonth, dipendenti, indisponibilita, incompatibilita, impostazioni.pesi, calendariSalvati, logAction]);

  const saveRevision = useCallback(() => {
    const key = `${selectedYear}-${selectedMonth}`;
    const primoSalvataggio = !calendariSalvati.has(key);
    setRevision(r => r + 1);
    setCalendariSalvati(prev => primoSalvataggio ? new Set(prev).add(key) : prev);
    setHaModifichePostSalvataggio(false);
    setUltimoSalvataggio(new Date().toISOString());
    logAction('Salvataggio revisione');
    return primoSalvataggio;
  }, [selectedYear, selectedMonth, calendariSalvati, logAction]);

  // ── assegnazione / swap ───────────────────────────────────────────────────

  const updateTurnoAssegnamento = useCallback((turnoId: string, dipId: string | null) => {
    const isSostituzione = calendariSalvati.has(`${selectedYear}-${selectedMonth}`);
    const turnoPrima = turni.find(t => t.id === turnoId);
    setTurni(prev => {
      pushStateToUndo(prev);
      return prev.map(t =>
        t.id === turnoId
          ? { ...t, dipendenteId: dipId, stato: dipId ? 'normale' as const : 'critico' as const, eSostituzione: isSostituzione || t.eSostituzione }
          : t,
      );
    });
    if (isSostituzione) setHaModifichePostSalvataggio(true);

    if (isSostituzione && dipId && turnoPrima) {
      const nuovoDip = dipendenti.find(d => d.id === dipId);
      const vecchioDip = turnoPrima.dipendenteId ? dipendenti.find(d => d.id === turnoPrima.dipendenteId) : null;
      const vecchioAssente = turnoPrima.dipendenteId
        ? indisponibilita.some(i => i.dipendenteId === turnoPrima.dipendenteId && i.data === turnoPrima.data)
        : false;
      if (vecchioDip && vecchioAssente) {
        logAction('Sostituzione', `${nuovoDip?.nome} ${nuovoDip?.cognome} sostituisce ${vecchioDip.nome} ${vecchioDip.cognome} (assente) — ${turnoPrima.fascia} ${turnoPrima.data} UDS ${turnoPrima.uds}`);
      } else {
        logAction('Sostituzione', `${nuovoDip?.nome} ${nuovoDip?.cognome} copre turno ${turnoPrima.fascia} ${turnoPrima.data} UDS ${turnoPrima.uds} (modifica manuale)`);
      }
      return;
    }
    logAction('Assegnazione turno', `turno ${turnoId} -> ${dipId ?? 'critico'}`);
  }, [turni, dipendenti, indisponibilita, calendariSalvati, selectedYear, selectedMonth, pushStateToUndo, logAction]);

  const swapTurni = useCallback((turnoAId: string, turnoBId: string): boolean => {
    const a = turni.find(t => t.id === turnoAId);
    const b = turni.find(t => t.id === turnoBId);
    if (!a || !b) return false;
    if (a.data !== b.data || a.uds !== b.uds) return false;
    const isSostituzione = calendariSalvati.has(`${selectedYear}-${selectedMonth}`);
    setTurni(prev => {
      pushStateToUndo(prev);
      return prev.map(t => {
        if (t.id === turnoAId) return { ...t, dipendenteId: b.dipendenteId, eSostituzione: isSostituzione || t.eSostituzione };
        if (t.id === turnoBId) return { ...t, dipendenteId: a.dipendenteId, eSostituzione: isSostituzione || t.eSostituzione };
        return t;
      });
    });
    if (isSostituzione) setHaModifichePostSalvataggio(true);
    logAction('Swap turni', `${turnoAId} <-> ${turnoBId}${isSostituzione ? ' (sostituzione)' : ''}`);
    return true;
  }, [turni, calendariSalvati, selectedYear, selectedMonth, pushStateToUndo, logAction]);

  // Avvisi non bloccanti da mostrare in sequenza prima di aprire il modal di conversione
  // (il coordinatore può sempre forzare: nessuno di questi impedisce la conversione).
  const getAvvisiLunga = useCallback((turnoId: string): string[] => {
    const turno = turni.find(t => t.id === turnoId);
    if (!turno?.dipendenteId) return [];
    const dip = dipendenti.find(d => d.id === turno.dipendenteId);
    if (!dip) return [];
    const avvisi: string[] = [];
    if (turni.some(t => t.data === turno.data && t.uds === turno.uds && t.fascia === 'L' && t.dipendenteId !== null)) {
      avvisi.push(`Attenzione: esiste già un turno Lunga per UDS ${turno.uds} in data ${turno.data}. Avere due Lunghe nello stesso giorno per la stessa UDS è consentito solo in casi eccezionali. Continuare?`);
    }
    if (!dip.puoFareLunga) {
      avvisi.push(`Attenzione: ${dip.nome} ${dip.cognome} non è abilitato al turno Lunga. Continuare comunque?`);
    }
    const giaFatte = turni.filter(t => t.fascia === 'L' && t.dipendenteId === dip.id).length;
    if (giaFatte >= 1) {
      avvisi.push(`Attenzione: ${dip.nome} ${dip.cognome} ha già effettuato ${giaFatte} turno/i Lunga questo mese. Continuare comunque?`);
    }
    return avvisi;
  }, [turni, dipendenti]);

  // Conversione unificata tra fasce (M/P/L) per uno slot già assegnato:
  // - M/P → L: rimuove (elimina del tutto, mai critico) lo slot P/M scelto dal coordinatore,
  //   o nessuno se non selezionato.
  // - L → M/P: crea come nuovo slot critico l'altra metà della giornata (P/M), assegnata
  //   subito se è stato scelto un candidato, altrimenti lasciata critica.
  // - M ↔ P diretto: semplice rietichettatura, nessuno slot creato o rimosso.
  // Operazione sempre atomica per l'undo (un solo pushStateToUndo).
  const applicaConversione = useCallback((
    turnoId: string,
    nuovaFascia: FasciaTurno,
    opts: { slotDaRimuovereId?: string | null; assegnaCandidatoId?: string | null } = {},
  ): boolean => {
    const turno = turni.find(t => t.id === turnoId);
    if (!turno?.dipendenteId || turno.fascia === nuovaFascia) return false;
    const dip = dipendenti.find(d => d.id === turno.dipendenteId);
    const fasciaPrima = turno.fascia;

    if (fasciaPrima !== 'L' && nuovaFascia === 'L') {
      const rimosso = opts.slotDaRimuovereId ? turni.find(t => t.id === opts.slotDaRimuovereId) : null;
      setTurni(prev => {
        pushStateToUndo(prev);
        return prev
          .filter(t => !(rimosso && t.id === rimosso.id))
          .map(t => t.id === turnoId ? { ...t, fascia: 'L' as const } : t);
      });
      if (isCalendarioSalvato) setHaModifichePostSalvataggio(true);
      const rd = rimosso?.dipendenteId ? dipendenti.find(d => d.id === rimosso.dipendenteId) : null;
      logAction(
        'Conversione turno',
        `${dip?.nome} ${dip?.cognome} ${fasciaPrima}→L il ${turno.data} UDS ${turno.uds}. Rimosso: ${rimosso ? `${rd ? `${rd.nome} ${rd.cognome}` : 'slot vuoto'} ${rimosso.fascia}` : 'nessuno'}.`,
      );
      return true;
    }

    if (fasciaPrima === 'L' && nuovaFascia !== 'L') {
      const altraFascia: FasciaTurno = nuovaFascia === 'M' ? 'P' : 'M';
      const candidato = opts.assegnaCandidatoId ? dipendenti.find(d => d.id === opts.assegnaCandidatoId) : null;
      const nuovoSlot: TurnoCalendario = {
        id: `turno_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        data: turno.data, fascia: altraFascia, uds: turno.uds,
        dipendenteId: candidato ? candidato.id : null,
        stato: candidato ? 'normale' : 'critico',
        eSostituzione: candidato && isCalendarioSalvato ? true : undefined,
      };
      setTurni(prev => {
        pushStateToUndo(prev);
        return [...prev.map(t => t.id === turnoId ? { ...t, fascia: nuovaFascia } : t), nuovoSlot];
      });
      if (isCalendarioSalvato) setHaModifichePostSalvataggio(true);
      logAction(
        'Conversione turno',
        `${dip?.nome} ${dip?.cognome} L→${nuovaFascia} il ${turno.data} UDS ${turno.uds}. Creato: ${altraFascia} → ${candidato ? `${candidato.nome} ${candidato.cognome}` : 'critico'}.`,
      );
      return true;
    }

    // M ↔ P diretto: rietichetta soltanto
    setTurni(prev => {
      pushStateToUndo(prev);
      return prev.map(t => t.id === turnoId ? { ...t, fascia: nuovaFascia } : t);
    });
    if (isCalendarioSalvato) setHaModifichePostSalvataggio(true);
    logAction('Conversione turno', `${dip?.nome} ${dip?.cognome} ${fasciaPrima}→${nuovaFascia} il ${turno.data} UDS ${turno.uds}.`);
    return true;
  }, [turni, dipendenti, isCalendarioSalvato, pushStateToUndo, logAction]);

  // Una persona con sia M che P lo stesso giorno/UDS deve fare Lunga: elimina i due slot
  // e crea un unico slot L assegnato a lei (operazione atomica per l'undo).
  const mergeInLunga = useCallback((slotAId: string, slotBId: string, dipId: string): boolean => {
    const a = turni.find(t => t.id === slotAId);
    const b = turni.find(t => t.id === slotBId);
    if (!a || !b) return false;
    const dip = dipendenti.find(d => d.id === dipId);
    const lSlot: TurnoCalendario = {
      id: `turno_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      data: a.data, fascia: 'L', uds: a.uds, dipendenteId: dipId, stato: 'normale',
      eSostituzione: isCalendarioSalvato ? true : undefined,
    };
    setTurni(prev => {
      pushStateToUndo(prev);
      return [...prev.filter(t => t.id !== slotAId && t.id !== slotBId), lSlot];
    });
    if (isCalendarioSalvato) setHaModifichePostSalvataggio(true);
    logAction('Conversione in Lunga', `${dip?.nome} ${dip?.cognome} convertito in Lunga il ${a.data} UDS ${a.uds} (M+P → L)`);
    return true;
  }, [turni, dipendenti, isCalendarioSalvato, pushStateToUndo, logAction]);

  // Un mese è bloccato in sola lettura quando è già iniziato il mese successivo
  // (data del PC), indipendentemente da mese/anno correntemente visualizzati.
  const isMeseBloccato = useCallback((anno: number, mese: number): boolean => {
    const oggi = new Date();
    oggi.setHours(0, 0, 0, 0);
    const primoMeseSuccessivo = new Date(mese === 12 ? anno + 1 : anno, mese === 12 ? 0 : mese, 1);
    return oggi >= primoMeseSuccessivo;
  }, []);

  // ── dipendenti CRUD ───────────────────────────────────────────────────────

  const addDipendente = useCallback((dip: Omit<Dipendente, 'id'>) => {
    const newDip: Dipendente = { ...dip, id: `dip_${Date.now()}` };
    setDipendenti(prev => [...prev, newDip]);
    logAction('Aggiunto dipendente', `${dip.nome} ${dip.cognome}`);
  }, [logAction]);

  const updateDipendente = useCallback((dip: Dipendente) => {
    setDipendenti(prev => prev.map(d => d.id === dip.id ? dip : d));
    logAction('Modificato dipendente', `${dip.nome} ${dip.cognome}`);
  }, [logAction]);

  const deleteDipendente = useCallback((id: string) => {
    setDipendenti(prev => prev.filter(d => d.id !== id));
    setIndisponibilita(prev => prev.filter(i => i.dipendenteId !== id));
    logAction('Eliminato dipendente', id);
  }, [logAction]);

  // ── indisponibilità CRUD ──────────────────────────────────────────────────

  const addIndisponibilitaRange = useCallback((
    dipId: string, start: string, end: string,
    tipo: TipoIndisponibilita, note?: string,
  ): number => {
    const nuove: Indisponibilita[] = [];
    const d = new Date(start + 'T12:00:00');
    const fine = new Date(end + 'T12:00:00');
    while (d <= fine) {
      const dataStr = d.toISOString().slice(0, 10);
      nuove.push({
        id: `ind_${Date.now()}_${dataStr}`,
        dipendenteId: dipId,
        data: dataStr,
        tipo,
        note,
      });
      d.setDate(d.getDate() + 1);
    }
    setIndisponibilita(prev => {
      const senzaOverlap = prev.filter(
        i => !(i.dipendenteId === dipId && i.data >= start && i.data <= end),
      );
      return [...senzaOverlap, ...nuove];
    });

    // Libera i turni già assegnati alla persona nei giorni appena diventati indisponibili:
    // M/P diventano critici, L viene sostituita da due slot critici M+P (nessuna Lunga a metà).
    const dateNuove = new Set(nuove.map(n => n.data));
    const daLiberare = turni.filter(t => t.dipendenteId === dipId && dateNuove.has(t.data));
    if (daLiberare.length > 0) {
      const idsDaLiberare = new Set(daLiberare.map(t => t.id));
      setTurni(prev => {
        pushStateToUndo(prev);
        const liberati = prev
          .map(t => {
            if (!idsDaLiberare.has(t.id)) return t;
            if (t.fascia === 'L') return null;
            return { ...t, dipendenteId: null, stato: 'critico' as const, eSostituzione: false };
          })
          .filter((t): t is TurnoCalendario => t !== null);
        const daLunga = daLiberare.filter(t => t.fascia === 'L').flatMap(t => ([
          { id: `turno_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`, data: t.data, fascia: 'M' as const, uds: t.uds, dipendenteId: null, stato: 'critico' as const },
          { id: `turno_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`, data: t.data, fascia: 'P' as const, uds: t.uds, dipendenteId: null, stato: 'critico' as const },
        ]));
        return [...liberati, ...daLunga];
      });
    }

    logAction('Aggiunta indisponibilità', `${dipId} ${start}-${end} (${tipo})${daLiberare.length > 0 ? ` — ${daLiberare.length} turno/i liberati` : ''}`);
    return daLiberare.length;
  }, [turni, pushStateToUndo, logAction]);

  const deleteIndisponibilita = useCallback((id: string) => {
    setIndisponibilita(prev => prev.filter(i => i.id !== id));
    logAction('Eliminata indisponibilità', id);
  }, [logAction]);

  // ── incompatibilità CRUD ──────────────────────────────────────────────────

  const addIncompatibilita = useCallback((aId: string, bId: string) => {
    const id = `inc_${Date.now()}`;
    setIncompatibilita(prev => [
      ...prev,
      { id: `${id}_ab`, dipendenteAId: aId, dipendenteBId: bId },
      { id: `${id}_ba`, dipendenteAId: bId, dipendenteBId: aId },
    ]);
    logAction('Aggiunta incompatibilità', `${aId} <-> ${bId}`);
  }, [logAction]);

  const deleteIncompatibilita = useCallback((id: string) => {
    setIncompatibilita(prev => {
      const target = prev.find(i => i.id === id);
      if (!target) return prev;
      return prev.filter(
        i => !(
          (i.dipendenteAId === target.dipendenteAId && i.dipendenteBId === target.dipendenteBId) ||
          (i.dipendenteAId === target.dipendenteBId && i.dipendenteBId === target.dipendenteAId)
        ),
      );
    });
    logAction('Eliminata incompatibilità', id);
  }, [logAction]);

  // ── impostazioni ──────────────────────────────────────────────────────────

  const updateImpostazioni = useCallback((imp: Impostazioni) => {
    setImpostazioni(imp);
    logAction('Aggiornate impostazioni');
  }, [logAction]);

  // ── backup ────────────────────────────────────────────────────────────────

  const exportBackup = useCallback((): string => {
    logAction('Export backup');
    return JSON.stringify(
      {
        dipendenti, turni, indisponibilita, incompatibilita, impostazioni, auditLogs,
        calendariSalvati: Array.from(calendariSalvati), ultimoSalvataggio,
      },
      null, 2,
    );
  }, [dipendenti, turni, indisponibilita, incompatibilita, impostazioni, auditLogs, calendariSalvati, ultimoSalvataggio, logAction]);

  const importBackup = useCallback((json: string): boolean => {
    try {
      const data = JSON.parse(json);
      if (!data.dipendenti || !Array.isArray(data.dipendenti)) return false;
      setDipendenti(data.dipendenti);
      setTurni(data.turni ?? []);
      setIndisponibilita(data.indisponibilita ?? []);
      setIncompatibilita(data.incompatibilita ?? []);
      setImpostazioni(data.impostazioni ?? INITIAL_IMPOSTAZIONI);
      setAuditLogs(data.auditLogs ?? []);
      setCalendariSalvati(new Set(data.calendariSalvati ?? []));
      setHaModifichePostSalvataggio(false);
      setUltimoSalvataggio(data.ultimoSalvataggio ?? null);
      logAction('Import backup');
      return true;
    } catch {
      return false;
    }
  }, [logAction]);

  const resetAllData = useCallback(() => {
    setDipendenti([]);
    setTurni([]);
    setIndisponibilita([]);
    setIncompatibilita([]);
    setImpostazioni(INITIAL_IMPOSTAZIONI);
    setRevision(0);
    setUndoStack([]);
    setRedoStack([]);
    setCalendariSalvati(new Set());
    setHaModifichePostSalvataggio(false);
    setUltimoSalvataggio(null);
    logAction('Reset totale dati');
  }, [logAction]);

  const seminaDatiTest = useCallback(() => {
    const oggi = new Date();
    const anno = oggi.getFullYear();
    const mese = String(oggi.getMonth() + 1).padStart(2, '0');
    const testInd: Indisponibilita[] = [
      { id: 'test_ind_1', dipendenteId: 'coord_1', data: `${anno}-${mese}-05`, tipo: 'Ferie' },
      { id: 'test_ind_2', dipendenteId: 'dip_francesca', data: `${anno}-${mese}-10`, tipo: 'Malattia' },
      { id: 'test_ind_3', dipendenteId: 'dip_marco', data: `${anno}-${mese}-15`, tipo: 'Permesso' },
    ];
    setIndisponibilita(testInd);
    logAction('Semina dati test');
  }, [logAction]);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-screen bg-white dark:bg-[#0F1117]">
        <div className="text-center">
          <div className="w-12 h-12 bg-indigo-600 rounded-xl flex items-center justify-center mx-auto mb-4">
            <span className="text-white font-bold text-xl">C</span>
          </div>
          <p className="text-gray-500 dark:text-[#8B8FA8] text-sm">Caricamento dati...</p>
        </div>
      </div>
    );
  }

  return (
    <TurniContext.Provider value={{
      dipendenti, turni, indisponibilita, incompatibilita,
      impostazioni, auditLogs,
      selectedYear, selectedMonth, isGenerating, revision,
      undoStack, redoStack,
      isCalendarioSalvato, haModifichePostSalvataggio, ultimoSalvataggio,
      setSelectedYear, setSelectedMonth,
      generateSchedule, updateTurnoAssegnamento, swapTurni,
      getAvvisiLunga, applicaConversione, mergeInLunga, isMeseBloccato,
      undo, redo, saveRevision,
      addDipendente, updateDipendente, deleteDipendente,
      addIndisponibilitaRange, deleteIndisponibilita,
      addIncompatibilita, deleteIncompatibilita,
      updateImpostazioni,
      exportBackup, importBackup, resetAllData, seminaDatiTest,
    }}>
      {children}
    </TurniContext.Provider>
  );
}

export function useTurni(): TurniContextType {
  const ctx = useContext(TurniContext);
  if (!ctx) throw new Error('useTurni must be used within TurniProvider');
  return ctx;
}
