import jsPDF from 'jspdf'
import html2canvas from 'html2canvas'
import type { TurnoCalendario, Dipendente } from '../types'

// ── Brand colors ──────────────────────────────────────────────────────────────
type RGB = [number, number, number]
const IND:   RGB = [99, 102, 241]
const INDL:  RGB = [238, 242, 255]
const SLATE: RGB = [30, 41, 59]
const GRAY:  RGB = [107, 114, 128]
const GREEN: RGB = [16, 185, 129]
const GREENL:RGB = [209, 250, 229]
const AMBER: RGB = [245, 158, 11]
const AMBERL:RGB = [254, 243, 199]

const M  = 15
const PW = 210
const CW = PW - M * 2

const MESI = ['Gennaio','Febbraio','Marzo','Aprile','Maggio','Giugno',
              'Luglio','Agosto','Settembre','Ottobre','Novembre','Dicembre']

// ── Toast ─────────────────────────────────────────────────────────────────────
function showToast(msg: string, ms = 0): () => void {
  const el = Object.assign(document.createElement('div'), { textContent: msg })
  Object.assign(el.style, {
    position: 'fixed', bottom: '24px', right: '24px', zIndex: '9999',
    background: '#6366F1', color: '#fff', padding: '10px 18px',
    borderRadius: '12px', fontSize: '14px', fontWeight: '500',
    boxShadow: '0 4px 16px rgba(0,0,0,.25)',
  })
  document.body.appendChild(el)
  const rm = () => el.remove()
  if (ms) setTimeout(rm, ms)
  return rm
}

// ── Capture ───────────────────────────────────────────────────────────────────
async function catturaSchemata(id: string): Promise<string | null> {
  const el = document.getElementById(id)
  if (!el) return null
  try {
    const c = await html2canvas(el, { scale: 1.5, useCORS: true, backgroundColor: '#ffffff' })
    return c.toDataURL('image/jpeg', 0.85)
  } catch {
    return null
  }
}

// ── PDF helpers ───────────────────────────────────────────────────────────────
function aggiungiHeader(pdf: jsPDF, page: number): void {
  pdf.setFillColor(...IND); pdf.rect(0, 0, PW, 15, 'F')
  pdf.setTextColor(255, 255, 255); pdf.setFont('helvetica', 'bold'); pdf.setFontSize(8)
  pdf.text('Gestione Turni', M, 10)
  pdf.setFont('helvetica', 'normal')
  pdf.text(`Manuale Utente v1.0  |  Pag. ${page}`, PW - M, 10, { align: 'right' })
}

function aggiungiFooter(pdf: jsPDF, page: number, tot: number): void {
  pdf.setDrawColor(...IND); pdf.setLineWidth(0.3); pdf.line(M, 282, PW - M, 282)
  pdf.setTextColor(...GRAY); pdf.setFont('helvetica', 'normal'); pdf.setFontSize(7)
  pdf.text('Gestione Turni', M, 287)
  pdf.text(`Pag. ${page} / ${tot}`, PW - M, 287, { align: 'right' })
}

type DocState = { page: number }

function nuovaPagina(pdf: jsPDF, state: DocState): number {
  pdf.addPage(); state.page++; aggiungiHeader(pdf, state.page); return 35
}

function checkSaltoPagina(pdf: jsPDF, y: number, spazio: number, state: DocState): number {
  return y + spazio > 272 ? nuovaPagina(pdf, state) : y
}

function aggiungiTitoloSezione(pdf: jsPDF, titolo: string, y: number): number {
  pdf.setFillColor(...IND); pdf.roundedRect(M, y - 5, 6, 7, 1, 1, 'F')
  pdf.setTextColor(255, 255, 255); pdf.setFont('helvetica', 'bold'); pdf.setFontSize(7)
  pdf.text('§', M + 3, y, { align: 'center' })
  pdf.setTextColor(...SLATE); pdf.setFont('helvetica', 'bold'); pdf.setFontSize(16)
  pdf.text(titolo, M + 10, y)
  pdf.setDrawColor(...IND); pdf.setLineWidth(0.5); pdf.line(M, y + 3, PW - M, y + 3)
  return y + 12
}

function aggiungiSottoTitolo(pdf: jsPDF, testo: string, y: number): number {
  pdf.setTextColor(...IND); pdf.setFont('helvetica', 'bold'); pdf.setFontSize(11)
  pdf.text(`• ${testo}`, M, y)
  return y + 8
}

function aggiungiTesto(pdf: jsPDF, testo: string, y: number, maxWidth = CW): number {
  pdf.setTextColor(...SLATE); pdf.setFont('helvetica', 'normal'); pdf.setFontSize(10)
  const lines = pdf.splitTextToSize(testo, maxWidth) as string[]
  pdf.text(lines, M, y)
  return y + lines.length * 5.5
}

function aggiungiLista(pdf: jsPDF, items: string[], y: number): number {
  pdf.setFont('helvetica', 'normal'); pdf.setFontSize(10); pdf.setTextColor(...SLATE)
  for (const item of items) {
    pdf.setFillColor(...IND); pdf.circle(M + 2, y - 1.5, 1, 'F')
    const lines = pdf.splitTextToSize(item, CW - 10) as string[]
    pdf.text(lines, M + 6, y); y += lines.length * 5.5 + 1
  }
  return y + 2
}

function aggiungiListaNumerata(pdf: jsPDF, items: string[], y: number): number {
  pdf.setFontSize(10)
  items.forEach((item, i) => {
    pdf.setTextColor(...IND); pdf.setFont('helvetica', 'bold'); pdf.text(`${i + 1}.`, M, y)
    pdf.setTextColor(...SLATE); pdf.setFont('helvetica', 'normal')
    const lines = pdf.splitTextToSize(item, CW - 8) as string[]
    pdf.text(lines, M + 6, y); y += lines.length * 5.5 + 1
  })
  return y + 2
}

function aggiungiCallout(pdf: jsPDF, tipo: 'info' | 'warning' | 'tip', testo: string, y: number): number {
  const cfg: Record<'info'|'warning'|'tip', { bg: RGB; border: RGB; icon: string; label: string }> = {
    info:    { bg: INDL,   border: IND,   icon: 'i', label: 'Info' },
    warning: { bg: AMBERL, border: AMBER, icon: '!', label: 'Attenzione' },
    tip:     { bg: GREENL, border: GREEN, icon: '✓', label: 'Suggerimento' },
  }
  const c = cfg[tipo]
  const lines = pdf.splitTextToSize(testo, CW - 16) as string[]
  const h = lines.length * 5 + 14
  pdf.setFillColor(...c.bg); pdf.roundedRect(M, y, CW, h, 3, 3, 'F')
  pdf.setDrawColor(...c.border); pdf.setLineWidth(0.5); pdf.roundedRect(M, y, CW, h, 3, 3, 'S')
  pdf.setFillColor(...c.border); pdf.circle(M + 5, y + 6, 3, 'F')
  pdf.setTextColor(255, 255, 255); pdf.setFont('helvetica', 'bold'); pdf.setFontSize(7)
  pdf.text(c.icon, M + 5, y + 7.5, { align: 'center' })
  pdf.setTextColor(...c.border); pdf.setFont('helvetica', 'bold'); pdf.setFontSize(9)
  pdf.text(c.label, M + 11, y + 7)
  pdf.setTextColor(...SLATE); pdf.setFont('helvetica', 'normal'); pdf.setFontSize(9)
  pdf.text(lines, M + 8, y + 13)
  return y + h + 4
}

function aggiungiImmagine(pdf: jsPDF, dataUrl: string | null, y: number, larghezza = CW): number {
  if (!dataUrl) {
    pdf.setFillColor(243, 244, 246); pdf.roundedRect(M, y, larghezza, 28, 3, 3, 'F')
    pdf.setDrawColor(209, 213, 219); pdf.setLineWidth(0.3); pdf.roundedRect(M, y, larghezza, 28, 3, 3, 'S')
    pdf.setTextColor(...GRAY); pdf.setFont('helvetica', 'italic'); pdf.setFontSize(9)
    pdf.text('Schermata non disponibile', M + larghezza / 2, y + 16, { align: 'center' })
    return y + 32
  }
  const imgH = 58
  pdf.addImage(dataUrl, 'JPEG', M, y, larghezza, imgH)
  pdf.setDrawColor(209, 213, 219); pdf.setLineWidth(0.3); pdf.rect(M, y, larghezza, imgH, 'S')
  return y + imgH + 4
}

function aggiungiTabella(
  pdf: jsPDF, headers: string[], rows: string[][], y: number, colWidths?: number[]
): number {
  const widths = colWidths ?? headers.map(() => CW / headers.length)
  const rowH = 8
  // header
  pdf.setFillColor(...IND); pdf.roundedRect(M, y, CW, 9, 2, 2, 'F')
  pdf.setTextColor(255, 255, 255); pdf.setFont('helvetica', 'bold'); pdf.setFontSize(8)
  let x = M + 2
  for (let i = 0; i < headers.length; i++) { pdf.text(headers[i], x, y + 6); x += widths[i] }
  y += 9
  // rows
  pdf.setFont('helvetica', 'normal'); pdf.setFontSize(8.5)
  rows.forEach((row, ri) => {
    if (ri % 2 === 0) { pdf.setFillColor(...INDL); pdf.rect(M, y, CW, rowH, 'F') }
    pdf.setTextColor(...SLATE); x = M + 2
    for (let i = 0; i < headers.length; i++) {
      const cell = pdf.splitTextToSize(row[i] ?? '', widths[i] - 3) as string[]
      pdf.text(cell[0] ?? '', x, y + 5.5); x += widths[i]
    }
    y += rowH
  })
  pdf.setDrawColor(209, 213, 219); pdf.setLineWidth(0.2)
  pdf.rect(M, y - rows.length * rowH - 9, CW, rows.length * rowH + 9, 'S')
  return y + 4
}

// ── Main ──────────────────────────────────────────────────────────────────────
export async function generateManualePDF(
  _turni: TurnoCalendario[],
  _dipendenti: Dipendente[],
  selectedMonth: number,
  selectedYear: number
): Promise<void> {
  const rmToast = showToast('Generazione manuale in corso...')

  const [imgDash, imgCal, imgMatrix, imgIndisp, imgPers, imgIncompat, imgReport, imgImpost] =
    await Promise.all([
      catturaSchemata('dashboard-section'),
      catturaSchemata('calendar-section'),
      catturaSchemata('matrix-section'),
      catturaSchemata('unavailability-section'),
      catturaSchemata('employees-section'),
      catturaSchemata('incompatibilities-section'),
      catturaSchemata('reports-section'),
      catturaSchemata('settings-section'),
    ])

  rmToast()

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' })
  const st: DocState = { page: 1 }
  const meseNome = MESI[(selectedMonth - 1) % 12]
  let y = 0

  // ── PAGINA 1 — COPERTINA ─────────────────────────────────────────────────
  doc.setFillColor(...IND); doc.rect(0, 0, PW, 297, 'F')
  // Logo
  doc.setFillColor(255, 255, 255); doc.roundedRect(PW / 2 - 20, 25, 40, 40, 5, 5, 'F')
  doc.setTextColor(...IND); doc.setFont('helvetica', 'bold'); doc.setFontSize(28)
  doc.text('T', PW / 2, 52, { align: 'center' })
  // Titoli copertura
  doc.setTextColor(255, 255, 255); doc.setFont('helvetica', 'bold'); doc.setFontSize(14)
  doc.text('GESTIONE TURNI', PW / 2, 78, { align: 'center' })
  doc.setFont('helvetica', 'normal'); doc.setFontSize(10)
  doc.text('Turni mensili del servizio', PW / 2, 86, { align: 'center' })
  // Riquadro bianco centrale
  doc.setFillColor(255, 255, 255); doc.roundedRect(15, 108, 180, 80, 6, 6, 'F')
  doc.setTextColor(...SLATE); doc.setFont('helvetica', 'bold'); doc.setFontSize(10)
  doc.text('MANUALE UTENTE', PW / 2, 122, { align: 'center' })
  doc.setTextColor(...IND); doc.setFont('helvetica', 'bold'); doc.setFontSize(26)
  doc.text('App Gestione Turni', PW / 2, 138, { align: 'center' })
  doc.setDrawColor(...IND); doc.setLineWidth(0.5); doc.line(25, 143, PW - 25, 143)
  doc.setTextColor(...GRAY); doc.setFont('helvetica', 'italic'); doc.setFontSize(11)
  doc.text("Guida completa all'utilizzo del sistema", PW / 2, 152, { align: 'center' })
  // Fondo
  doc.setTextColor(255, 255, 255); doc.setFont('helvetica', 'normal'); doc.setFontSize(9)
  doc.text(`Versione 1.0 — ${meseNome} ${selectedYear}`, PW / 2, 270, { align: 'center' })
  doc.text('Documento riservato ad uso interno', PW / 2, 278, { align: 'center' })

  // ── PAGINA 2 — INDICE ─────────────────────────────────────────────────────
  doc.addPage(); st.page = 2; aggiungiHeader(doc, st.page)
  doc.setTextColor(...SLATE); doc.setFont('helvetica', 'bold'); doc.setFontSize(20)
  doc.text('Indice dei Contenuti', M, 32)
  doc.setDrawColor(...IND); doc.setLineWidth(0.3); doc.line(M, 35, PW - M, 35)

  const toc = [
    { num: '01', title: 'Introduzione',                      page: 3  },
    { num: '02', title: 'Dashboard — Pannello di Controllo', page: 4  },
    { num: '03', title: 'Calendario Turni',                  page: 6  },
    { num: '04', title: 'Gestione Indisponibilità',          page: 9  },
    { num: '05', title: 'Gestione Personale',                page: 11 },
    { num: '06', title: 'Incompatibilità Personali',         page: 13 },
    { num: '07', title: 'Statistiche e Report',              page: 14 },
    { num: '08', title: 'Impostazioni',                      page: 16 },
    { num: '09', title: 'Algoritmo di Generazione',          page: 18 },
    { num: '10', title: 'Backup e Ripristino',               page: 20 },
    { num: '11', title: 'Scorciatoie da Tastiera',           page: 21 },
  ]

  y = 46
  for (const e of toc) {
    doc.setFillColor(...IND); doc.roundedRect(M, y - 5, 10, 6.5, 1, 1, 'F')
    doc.setTextColor(255, 255, 255); doc.setFont('helvetica', 'bold'); doc.setFontSize(7)
    doc.text(e.num, M + 5, y, { align: 'center' })
    doc.setTextColor(...SLATE); doc.setFont('helvetica', 'normal'); doc.setFontSize(11)
    doc.text(e.title, M + 14, y)
    const titleW = doc.getTextWidth(e.title)
    const numW   = doc.getTextWidth(String(e.page))
    const gap    = CW - 14 - titleW - numW - 8
    if (gap > 4) {
      doc.setTextColor(...GRAY); doc.setFontSize(9)
      doc.text('.'.repeat(Math.floor(gap / doc.getTextWidth('.'))), M + 14 + titleW + 3, y)
    }
    doc.setTextColor(...GRAY); doc.setFont('helvetica', 'bold'); doc.setFontSize(11)
    doc.text(String(e.page), PW - M, y, { align: 'right' })
    doc.link(M, y - 5, CW, 7, { pageNumber: e.page })
    y += 12
  }

  // ── PAGINA 3 — INTRODUZIONE ───────────────────────────────────────────────
  doc.addPage(); st.page++; aggiungiHeader(doc, st.page)
  y = aggiungiTitoloSezione(doc, '01. Introduzione', 32)
  y = aggiungiSottoTitolo(doc, "Cos'è l'App Gestione Turni", y)
  y = aggiungiTesto(doc, "L'App Gestione Turni è un sistema desktop per la gestione automatica dei turni mensili di un servizio con più operatori. L'applicazione funziona completamente offline: nessun dato viene trasmesso a server esterni e tutti i dati rimangono sul PC in uso.", y)
  y += 4
  y = aggiungiSottoTitolo(doc, 'Caratteristiche principali', y)
  y = aggiungiLista(doc, [
    'Generazione automatica turni con algoritmo intelligente a 4 fasi',
    'Gestione di 2 Unità di Servizio (UDS 1 e UDS 2)',
    'Controllo automatico vincoli contrattuali (9 filtri HARD)',
    'Export calendario in PDF per ogni UDS',
    'Report statistiche equità distribuzione turni',
    'Backup e ripristino completo dei dati in formato JSON',
  ], y)
  y += 2
  y = aggiungiCallout(doc, 'info', "L'app parte con un elenco del personale vuoto. I dati possono essere modificati dalla sezione Gestione Personale.", y)
  y += 3
  y = aggiungiSottoTitolo(doc, 'Requisiti di sistema', y)
  y = aggiungiTabella(doc, ['Componente', 'Requisito'], [
    ['Sistema operativo', 'Windows 10 o superiore'],
    ['RAM minima', '4 GB'],
    ['Spazio disco', '500 MB'],
    ['Connessione internet', 'Non richiesta per uso normale'],
    ['Connessione internet', 'Richiesta solo per aggiornamenti software'],
  ], y, [65, CW - 65])
  y += 4
  y = checkSaltoPagina(doc, y, 65, st)
  y = aggiungiImmagine(doc, imgDash, y)

  // ── PAGINE 4-5 — DASHBOARD ────────────────────────────────────────────────
  doc.addPage(); st.page++; aggiungiHeader(doc, st.page)
  y = aggiungiTitoloSezione(doc, '02. Dashboard — Pannello di Controllo', 32)
  y = aggiungiTesto(doc, "La Dashboard è la schermata principale dell'applicazione. Fornisce una panoramica immediata della situazione turni del mese corrente.", y)
  y += 3
  y = checkSaltoPagina(doc, y, 65, st)
  y = aggiungiImmagine(doc, imgDash, y)
  doc.setTextColor(...GRAY); doc.setFont('helvetica', 'italic'); doc.setFontSize(8)
  doc.text('Fig. 1 — Dashboard principale', PW / 2, y, { align: 'center' }); y += 6
  y = checkSaltoPagina(doc, y, 40, st)
  y = aggiungiSottoTitolo(doc, 'Le 3 KPI Card', y)
  y = aggiungiTabella(doc, ['Indicatore', 'Descrizione'], [
    ['Personale Attivo (verde)',   'Numero di dipendenti attivi sul totale registrati'],
    ['Copertura Turni (indigo)',   'Percentuale slot coperti sul totale del mese (es. 97%)'],
    ['Turni Critici (rosso)',      'Slot non assegnati che richiedono intervento manuale'],
  ], y, [60, CW - 60])
  y += 4
  y = checkSaltoPagina(doc, y, 35, st)
  y = aggiungiSottoTitolo(doc, 'Azioni Rapide', y)
  y = aggiungiLista(doc, [
    '▶ Genera Turni — Avvia la generazione automatica del calendario mensile',
    '+ Aggiungi Dipendente — Apre il form per creare un nuovo dipendente',
    '✓ Verifica Integrità — Controlla la coerenza dei dati (dipendenti, turni, indisponibilità)',
    '↓ Backup Dati — Esporta un backup JSON completo di tutti i dati',
  ], y)
  y += 2
  y = checkSaltoPagina(doc, y, 25, st)
  y = aggiungiCallout(doc, 'warning', "Prima di generare i turni, assicurarsi di aver inserito tutte le indisponibilità del mese. Le indisponibilità inserite dopo la generazione non vengono applicate automaticamente.", y)
  y += 3
  y = checkSaltoPagina(doc, y, 20, st)
  y = aggiungiSottoTitolo(doc, 'Turni di Oggi', y)
  y = aggiungiTesto(doc, "La sezione mostra in tempo reale chi lavora nella giornata odierna, diviso per UDS 1 e UDS 2, con le fasce Mattina, Pomeriggio e Lunga (se presente).", y)
  y += 3
  y = checkSaltoPagina(doc, y, 20, st)
  y = aggiungiSottoTitolo(doc, 'Registro Operazioni Recenti', y)
  y = aggiungiTesto(doc, "Feed in tempo reale delle ultime 10 operazioni eseguite con timestamp in ora italiana.", y)

  // ── PAGINE 6-8 — CALENDARIO ───────────────────────────────────────────────
  doc.addPage(); st.page++; aggiungiHeader(doc, st.page)
  y = aggiungiTitoloSezione(doc, '03. Calendario Turni', 32)
  y = aggiungiTesto(doc, "Il Calendario è la sezione principale per la visualizzazione e modifica dei turni mensili. Offre due modalità di visualizzazione e filtri avanzati.", y)
  y += 3
  y = aggiungiSottoTitolo(doc, 'Toolbar di Navigazione', y)
  y = checkSaltoPagina(doc, y, 62, st)
  y = aggiungiImmagine(doc, imgCal, y)
  y = aggiungiLista(doc, [
    '← → Navigazione mese precedente/successivo',
    'UDS 1+2 / UDS 1 / UDS 2 — Filtra per unità di servizio',
    'Calendario / Matrix — Cambia modalità di visualizzazione',
    'Tutti / M / P / L — Filtra per fascia turno',
    'Critici — Mostra solo turni da coprire urgentemente',
    'Cerca nome — Ricerca dipendente per nome',
  ], y)
  y += 2
  y = checkSaltoPagina(doc, y, 30, st)
  y = aggiungiSottoTitolo(doc, 'Vista Calendario', y)
  y = aggiungiTesto(doc, "Mostra il mese in formato griglia settimanale. Ogni giorno contiene le card dei turni assegnati.", y)
  y += 2
  y = checkSaltoPagina(doc, y, 62, st)
  y = aggiungiImmagine(doc, imgCal, y)
  y = checkSaltoPagina(doc, y, 45, st)
  y = aggiungiTabella(doc, ['Colore card', 'Significato'], [
    ['Verde (emerald)',            'M = Mattina (07:30–14:00)'],
    ['Indigo',                     'P = Pomeriggio (14:00–20:30)'],
    ['Amber',                      'L = Lunga (07:30–20:30, 13 ore)'],
    ['Rosso pulsante',             '⚠ Turno Critico — slot non assegnato da coprire'],
    ['Bordo viola',                'Lunedì con riunione settimanale'],
  ], y, [60, CW - 60])
  y += 4
  y = checkSaltoPagina(doc, y, 30, st)
  y = aggiungiSottoTitolo(doc, 'Vista Matrix', y)
  y = aggiungiTesto(doc, "Mostra una tabella con i dipendenti in riga e i giorni in colonna. Utile per una visione d'insieme di tutto il mese.", y)
  y += 2
  y = checkSaltoPagina(doc, y, 62, st)
  y = aggiungiImmagine(doc, imgMatrix, y)
  y = checkSaltoPagina(doc, y, 35, st)
  y = aggiungiSottoTitolo(doc, 'Assegnazione e Modifica Turni', y)
  y = aggiungiTesto(doc, "Cliccando su uno slot del calendario si apre il modal di gestione.", y)
  y += 2
  y = aggiungiLista(doc, [
    'Assegnare un dipendente a uno slot vuoto',
    'Sostituire il dipendente già assegnato',
    "Rimuovere l'assegnazione (slot → critico)",
    'Scambiare M ↔ P tra due persone nello stesso giorno',
    'Visualizzare tutti i turni del giorno',
  ], y)
  y += 2
  y = checkSaltoPagina(doc, y, 25, st)
  y = aggiungiCallout(doc, 'tip', "I candidati nel modal sono ordinati per: 1) Ore fatte nel mese (meno = prima posizione), 2) Sostituzioni effettuate (meno = meglio), 3) Giorni festivi lavorati (meno = meglio). Verde = consigliato, Giallo = nella media, Rosso = meno consigliato.", y)
  y += 3
  y = checkSaltoPagina(doc, y, 50, st)
  y = aggiungiSottoTitolo(doc, 'Pulsanti Azione', y)
  y = aggiungiTabella(doc, ['Azione', 'Descrizione'], [
    ['Undo (Ctrl+Z)',     'Annulla ultima operazione (stack 50 passi)'],
    ['Redo (Ctrl+Y)',     'Ripristina operazione annullata'],
    ['Salva Revisione',  'Incrementa Rev N visibile in header (es. Rev 0 → Rev 1)'],
    ['PDF UDS 1 / UDS 2','Genera PDF calendario per unità di servizio selezionata'],
    ['Azzera',           'Cancella tutti i turni del mese corrente'],
  ], y, [50, CW - 50])
  y += 4
  y = checkSaltoPagina(doc, y, 20, st)
  y = aggiungiCallout(doc, 'warning', "Il pulsante Azzera cancella tutti i turni del mese corrente. L'operazione non è reversibile con Undo.", y)
  y += 3
  y = checkSaltoPagina(doc, y, 45, st)
  y = aggiungiSottoTitolo(doc, 'Giorni Speciali', y)
  y = aggiungiTabella(doc, ['Tipo giorno', 'Comportamento'], [
    ['Domenica (rosso chiaro)',   '2M+2P per UDS (o 1M+1P+1L se disponibile)'],
    ['Festivo (amber chiaro)',    'Come domenica. Nome festivo indicato nella cella'],
    ['Oggi (cerchio indigo)',     'Giorno corrente evidenziato con bordo indigo'],
    ['Riunione lunedì (viola)',   'Straordinari automatici: M+0.5h, P+1h, L+1h'],
  ], y, [58, CW - 58])

  // ── PAGINE 9-10 — INDISPONIBILITÀ ─────────────────────────────────────────
  doc.addPage(); st.page++; aggiungiHeader(doc, st.page)
  y = aggiungiTitoloSezione(doc, '04. Gestione Indisponibilità', 32)
  y = aggiungiTesto(doc, "La sezione Indisponibilità permette di registrare le assenze dei dipendenti. Le indisponibilità vengono considerate dall'algoritmo come vincolo HARD (non violabile).", y)
  y += 3
  y = checkSaltoPagina(doc, y, 62, st)
  y = aggiungiImmagine(doc, imgIndisp, y)
  y = checkSaltoPagina(doc, y, 40, st)
  y = aggiungiSottoTitolo(doc, 'Inserimento Indisponibilità', y)
  y = aggiungiLista(doc, [
    'Dipendente — seleziona dalla lista dropdown',
    'Tipo assenza: Ferie (verde), Permesso (viola), Malattia (rosso), Legge 104 (amber), Altro (grigio)',
    'Data inizio e data fine del periodo di assenza',
    'Note opzionali per annotazioni aggiuntive',
  ], y)
  y += 2
  y = checkSaltoPagina(doc, y, 22, st)
  y = aggiungiCallout(doc, 'tip', "Per inserire più giorni consecutivi usa i campi data inizio e data fine. L'app inserirà automaticamente tutti i giorni dell'intervallo senza doverli aggiungere uno per uno.", y)
  y += 3
  y = checkSaltoPagina(doc, y, 20, st)
  y = aggiungiSottoTitolo(doc, 'Navigazione Mensile', y)
  y = aggiungiTesto(doc, "Usa le frecce ← → sopra la griglia per navigare tra i mesi. Puoi visualizzare le indisponibilità di mesi futuri o passati indipendentemente dal mese del calendario turni.", y)
  y += 3
  y = checkSaltoPagina(doc, y, 20, st)
  y = aggiungiSottoTitolo(doc, 'Griglia Mensile', y)
  y = aggiungiTesto(doc, "La griglia mostra tutti i dipendenti in riga e i giorni del mese in colonna. Le celle colorate indicano i giorni di assenza per tipo.", y)
  y += 3
  y = checkSaltoPagina(doc, y, 20, st)
  y = aggiungiSottoTitolo(doc, 'Rimozione Indisponibilità', y)
  y = aggiungiTesto(doc, "Clicca 'Gestisci giorni' per aprire il modal di rimozione. Deseleziona i giorni da rimuovere e clicca 'Rimuovi'.", y)

  // ── PAGINE 11-12 — PERSONALE ──────────────────────────────────────────────
  doc.addPage(); st.page++; aggiungiHeader(doc, st.page)
  y = aggiungiTitoloSezione(doc, '05. Gestione Personale', 32)
  y = aggiungiTesto(doc, "La sezione Personale permette di gestire l'anagrafica completa dei dipendenti con tutte le loro caratteristiche contrattuali.", y)
  y += 3
  y = checkSaltoPagina(doc, y, 62, st)
  y = aggiungiImmagine(doc, imgPers, y)
  y = checkSaltoPagina(doc, y, 20, st)
  y = aggiungiSottoTitolo(doc, 'Lista Dipendenti', y)
  y = aggiungiTesto(doc, "Ogni dipendente mostra: nome, badge ruolo colorato, UDS assegnata, icona genere, pulsanti Modifica ed Elimina.", y)
  y += 4
  y = checkSaltoPagina(doc, y, 90, st)
  y = aggiungiSottoTitolo(doc, 'Campi del Form', y)
  y = aggiungiTabella(doc, ['Campo', 'Descrizione'], [
    ['Nome e Cognome',             'Obbligatori. Identificano il dipendente.'],
    ['Ruolo',                      'Coordinatore / Assistente Sociale / Educatore / Operatore / Sostituto'],
    ['Genere',                     'Uomo / Donna (icona nella lista)'],
    ['UDS',                        'UDS 1 / UDS 2 / Entrambe — unità di servizio'],
    ['Ore contratto settimanali',  'Determina budget turni: floor(ore / 6.5) turni/settimana'],
    ['Fa Mattine',                 'Se attivo: assegnabile a turni M (Mattina)'],
    ['Fa Pomeriggi',               'Se attivo: assegnabile a turni P (Pomeriggio)'],
    ['Può fare Lunga (13h)',       'Se attivo: assegnabile a turni L (Lunga)'],
    ['È Sostituto cooperativa',    'Nessun limite domeniche, budget, giorni consecutivi'],
    ['Domenica Fissa',             'Solo sostituti: ordine domenica fissa nel mese (1-5)'],
    ['Banca Ore Iniziale',         'Saldo di partenza in banca ore'],
    ['Tetto Banca Ore',            'Massimo ore accumulabili'],
    ['Dipendente Attivo',          'Se disattivo: escluso dalla generazione (storico conservato)'],
  ], y, [60, CW - 60])
  y += 4
  y = checkSaltoPagina(doc, y, 25, st)
  y = aggiungiCallout(doc, 'info', "Budget settimanale automatico: floor(ore contratto / 6.5). Es: 36h → 5 turni/sett. I coordinatori hanno sempre 3 turni fissi indipendentemente dalle ore.", y)
  y += 3
  y = checkSaltoPagina(doc, y, 62, st)
  y = aggiungiImmagine(doc, imgPers, y)

  // ── PAGINA 13 — INCOMPATIBILITÀ ───────────────────────────────────────────
  doc.addPage(); st.page++; aggiungiHeader(doc, st.page)
  y = aggiungiTitoloSezione(doc, '06. Incompatibilità Personali', 32)
  y = aggiungiTesto(doc, "Le incompatibilità definiscono coppie di dipendenti che non possono lavorare nello stesso slot nello stesso giorno.", y)
  y += 3
  y = checkSaltoPagina(doc, y, 62, st)
  y = aggiungiImmagine(doc, imgIncompat, y)
  y = aggiungiSottoTitolo(doc, 'Aggiunta Incompatibilità', y)
  y = aggiungiTesto(doc, "Seleziona il dipendente A e il dipendente B dal dropdown, poi clicca Aggiungi. L'incompatibilità è automaticamente bidirezionale: aggiungere A→B aggiunge anche B→A.", y)
  y += 3
  y = checkSaltoPagina(doc, y, 22, st)
  y = aggiungiCallout(doc, 'info', "Incompatibilità predefinita: Coordinatore 1 e Coordinatore 2 non possono lavorare nello stesso slot (sono entrambi coordinatori).", y)
  y += 3
  y = checkSaltoPagina(doc, y, 22, st)
  y = aggiungiCallout(doc, 'warning', "Le incompatibilità vengono rispettate dall'algoritmo automatico. In caso di assegnazione manuale viene mostrato un avviso ma è possibile procedere ugualmente.", y)

  // ── PAGINE 14-15 — REPORT ─────────────────────────────────────────────────
  doc.addPage(); st.page++; aggiungiHeader(doc, st.page)
  y = aggiungiTitoloSezione(doc, '07. Statistiche e Report', 32)
  y = aggiungiTesto(doc, "La sezione Report mostra le statistiche di equità nella distribuzione dei turni tra i dipendenti.", y)
  y += 3
  y = checkSaltoPagina(doc, y, 62, st)
  y = aggiungiImmagine(doc, imgReport, y)
  y = checkSaltoPagina(doc, y, 90, st)
  y = aggiungiSottoTitolo(doc, 'Colonne della Tabella', y)
  y = aggiungiTabella(doc, ['Colonna', 'Descrizione'], [
    ['Dipendente',      'Nome e cognome del dipendente'],
    ['Ruolo',           'Ruolo contrattuale'],
    ['M / P / L',       'Turni Mattina / Pomeriggio / Lunga nel mese'],
    ['Tot',             'Totale turni effettuati nel mese'],
    ['Ore Lav.',        'Ore lavorate (M=6.5h, P=6.5h, L=13h)'],
    ['Ore Riu.',        'Straordinari da riunioni lunedì'],
    ['Ore Tot.',        'Ore lavorate + ore riunioni'],
    ['Budget',          'Budget mensile stimato dalle ore contratto'],
    ['Surplus/Deficit', 'Ore extra (+verde) o mancanti (-rosso) vs. budget'],
    ['Dom.',            'Domeniche lavorate nel mese'],
    ['Sost.',           "Sostituzioni effettuate nell'anno"],
    ['Feriali/Festivi', "Giorni feriali e festivi lavorati nell'anno"],
  ], y, [42, CW - 42])
  y += 4
  y = checkSaltoPagina(doc, y, 22, st)
  y = aggiungiCallout(doc, 'tip', "Il Surplus/Deficit indica quante ore il dipendente ha lavorato in più (verde) o in meno (rosso) rispetto al budget mensile.", y)
  y += 3
  y = checkSaltoPagina(doc, y, 20, st)
  y = aggiungiSottoTitolo(doc, 'Export CSV', y)
  y = aggiungiTesto(doc, "Il pulsante 'Export CSV' in alto a destra scarica la tabella in formato CSV compatibile con Excel. Include intestazione, totali e riepilogo del mese.", y)

  // ── PAGINE 16-17 — IMPOSTAZIONI ───────────────────────────────────────────
  doc.addPage(); st.page++; aggiungiHeader(doc, st.page)
  y = aggiungiTitoloSezione(doc, '08. Impostazioni', 32)
  y = checkSaltoPagina(doc, y, 62, st)
  y = aggiungiImmagine(doc, imgImpost, y)
  y = checkSaltoPagina(doc, y, 40, st)
  y = aggiungiSottoTitolo(doc, 'Pesi Algoritmo', y)
  y = aggiungiTesto(doc, "I pesi influenzano la priorità dei criteri durante la generazione automatica. Score più basso = candidato preferito dall'algoritmo.", y)
  y += 2
  y = aggiungiTabella(doc, ['Peso', 'Default', 'Descrizione'], [
    ['Squilibrio M/P',     '10', 'Penalizza chi ha troppe Mattine rispetto ai Pomeriggi (o viceversa)'],
    ['Rotazione Colleghi', '15', 'Penalizza chi lavora sempre con le stesse persone'],
    ['Turni Totali Mese',  '5',  'Penalizza chi ha già più turni degli altri nel mese'],
  ], y, [40, 18, CW - 58])
  y += 4
  y = checkSaltoPagina(doc, y, 22, st)
  y = aggiungiCallout(doc, 'tip', "Valori più alti = quel criterio ha più peso nella decisione. Score più basso = candidato preferito dall'algoritmo.", y)
  y += 3
  y = checkSaltoPagina(doc, y, 20, st)
  y = aggiungiSottoTitolo(doc, 'Tetto Banca Ore', y)
  y = aggiungiTesto(doc, "Valore massimo di ore accumulabili in banca ore per i nuovi dipendenti (default 100h).", y)
  y += 3
  y = checkSaltoPagina(doc, y, 35, st)
  y = aggiungiSottoTitolo(doc, 'Backup e Ripristino', y)
  y = aggiungiTabella(doc, ['Azione', 'Descrizione'], [
    ['Export Backup JSON',          'Salva tutti i dati in un file JSON scaricabile'],
    ['Import Backup (incolla JSON)', 'Ripristina tutti i dati da un backup precedente'],
  ], y, [65, CW - 65])
  y += 4
  y = checkSaltoPagina(doc, y, 35, st)
  y = aggiungiSottoTitolo(doc, 'Azioni Avanzate', y)
  y = aggiungiTabella(doc, ['Azione', 'Effetto'], [
    ['Semina Dati Test',  "Popola l'app con dati fittizi per testing e demo"],
    ['Reset Totale Dati', 'Cancella tutto e riparte con un elenco del personale vuoto'],
  ], y, [55, CW - 55])
  y += 4
  y = checkSaltoPagina(doc, y, 22, st)
  y = aggiungiCallout(doc, 'warning', "Reset Totale Dati è irreversibile. Esegui sempre un backup prima di procedere.", y)
  y += 3
  y = checkSaltoPagina(doc, y, 20, st)
  y = aggiungiSottoTitolo(doc, 'Scarica Manuale PDF', y)
  y = aggiungiTesto(doc, "Il pulsante genera e scarica questo manuale aggiornato con gli screenshot attuali dell'applicazione.", y)

  // ── PAGINE 18-19 — ALGORITMO ──────────────────────────────────────────────
  doc.addPage(); st.page++; aggiungiHeader(doc, st.page)
  y = aggiungiTitoloSezione(doc, '09. Algoritmo di Generazione', 32)
  y = aggiungiTesto(doc, "L'algoritmo genera automaticamente i turni del mese rispettando tutti i vincoli contrattuali e ottimizzando l'equità nella distribuzione.", y)
  y += 3
  y = checkSaltoPagina(doc, y, 50, st)
  y = aggiungiSottoTitolo(doc, 'Come avviare la generazione', y)
  y = aggiungiListaNumerata(doc, [
    'Inserire tutte le indisponibilità del mese',
    'Verificare le incompatibilità attive',
    "Cliccare 'Genera Turni' nella Dashboard",
    'Attendere il completamento (< 3 secondi)',
    'Rivedere i turni critici (se presenti)',
    'Modificare manualmente dove necessario',
    "Cliccare 'Salva Revisione'",
  ], y)
  y += 2
  y = checkSaltoPagina(doc, y, 40, st)
  y = aggiungiSottoTitolo(doc, 'Fase 0 — Preparazione', y)
  y = aggiungiTesto(doc, "L'algoritmo costruisce la griglia degli slot da riempire per ogni giorno del mese.", y)
  y += 2
  y = aggiungiTabella(doc, ['Tipo giorno', 'Slot generati'], [
    ['Giorno feriale', '2M + 2P per UDS (+ 1L opzionale per UDS)'],
    ['Domenica',       '2M + 2P per UDS (o 1M+1P+1L se disponibile)'],
    ['Festivo',        'Come domenica'],
  ], y, [50, CW - 50])
  y += 4
  y = checkSaltoPagina(doc, y, 75, st)
  y = aggiungiSottoTitolo(doc, 'I 10 Vincoli HARD', y)
  y = aggiungiTesto(doc, "Prima di assegnare un turno l'algoritmo verifica 10 regole obbligatorie. Se una fallisce il dipendente non viene considerato per quello slot.", y)
  y += 2
  y = aggiungiTabella(doc, ['#', 'Vincolo'], [
    ['1',  'Dipendente attivo (flag attivo = true)'],
    ['2',  'UDS corretta o impostata su "Entrambe"'],
    ['3',  'Nessuna indisponibilità registrata per quel giorno'],
    ['4',  'Flag fascia abilitato (fa Mattine / fa Pomeriggi / può fare Lunga)'],
    ['5',  'Non già assegnato nello stesso giorno (niente doppio turno)'],
    ['6',  'Distanza minima 11 ore dal turno precedente o successivo'],
    ['7',  'Max 7 giorni lavorativi consecutivi (sostituti esenti)'],
    ['8',  'Max 1 domenica al mese (sostituti esenti)'],
    ['9',  'Max 1 turno Lunga al mese'],
    ['10', 'Budget settimanale non superato (Lunga conta come 2 turni)'],
  ], y, [12, CW - 12])
  y += 4
  y = checkSaltoPagina(doc, y, 45, st)
  y = aggiungiSottoTitolo(doc, 'Punteggio Candidati', y)
  y = aggiungiTesto(doc, "Tra i candidati validi, vince chi ha punteggio più basso.", y)
  y += 2
  y = aggiungiTabella(doc, ['Criterio', 'Formula'], [
    ['Squilibrio M/P',     'abs(mattine - pomeriggi) × peso (default 10)'],
    ['Rotazione Colleghi', 'Volte lavorato con stessi colleghi × peso (default 15)'],
    ['Turni Totali',       'Turni già fatti nel mese × peso (default 5)'],
    ['Penalità Sostituto', '+50 punti fissi (preferire dipendenti fissi)'],
    ['Tiebreaker',         'Scelta casuale tra candidati a pari merito'],
  ], y, [52, CW - 52])
  y += 4
  y = checkSaltoPagina(doc, y, 22, st)
  y = aggiungiCallout(doc, 'info', "In caso di parità tra candidati la scelta è casuale (tiebreaker random). Questo garantisce che generazioni successive dello stesso mese producano risultati leggermente diversi.", y)
  y += 3
  y = checkSaltoPagina(doc, y, 22, st)
  y = aggiungiCallout(doc, 'warning', "Uno slot diventa Critico (rosso pulsante) quando nessun dipendente è disponibile. I turni critici devono essere coperti manualmente dal coordinatore.", y)

  // ── PAGINA 20 — BACKUP ────────────────────────────────────────────────────
  doc.addPage(); st.page++; aggiungiHeader(doc, st.page)
  y = aggiungiTitoloSezione(doc, '10. Backup e Ripristino', 32)
  y = aggiungiSottoTitolo(doc, 'Eseguire un Backup', y)
  y = aggiungiListaNumerata(doc, [
    'Vai in Impostazioni',
    "Clicca 'Export Backup JSON'",
    'Scegli la cartella di destinazione nel dialog',
    'Il file viene salvato come backup_turni_[data].json',
  ], y)
  y += 2
  y = checkSaltoPagina(doc, y, 22, st)
  y = aggiungiCallout(doc, 'tip', "Si consiglia di eseguire un backup prima di ogni generazione mensile e di conservare i backup in una cartella sicura (es. cloud o USB).", y)
  y += 4
  y = checkSaltoPagina(doc, y, 35, st)
  y = aggiungiSottoTitolo(doc, 'Ripristinare un Backup', y)
  y = aggiungiListaNumerata(doc, [
    'Vai in Impostazioni',
    "Incolla il contenuto del file JSON nel campo 'Import Backup'",
    "Clicca 'Importa e Sovrascrivi'",
    "Conferma l'operazione nella finestra di dialogo",
  ], y)
  y += 2
  y = checkSaltoPagina(doc, y, 22, st)
  y = aggiungiCallout(doc, 'warning', "L'import sovrascrive TUTTI i dati attuali: dipendenti, turni, indisponibilità, incompatibilità e impostazioni. Assicurarsi di importare il file corretto.", y)
  y += 4
  y = checkSaltoPagina(doc, y, 45, st)
  y = aggiungiSottoTitolo(doc, 'Formato del File di Backup', y)
  y = aggiungiTesto(doc, "Il file JSON contiene:", y)
  y += 2
  y = aggiungiLista(doc, [
    'dipendenti[] — anagrafica completa di tutti i dipendenti',
    'turni[] — calendario turni generati',
    'indisponibilita[] — assenze registrate',
    'incompatibilita[] — coppie incompatibili',
    'impostazioni{} — pesi algoritmo e preferenze',
    'auditLogs[] — registro operazioni (ultimi 500)',
  ], y)

  // ── PAGINA 21 — SCORCIATOIE ───────────────────────────────────────────────
  doc.addPage(); st.page++; aggiungiHeader(doc, st.page)
  y = aggiungiTitoloSezione(doc, '11. Scorciatoie da Tastiera', 32)
  y = aggiungiTesto(doc, "Le seguenti scorciatoie funzionano quando la tab Calendario è attiva.", y)
  y += 3
  y = aggiungiTabella(doc, ['Scorciatoia', 'Azione'], [
    ['Ctrl + Z', 'Annulla ultima operazione (undo, stack 50 passi)'],
    ['Ctrl + Y', 'Ripristina operazione annullata (redo)'],
    ['Ctrl + S', 'Salva revisione calendario (incrementa Rev N)'],
  ], y, [40, CW - 40])
  y += 4
  y = checkSaltoPagina(doc, y, 40, st)
  y = aggiungiSottoTitolo(doc, 'Regole Ore Riunione Lunedì', y)
  y = aggiungiTabella(doc, ['Turno lunedì', 'Ore totali'], [
    ['Mattina (M)',    '6.5h base + 0.5h riunione = 7.0h totali'],
    ['Pomeriggio (P)', '6.5h base + 1.0h riunione = 7.5h totali'],
    ['Lunga (L)',      '13.0h base + 1.0h riunione = 14.0h totali'],
  ], y, [50, CW - 50])
  y += 4
  y = checkSaltoPagina(doc, y, 22, st)
  y = aggiungiCallout(doc, 'info', "Le ore di riunione sono straordinari automatici e non contano nel budget settimanale del dipendente. Vengono mostrate nella colonna 'Ore Riu.' del Report.", y)

  // ── ULTIMA PAGINA — CONTATTI ──────────────────────────────────────────────
  doc.addPage(); st.page++
  doc.setFillColor(...IND); doc.rect(0, 0, PW, 297, 'F')
  doc.setFillColor(255, 255, 255); doc.roundedRect(PW / 2 - 15, 60, 30, 30, 4, 4, 'F')
  doc.setTextColor(...IND); doc.setFont('helvetica', 'bold'); doc.setFontSize(20)
  doc.text('T', PW / 2, 81, { align: 'center' })
  doc.setTextColor(255, 255, 255); doc.setFont('helvetica', 'normal'); doc.setFontSize(11)
  doc.text('Per assistenza tecnica contattare il responsabile del sistema', PW / 2, 115, { align: 'center' })
  doc.setDrawColor(255, 255, 255); doc.setLineWidth(0.3); doc.line(PW / 2 - 40, 123, PW / 2 + 40, 123)
  doc.setFont('helvetica', 'bold'); doc.setFontSize(10)
  doc.text('Gestione Turni', PW / 2, 133, { align: 'center' })
  doc.setFont('helvetica', 'normal'); doc.setFontSize(9)
  doc.text('Turni mensili del servizio', PW / 2, 141, { align: 'center' })
  doc.setFont('helvetica', 'italic')
  doc.text('Documento riservato — Uso interno', PW / 2, 150, { align: 'center' })
  doc.setFont('helvetica', 'normal')
  doc.text(`Versione 1.0 — ${selectedYear}`, PW / 2, 158, { align: 'center' })

  // ── Footer su tutte le pagine non-copertina (escludi pag.1 e ultima) ──────
  const tot = doc.getNumberOfPages()
  for (let p = 2; p < tot; p++) { doc.setPage(p); aggiungiFooter(doc, p, tot) }

  // ── Download ──────────────────────────────────────────────────────────────
  doc.save('Manuale_Gestione_Turni_v1.pdf')
  showToast('Manuale scaricato!', 3000)
}
