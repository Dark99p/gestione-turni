import type { Dipendente, Impostazioni, IncompatibilitaPersonale } from './types';

export function getFestiviPerAnno(anno: number): Set<string> {
  // Algoritmo Meeus/Jones/Butcher per Pasqua
  const a = anno % 19;
  const b = Math.floor(anno / 100);
  const c = anno % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mesePasqua = Math.floor((h + l - 7 * m + 114) / 31);
  const giornoPasqua = ((h + l - 7 * m + 114) % 31) + 1;
  const pasqua = new Date(anno, mesePasqua - 1, giornoPasqua);
  const pasquetta = new Date(anno, mesePasqua - 1, giornoPasqua + 1);

  const fmt = (d: Date) => d.toISOString().slice(0, 10);

  return new Set([
    `${anno}-01-01`, // Capodanno
    `${anno}-01-06`, // Epifania
    fmt(pasqua),     // Pasqua
    fmt(pasquetta),  // Pasquetta
    `${anno}-04-25`, // Liberazione
    `${anno}-05-01`, // Lavoro
    `${anno}-06-02`, // Repubblica
    `${anno}-08-15`, // Ferragosto
    `${anno}-11-01`, // Ognissanti
    `${anno}-12-08`, // Immacolata
    `${anno}-12-25`, // Natale
    `${anno}-12-26`, // S. Stefano
  ]);
}

export function getFestiviNomi(anno: number): Map<string, string> {
  const a = anno%19, b = Math.floor(anno/100), c = anno%100, d = Math.floor(b/4), e = b%4,
        f = Math.floor((b+8)/25), g = Math.floor((b-f+1)/3),
        h = (19*a+b-d-g+15)%30, i = Math.floor(c/4), k = c%4,
        l = (32+2*e+2*i-h-k)%7, m = Math.floor((a+11*h+22*l)/451);
  const mp = Math.floor((h+l-7*m+114)/31), gp = ((h+l-7*m+114)%31)+1;
  const fmt = (dt: Date) => dt.toISOString().slice(0, 10);
  const pasqua = new Date(anno, mp-1, gp);
  return new Map([
    [`${anno}-01-01`,'Capodanno'],[`${anno}-01-06`,'Epifania'],
    [fmt(pasqua),'Pasqua'],[fmt(new Date(anno,mp-1,gp+1)),'Pasquetta'],
    [`${anno}-04-25`,'Liberazione'],[`${anno}-05-01`,'Festa del Lavoro'],
    [`${anno}-06-02`,'Repubblica'],
    [`${anno}-08-15`,'Ferragosto'],[`${anno}-11-01`,'Ognissanti'],
    [`${anno}-12-08`,'Immacolata'],[`${anno}-12-25`,'Natale'],[`${anno}-12-26`,'S. Stefano'],
  ]);
}

export function getGiorniRiunione(mese: number, anno: number, festivi: Set<string>): Set<string> {
  const result = new Set<string>();
  const daysInMonth = new Date(anno, mese, 0).getDate();
  const pad = (n: number) => String(n).padStart(2, '0');
  for (let d = 1; d <= daysInMonth; d++) {
    if (new Date(anno, mese - 1, d).getDay() !== 1) continue; // solo lunedì
    for (let dd = d; dd <= Math.min(d + 4, daysInMonth); dd++) {
      const key = `${anno}-${pad(mese)}-${pad(dd)}`;
      if (!festivi.has(key)) { result.add(key); break; }
    }
  }
  return result;
}

export const INITIAL_DIPENDENTI: Dipendente[] = [];

export const INITIAL_INCOMPATIBILITA: IncompatibilitaPersonale[] = [];

export const INITIAL_IMPOSTAZIONI: Impostazioni = {
  pesi: {
    squilibrioMP: 10,
    rotazioneColleghi: 15,
    turniTotaliMese: 5,
  },
  tettoBancaOreDefault: 100,
  orariTurni: {
    M: { inizio: '07:00', fine: '13:30', ore: 6.5 },
    P: { inizio: '13:30', fine: '20:00', ore: 6.5 },
    L: { inizio: '07:00', fine: '20:00', ore: 13.0 },
  },
};
