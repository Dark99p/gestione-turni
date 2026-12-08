import { jsPDF } from 'jspdf';
import type { TurnoCalendario, Dipendente } from '../types';
import { getFestiviPerAnno } from '../initialData';

const MESI = ['Gennaio','Febbraio','Marzo','Aprile','Maggio','Giugno',
              'Luglio','Agosto','Settembre','Ottobre','Novembre','Dicembre'];
const GIORNI_COL = ['Lun','Mar','Mer','Gio','Ven','Sab','Dom'];

function getNomiFestivi(anno: number): Map<string, string> {
  const p2 = (n: number) => String(n).padStart(2, '0');
  const s = (m: number, g: number) => `${anno}-${p2(m)}-${p2(g)}`;
  // Pasqua Meeus/Jones/Butcher
  const a=anno%19, b=Math.floor(anno/100), c=anno%100;
  const dd=Math.floor(b/4), e=b%4, f=Math.floor((b+8)/25);
  const gg=Math.floor((b-f+1)/3), h=(19*a+b-dd-gg+15)%30;
  const ii=Math.floor(c/4), k=c%4, l=(32+2*e+2*ii-h-k)%7;
  const mm=Math.floor((a+11*h+22*l)/451);
  const pm=Math.floor((h+l-7*mm+114)/31), pd=((h+l-7*mm+114)%31)+1;
  const pLun=new Date(anno,pm-1,pd+1);
  return new Map([
    [s(1,1),'Capodanno'],[s(1,6),'Epifania'],
    [s(pm,pd),'Pasqua'],
    [`${anno}-${p2(pLun.getMonth()+1)}-${p2(pLun.getDate())}`,'Pasquetta'],
    [s(4,25),'Liberazione'],[s(5,1),'Lavoro'],[s(6,2),'Repubblica'],
    [s(8,15),'Ferragosto'],
    [s(11,1),'Ognissanti'],[s(12,8),'Immacolata'],[s(12,25),'Natale'],[s(12,26),'S.Stefano'],
  ]);
}

export async function exportCalendarioPDF(
  uds: 1 | 2, mese: number, anno: number,
  turni: TurnoCalendario[], dipendenti: Dipendente[],
  revision: number, giorniRiunione: Set<string>,
  callbacks?: { onStart?: () => void; onEnd?: () => void },
): Promise<void> {
  callbacks?.onStart?.();
  // ponytail: cede il controllo al browser prima del blocco sincrono jsPDF
  await new Promise(r => setTimeout(r, 0));
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const PW=297, PH=210, ML=10, MR=10, MT=10, MB=12;
  const CW=PW-ML-MR, cx=PW/2;
  const COL_W=CW/7;
  const COL_HDR_H=8, DAY_H=8, CARD_H=7, CELL_MIN=25;

  const festivi = getFestiviPerAnno(anno);
  const festiviNomi = getNomiFestivi(anno);
  const numGiorni = new Date(anno, mese, 0).getDate();
  const p2 = (n: number) => String(n).padStart(2, '0');
  const udsStr = String(uds);
  const oggi = new Date();
  const oggiStr = `${oggi.getFullYear()}-${p2(oggi.getMonth()+1)}-${p2(oggi.getDate())}`;

  // Turni per giorno per questa UDS, ordinati M→P→L
  const FASCIA_ORD: Record<string, number> = { M:0, P:1, L:2 };
  const turniPerGiorno = new Map<string, TurnoCalendario[]>();
  for (const t of turni) {
    if (!t.data.startsWith(`${anno}-${p2(mese)}`)) continue;
    if (t.uds !== udsStr && t.uds !== 'Entrambe') continue;
    const arr = turniPerGiorno.get(t.data) ?? [];
    arr.push(t);
    turniPerGiorno.set(t.data, arr);
  }
  for (const arr of turniPerGiorno.values())
    arr.sort((a,b) => (FASCIA_ORD[a.fascia]??9)-(FASCIA_ORD[b.fascia]??9));

  // Settimane (lun=0 … dom=6)
  const firstOffset = (new Date(anno,mese-1,1).getDay()+6)%7;
  const weeks: (number|0)[][] = [];
  let wk: (number|0)[] = Array(firstOffset).fill(0);
  for (let d=1; d<=numGiorni; d++) {
    wk.push(d);
    if (wk.length===7) { weeks.push(wk); wk=[]; }
  }
  if (wk.length>0) { while(wk.length<7) wk.push(0); weeks.push(wk); }

  const weekRowH = (wi: number) => {
    let max=0;
    for (const dn of weeks[wi]) {
      if (!dn) continue;
      const n = turniPerGiorno.get(`${anno}-${p2(mese)}-${p2(dn)}`)?.length ?? 0;
      if (n>max) max=n;
    }
    return Math.max(CELL_MIN, DAY_H+max*CARD_H+2);
  };

  // ── HELPERS ──────────────────────────────────────────────
  const drawColHeaders = (y: number) => {
    for (let c=0; c<7; c++) {
      const x=ML+c*COL_W;
      doc.setFillColor(248,249,250);
      doc.rect(x,y,COL_W,COL_HDR_H,'F');
      doc.setDrawColor(210,210,210); doc.setLineWidth(0.2);
      doc.rect(x,y,COL_W,COL_HDR_H);
      doc.setFont('helvetica','bold'); doc.setFontSize(8);
      if (c===6) doc.setTextColor(220,38,38); else doc.setTextColor(60,60,60);
      doc.text(GIORNI_COL[c], x+COL_W/2, y+COL_HDR_H/2+1.5, {align:'center'});
    }
    return y+COL_HDR_H;
  };

  const drawWeekRow = (wkArr: (number|0)[], rowH: number, y: number) => {
    for (let c=0; c<7; c++) {
      const dn=wkArr[c], x=ML+c*COL_W;
      if (!dn) {
        doc.setFillColor(243,244,246);
        doc.rect(x,y,COL_W,rowH,'F');
        doc.setDrawColor(210,210,210); doc.setLineWidth(0.2);
        doc.rect(x,y,COL_W,rowH);
        continue;
      }
      const data=`${anno}-${p2(mese)}-${p2(dn)}`;
      const isDom=c===6, isFest=festivi.has(data);
      const isOggi=data===oggiStr, isRiu=giorniRiunione.has(data);

      // Sfondo cella
      if (isOggi) doc.setFillColor(238,242,255);
      else if (isFest) doc.setFillColor(255,251,235);
      else if (isDom) doc.setFillColor(255,245,245);
      else doc.setFillColor(255,255,255);
      doc.rect(x,y,COL_W,rowH,'F');
      // Bordo sinistro viola per riunione
      if (isRiu) { doc.setFillColor(124,58,237); doc.rect(x,y,1.5,rowH,'F'); }
      // Bordo cella
      doc.setDrawColor(210,210,210); doc.setLineWidth(0.2);
      doc.rect(x,y,COL_W,rowH);

      // Numero giorno
      if (isOggi) {
        doc.setFillColor(79,70,229);
        doc.circle(x+5, y+4.5, 3.5, 'F');
        doc.setFont('helvetica','bold'); doc.setFontSize(7); doc.setTextColor(255,255,255);
        doc.text(String(dn), x+5, y+5.8, {align:'center'});
      } else {
        doc.setFont('helvetica','bold'); doc.setFontSize(8);
        if (isFest) doc.setTextColor(217,119,6);
        else if (isDom) doc.setTextColor(220,38,38);
        else doc.setTextColor(70,70,70);
        doc.text(String(dn), x+3, y+5.5);
      }

      // Nome festivo
      const fNome=festiviNomi.get(data);
      if (fNome) {
        doc.setFont('helvetica','normal'); doc.setFontSize(4.5); doc.setTextColor(217,119,6);
        doc.text(doc.splitTextToSize(fNome, COL_W-5)[0], x+2, y+7.5);
      }

      // Badge R riunione
      if (isRiu) {
        doc.setFont('helvetica','bold'); doc.setFontSize(6); doc.setTextColor(124,58,237);
        doc.text('R', x+COL_W-2, y+4.5, {align:'right'});
      }

      // Card turni
      const dayTurni=turniPerGiorno.get(data)??[];
      let cardY=y+DAY_H;
      for (const t of dayTurni) {
        const cardX=x+1.5, cardW=COL_W-3;
        let bgR=254,bgG=226,bgB=226, bR=239,bG=68,bB=68, tR=185,tG=28,tB=28;
        let lbl='! Da coprire';
        if (t.dipendenteId) {
          const dip=dipendenti.find(d=>d.id===t.dipendenteId);
          const nome=dip?.cognome??'';
          if (t.fascia==='M') {
            bgR=209;bgG=250;bgB=229; bR=16;bG=185;bB=129; tR=4;tG=120;tB=87; lbl=`M ${nome}`;
          } else if (t.fascia==='P') {
            bgR=238;bgG=242;bgB=255; bR=99;bG=102;bB=241; tR=67;tG=56;tB=202; lbl=`P ${nome}`;
          } else if (t.fascia==='L') {
            bgR=254;bgG=243;bgB=199; bR=245;bG=158;bB=11; tR=146;tG=64;tB=14; lbl=`L ${nome}`;
          }
        }
        doc.setFillColor(bgR,bgG,bgB); doc.rect(cardX,cardY,cardW,CARD_H-1,'F');
        doc.setFillColor(bR,bG,bB);    doc.rect(cardX,cardY,1,CARD_H-1,'F');
        doc.setFont('helvetica','bold'); doc.setFontSize(6.5); doc.setTextColor(tR,tG,tB);
        doc.text(doc.splitTextToSize(lbl,cardW-2.5)[0]??lbl, cardX+2, cardY+(CARD_H-1)/2+1.2);
        cardY+=CARD_H;
      }
    }
    return y+rowH;
  };

  // ── INTESTAZIONE (solo pagina 1) ─────────────────────────
  let y=MT;
  doc.setFont('helvetica','bold'); doc.setFontSize(13); doc.setTextColor(99,102,241);
  doc.text('Gestione Turni', cx, y+6, {align:'center'}); y+=8;
  doc.setFont('helvetica','normal'); doc.setFontSize(10); doc.setTextColor(100,100,100);
  doc.text('Turni mensili del servizio', cx, y+4, {align:'center'}); y+=6;
  doc.setFont('helvetica','bold'); doc.setFontSize(15); doc.setTextColor(20,20,20);
  doc.text(`Calendario Turni — UDS ${uds}`, cx, y+5, {align:'center'}); y+=7;
  doc.setFont('helvetica','normal'); doc.setFontSize(11); doc.setTextColor(100,100,100);
  doc.text(`${MESI[mese-1]} ${anno} — Rev ${revision}`, cx, y+5, {align:'center'}); y+=6;
  doc.setFontSize(8); doc.setTextColor(160,160,160);
  doc.text(`Generato il ${oggi.toLocaleString('it-IT')}`, cx, y+4, {align:'center'}); y+=6;
  doc.setDrawColor(99,102,241); doc.setLineWidth(0.5);
  doc.line(ML,y,PW-MR,y); y+=3;

  // ── GRIGLIA SETTIMANALE ──────────────────────────────────
  y=drawColHeaders(y);
  for (let wi=0; wi<weeks.length; wi++) {
    const rh=weekRowH(wi);
    if (PH-MB-y < rh) { doc.addPage(); y=MT; y=drawColHeaders(y); }
    y=drawWeekRow(weeks[wi], rh, y);
  }

  // ── LEGENDA ─────────────────────────────────────────────
  if (PH-MB-y < 10) { doc.addPage(); y=MT; }
  y+=3;
  const legends: [number,number,number,string][] = [
    [209,250,229,'M = Mattina (07:30-14:00)'],
    [238,242,255,'P = Pomeriggio (14:00-20:30)'],
    [254,243,199,'L = Lunga (07:30-20:30)'],
    [254,226,226,'! = Turno Critico'],
    [245,243,255,'R = Giorno riunione (13:00-15:00)'],
  ];
  doc.setFont('helvetica','normal'); doc.setFontSize(6.5); doc.setTextColor(60,60,60);
  let lx=ML;
  for (const [r,g,b,txt] of legends) {
    doc.setFillColor(r,g,b); doc.rect(lx,y,3,3,'F');
    doc.setDrawColor(180,180,180); doc.setLineWidth(0.12); doc.rect(lx,y,3,3);
    doc.text(txt, lx+4.5, y+2.3); lx+=54;
  }
  y+=8;

  // ── FIRME ────────────────────────────────────────────────
  if (PH-MB-y < 22) { doc.addPage(); y=MT; }
  const c1=ML+CW*0.22, c2=ML+CW*0.73;
  doc.setFont('helvetica','normal'); doc.setFontSize(8); doc.setTextColor(80,80,80);
  doc.text('Il Coordinatore', c1, y, {align:'center'});
  doc.text('Il Coordinatore', c2, y, {align:'center'});
  doc.setDrawColor(100,100,100); doc.setLineWidth(0.3);
  doc.line(c1-28,y+10,c1+28,y+10); doc.line(c2-28,y+10,c2+28,y+10);
  doc.setFont('helvetica','bold'); doc.setFontSize(8); doc.setTextColor(30,30,30);
  doc.text('Coordinatore 1', c1, y+15, {align:'center'});
  doc.text('Coordinatore 2', c2, y+15, {align:'center'});

  // ── FOOTER (tutte le pagine) ─────────────────────────────
  const totalPages=doc.getNumberOfPages();
  for (let p=1; p<=totalPages; p++) {
    doc.setPage(p);
    const fy=PH-MB+2;
    doc.setDrawColor(200,200,200); doc.setLineWidth(0.3);
    doc.line(ML,fy-3,PW-MR,fy-3);
    doc.setFont('helvetica','normal'); doc.setFontSize(7); doc.setTextColor(120,120,120);
    doc.text(`Gestione Turni — UDS ${uds}`, ML, fy);
    doc.text(`${MESI[mese-1]} ${anno}`, cx, fy, {align:'center'});
    doc.text(`Pag. ${p} / ${totalPages}`, PW-MR, fy, {align:'right'});
  }

  // ── SAVE ─────────────────────────────────────────────────
  const filename=`Turni_${MESI[mese-1]}${anno}_UDS${uds}_Rev${revision}.pdf`;
  if ('showSaveFilePicker' in window) {
    try {
      const handle=await (window as any).showSaveFilePicker({
        suggestedName: filename,
        types:[{description:'PDF',accept:{'application/pdf':['.pdf']}}],
      });
      const writable=await handle.createWritable();
      await writable.write(doc.output('blob'));
      await writable.close();
      callbacks?.onEnd?.();
      return;
    } catch { /* cancelled */ }
  }
  doc.save(filename);
  callbacks?.onEnd?.();
}
