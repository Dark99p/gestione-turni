import { useState, useCallback } from 'react';
import type { DialogConfig, DialogType } from '../components/ui/Dialog';

export function useDialog() {
  const [config, setConfig] = useState<DialogConfig | null>(null);
  const [isOpen, setIsOpen] = useState(false);

  const mostraDialog = useCallback((cfg: DialogConfig) => {
    setConfig(cfg);
    setIsOpen(true);
  }, []);

  const chiudiDialog = useCallback(() => {
    setIsOpen(false);
    setTimeout(() => setConfig(null), 300);
  }, []);

  const conferma = useCallback((
    titolo: string,
    messaggio: string,
    onConferma: () => void,
    opts?: { onAnnulla?: () => void; tipo?: DialogType; labelConferma?: string; varianteConferma?: 'primary' | 'danger' },
  ) => mostraDialog({
    tipo: opts?.tipo ?? 'question',
    titolo,
    messaggio,
    pulsanti: [
      { label: 'Annulla', variante: 'secondary', onClick: () => { chiudiDialog(); opts?.onAnnulla?.(); } },
      { label: opts?.labelConferma ?? 'Conferma', variante: opts?.varianteConferma ?? 'primary', onClick: () => { chiudiDialog(); onConferma(); } },
    ],
  }), [mostraDialog, chiudiDialog]);

  const avviso = useCallback((titolo: string, messaggio: string, onOk?: () => void) => mostraDialog({
    tipo: 'warning',
    titolo,
    messaggio,
    pulsanti: [{ label: 'OK', variante: 'primary', onClick: () => { chiudiDialog(); onOk?.(); } }],
  }), [mostraDialog, chiudiDialog]);

  const successo = useCallback((titolo: string, messaggio: string, onOk?: () => void) => mostraDialog({
    tipo: 'success',
    titolo,
    messaggio,
    pulsanti: [{ label: 'OK', variante: 'primary', onClick: () => { chiudiDialog(); onOk?.(); } }],
  }), [mostraDialog, chiudiDialog]);

  const errore = useCallback((titolo: string, messaggio: string) => mostraDialog({
    tipo: 'danger',
    titolo,
    messaggio,
    pulsanti: [{ label: 'Chiudi', variante: 'secondary', onClick: chiudiDialog }],
  }), [mostraDialog, chiudiDialog]);

  // Mostra una serie di avvisi non bloccanti uno alla volta (cascata di conferme):
  // se uno qualsiasi viene annullato, la catena si interrompe senza eseguire onTuttiConfermati.
  const confermaInSequenza = useCallback((
    titolo: string,
    messaggi: string[],
    onTuttiConfermati: () => void,
  ) => {
    const step = (i: number) => {
      if (i >= messaggi.length) { onTuttiConfermati(); return; }
      conferma(titolo, messaggi[i], () => step(i + 1), { tipo: 'warning', labelConferma: 'Continua' });
    };
    step(0);
  }, [conferma]);

  return { mostraDialog, chiudiDialog, conferma, avviso, successo, errore, confermaInSequenza, isOpen, config };
}
