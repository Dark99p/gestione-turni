import type { ReactNode } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { Info, CheckCircle, AlertTriangle, AlertCircle, HelpCircle } from 'lucide-react';

export type DialogType = 'info' | 'success' | 'warning' | 'danger' | 'question';
export type PulsanteVariante = 'primary' | 'secondary' | 'danger';

export interface DialogPulsante {
  label: string;
  variante: PulsanteVariante;
  onClick: () => void;
}

export interface DialogConfig {
  tipo: DialogType;
  titolo: string;
  messaggio: string | ReactNode;
  pulsanti: DialogPulsante[];
}

const ICONE: Record<DialogType, typeof Info> = {
  info: Info, success: CheckCircle, warning: AlertTriangle, danger: AlertCircle, question: HelpCircle,
};

const ICONA_CLS: Record<DialogType, string> = {
  info:     'bg-indigo-100 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-400',
  success:  'bg-emerald-100 dark:bg-emerald-900/30 text-emerald-600 dark:text-emerald-400',
  warning:  'bg-amber-100 dark:bg-amber-900/30 text-amber-600 dark:text-amber-400',
  danger:   'bg-red-100 dark:bg-red-900/30 text-red-600 dark:text-red-400',
  question: 'bg-purple-100 dark:bg-purple-900/30 text-purple-600 dark:text-purple-400',
};

const PULSANTE_CLS: Record<PulsanteVariante, string> = {
  primary:   'bg-indigo-600 hover:bg-indigo-700 dark:bg-indigo-600 dark:hover:bg-indigo-500 text-white',
  secondary: 'bg-transparent border border-gray-300 dark:border-[#2A2D3E] text-gray-700 dark:text-[#E8EAF0] hover:bg-gray-50 dark:hover:bg-[#2A2D3E]',
  danger:    'bg-red-600 hover:bg-red-700 dark:bg-red-600 dark:hover:bg-red-500 text-white',
};

export function Dialog({ isOpen, onClose, config }: { isOpen: boolean; onClose: () => void; config: DialogConfig | null }) {
  const reduceMotion = useReducedMotion();
  if (!config) return null;
  const Icona = ICONE[config.tipo];

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          <motion.div
            key="overlay"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1, transition: { duration: 0.2, ease: 'easeOut' } }}
            exit={{ opacity: 0, transition: { duration: 0.15, ease: 'easeIn' } }}
            className="fixed inset-0 z-50 bg-black/40 dark:bg-black/60 backdrop-blur-sm"
            onClick={onClose}
          />
          <motion.div
            key="dialog"
            initial={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.92, y: 10 }}
            animate={reduceMotion ? { opacity: 1 } : { opacity: 1, scale: 1, y: 0 }}
            exit={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.95, y: 5 }}
            transition={reduceMotion ? { duration: 0.15 } : { type: 'spring', stiffness: 400, damping: 30 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4"
            onClick={onClose}
          >
            <div
              className="bg-white dark:bg-[#1E2130] border border-gray-200 dark:border-[#2A2D3E] rounded-2xl shadow-2xl w-full max-w-md p-5"
              onClick={e => e.stopPropagation()}
            >
              <div className="flex items-start gap-3">
                <motion.div
                  initial={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.5, rotate: -90 }}
                  animate={reduceMotion ? { opacity: 1 } : { opacity: 1, scale: 1, rotate: 0 }}
                  transition={reduceMotion ? { duration: 0.15 } : { type: 'spring', stiffness: 500, damping: 25, delay: 0.08 }}
                  className={`w-10 h-10 shrink-0 rounded-full flex items-center justify-center ${ICONA_CLS[config.tipo]}`}
                >
                  <Icona size={20} />
                </motion.div>
                <div className="min-w-0 pt-1.5">
                  <div className="font-semibold text-lg text-gray-900 dark:text-[#E8EAF0]">{config.titolo}</div>
                  <div className="text-sm leading-relaxed mt-2 text-gray-600 dark:text-[#8B8FA8]">{config.messaggio}</div>
                </div>
              </div>

              <div className="border-t border-gray-100 dark:border-[#2A2D3E] mt-4" />

              <motion.div
                className="flex gap-3 justify-end pt-4"
                initial="hidden"
                animate="visible"
                variants={reduceMotion ? undefined : { visible: { transition: { staggerChildren: 0.06 } } }}
              >
                {config.pulsanti.map((p, i) => (
                  <motion.button
                    key={i}
                    variants={reduceMotion ? undefined : { hidden: { opacity: 0, y: 8 }, visible: { opacity: 1, y: 0 } }}
                    whileHover={p.variante === 'secondary' ? {} : { scale: 1.02 }}
                    whileTap={{ scale: 0.97 }}
                    onClick={p.onClick}
                    className={`rounded-lg px-4 py-2 text-sm font-medium ${PULSANTE_CLS[p.variante]}`}
                  >
                    {p.label}
                  </motion.button>
                ))}
              </motion.div>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
