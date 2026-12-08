export type RuoloDipendente =
  | 'Coordinatore'
  | 'Assistente Sociale'
  | 'Educatore'
  | 'Operatore'
  | 'Sostituto';

export type UdsType = '1' | '2' | 'Entrambe';

export type FasciaTurno = 'M' | 'P' | 'L';

export type StatoTurno = 'normale' | 'critico' | 'festivo' | 'domenica';

export type TipoIndisponibilita =
  | 'Ferie'
  | 'Permesso'
  | 'Malattia'
  | 'Legge 104'
  | 'Altro';

export interface Dipendente {
  id: string;
  nome: string;
  cognome: string;
  ruolo: RuoloDipendente;
  genere: 'M' | 'F';
  uds: UdsType;
  oreContratto: number;
  faMattine: boolean;
  faPomeriggi: boolean;
  puoFareLunga: boolean;
  eSostituto: boolean;
  domenicaFissa: number | null; // 1-5, solo se eSostituto=true
  bancaOre: number;
  tettoBancaOre: number;
  attivo: boolean;
}

export interface TurnoCalendario {
  id: string;
  data: string; // YYYY-MM-DD
  fascia: FasciaTurno;
  uds: UdsType;
  dipendenteId: string | null;
  stato: StatoTurno;
  eSostituzione?: boolean; // true se assegnato/modificato dopo il salvataggio ufficiale del mese
}

export interface Indisponibilita {
  id: string;
  dipendenteId: string;
  data: string; // YYYY-MM-DD
  tipo: TipoIndisponibilita;
  note?: string;
}

export interface IncompatibilitaPersonale {
  id: string;
  dipendenteAId: string;
  dipendenteBId: string;
}

export interface PesiAlgoritmo {
  squilibrioMP: number;
  rotazioneColleghi: number;
  turniTotaliMese: number;
}

export interface CoppiaLavorataMese {
  dipendenteAId: string;
  dipendenteBId: string;
  uds: UdsType;
  fascia: FasciaTurno;
  countVolte: number;
  anno: number;
  mese: number;
}

export interface Impostazioni {
  pesi: PesiAlgoritmo;
  tettoBancaOreDefault: number;
  orariTurni: {
    M: { inizio: string; fine: string; ore: number };
    P: { inizio: string; fine: string; ore: number };
    L: { inizio: string; fine: string; ore: number };
  };
}

export interface AuditLogEntry {
  id: string;
  timestamp: string; // ISO
  azione: string;
  dettagli?: string;
}

export interface StatoApp {
  dipendenti: Dipendente[];
  turni: TurnoCalendario[];
  indisponibilita: Indisponibilita[];
  incompatibilita: IncompatibilitaPersonale[];
  impostazioni: Impostazioni;
  auditLogs: AuditLogEntry[];
  calendariSalvati?: string[]; // chiavi "YYYY-M" dei mesi già salvati ufficialmente
  ultimoSalvataggio?: string | null; // ISO timestamp dell'ultima Salva Revisione
}
