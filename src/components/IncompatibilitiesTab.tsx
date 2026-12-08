import { useState } from 'react';
import { motion } from 'motion/react';
import { Trash2, GitFork } from 'lucide-react';
import { useTurni } from '../TurniContext';
import { useToast } from '../hooks/useToast';

const RUOLO_COLORS: Record<string, string> = {
  'Coordinatore':       'bg-indigo-100 text-indigo-700',
  'Assistente Sociale': 'bg-purple-100 text-purple-700',
  'Educatore':          'bg-emerald-100 text-emerald-700',
  'Operatore':          'bg-blue-100 text-blue-700',
  'Sostituto':          'bg-amber-100 text-amber-700',
};

export default function IncompatibilitiesTab() {
  const { dipendenti, incompatibilita, addIncompatibilita, deleteIncompatibilita } = useTurni();
  const toast = useToast();
  const [dipAId, setDipAId] = useState('');
  const [dipBId, setDipBId] = useState('');

  const attivi = dipendenti.filter(d => d.attivo);
  const dipMap = new Map(dipendenti.map(d => [d.id, d]));

  // Mostra solo una direzione per coppia
  const pairsSeen = new Set<string>();
  const coppie = incompatibilita.filter(inc => {
    const key = [inc.dipendenteAId, inc.dipendenteBId].sort().join('_');
    if (pairsSeen.has(key)) return false;
    pairsSeen.add(key);
    return true;
  });

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!dipAId || !dipBId) return;
    if (dipAId === dipBId) { toast.warning('Non puoi rendere un dipendente incompatibile con se stesso'); return; }
    const esiste = incompatibilita.some(
      i => (i.dipendenteAId === dipAId && i.dipendenteBId === dipBId) ||
           (i.dipendenteAId === dipBId && i.dipendenteBId === dipAId),
    );
    if (esiste) { toast.warning('Incompatibilità già presente'); return; }
    addIncompatibilita(dipAId, dipBId);
    setDipAId(''); setDipBId('');
  }

  return (
    <div className="p-6 space-y-6">
      <h2 className="text-lg font-semibold text-gray-900 dark:text-[#E8EAF0]">Incompatibilità Personali</h2>

      {/* Form */}
      <form onSubmit={handleSubmit} className="bg-gray-50 dark:bg-[#0F1117] rounded-xl p-4">
        <h3 className="text-sm font-semibold text-gray-700 dark:text-[#E8EAF0] mb-3">Aggiungi Incompatibilità</h3>
        <div className="flex items-end gap-3">
          <div className="flex-1">
            <label className="text-xs text-gray-500 dark:text-[#8B8FA8] mb-1 block">Dipendente A</label>
            <select value={dipAId} onChange={e => setDipAId(e.target.value)} required
              className="w-full text-sm border border-gray-200 dark:border-[#2A2D3E] dark:bg-[#1E2130] dark:text-[#E8EAF0] rounded-lg px-3 py-2 focus:outline-none focus:ring-1 focus:ring-indigo-300">
              <option value="">Seleziona...</option>
              {attivi.map(d => <option key={d.id} value={d.id}>{d.cognome} {d.nome}</option>)}
            </select>
          </div>
          <div className="pb-2 text-gray-400 dark:text-[#8B8FA8]">
            <GitFork size={16} />
          </div>
          <div className="flex-1">
            <label className="text-xs text-gray-500 dark:text-[#8B8FA8] mb-1 block">Dipendente B</label>
            <select value={dipBId} onChange={e => setDipBId(e.target.value)} required
              className="w-full text-sm border border-gray-200 dark:border-[#2A2D3E] dark:bg-[#1E2130] dark:text-[#E8EAF0] rounded-lg px-3 py-2 focus:outline-none focus:ring-1 focus:ring-indigo-300">
              <option value="">Seleziona...</option>
              {attivi.filter(d => d.id !== dipAId).map(d => (
                <option key={d.id} value={d.id}>{d.cognome} {d.nome}</option>
              ))}
            </select>
          </div>
          <motion.button type="submit" whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.97 }} transition={{ type: 'spring', stiffness: 400, damping: 25 }}
            className="px-4 py-2 bg-indigo-600 text-white text-sm font-medium rounded-lg hover:bg-indigo-700">
            Aggiungi
          </motion.button>
        </div>
        <p className="text-xs text-gray-400 dark:text-[#8B8FA8] mt-2">La bidirezionalità è automatica: A↔B vengono entrambe registrate.</p>
      </form>

      {/* Lista coppie */}
      <div>
        <h3 className="text-sm font-semibold text-gray-700 dark:text-[#E8EAF0] mb-3">
          Coppie Incompatibili ({coppie.length})
        </h3>
        {coppie.length === 0
          ? <p className="text-sm text-gray-400 dark:text-[#8B8FA8]">Nessuna incompatibilità registrata.</p>
          : (
            <div className="space-y-2">
              {coppie.map((inc, i) => {
                const dipA = dipMap.get(inc.dipendenteAId);
                const dipB = dipMap.get(inc.dipendenteBId);
                return (
                  <motion.div key={inc.id}
                    initial={{ opacity: 0, x: -10 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: i * 0.05 }}
                    className="flex items-center gap-4 p-3 bg-white dark:bg-[#1E2130] border border-gray-100 dark:border-[#2A2D3E] rounded-xl">
                    <div className="flex-1 flex items-center gap-3">
                      <div>
                        <div className="font-medium text-sm text-gray-900 dark:text-[#E8EAF0]">
                          {dipA ? `${dipA.cognome} ${dipA.nome}` : inc.dipendenteAId}
                        </div>
                        {dipA && (
                          <span className={`text-xs px-1.5 py-0.5 rounded-full font-medium ${RUOLO_COLORS[dipA.ruolo] ?? 'bg-gray-100 text-gray-600'}`}>
                            {dipA.ruolo}
                          </span>
                        )}
                      </div>
                      <div className="text-gray-300 dark:text-[#2A2D3E] font-bold">↔</div>
                      <div>
                        <div className="font-medium text-sm text-gray-900 dark:text-[#E8EAF0]">
                          {dipB ? `${dipB.cognome} ${dipB.nome}` : inc.dipendenteBId}
                        </div>
                        {dipB && (
                          <span className={`text-xs px-1.5 py-0.5 rounded-full font-medium ${RUOLO_COLORS[dipB.ruolo] ?? 'bg-gray-100 text-gray-600'}`}>
                            {dipB.ruolo}
                          </span>
                        )}
                      </div>
                    </div>
                    <motion.button onClick={() => deleteIncompatibilita(inc.id)} whileHover={{ scale: 1.1 }} whileTap={{ scale: 0.9 }}
                      className="text-gray-300 dark:text-[#8B8FA8] hover:text-red-500 dark:hover:text-red-400 transition-colors p-1">
                      <Trash2 size={14} />
                    </motion.button>
                  </motion.div>
                );
              })}
            </div>
          )
        }
      </div>
    </div>
  );
}
