import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { CheckCircle, XCircle, AlertTriangle, Info, X } from 'lucide-react';
import { useToastList, dismissToast, type ToastType } from '../../hooks/useToast';

const ICONE: Record<ToastType, typeof Info> = {
  success: CheckCircle, error: XCircle, warning: AlertTriangle, info: Info,
};
const ICONA_CLS: Record<ToastType, string> = {
  success: 'text-emerald-500', error: 'text-red-500', warning: 'text-amber-500', info: 'text-indigo-500',
};
const BARRA_CLS: Record<ToastType, string> = {
  success: 'bg-emerald-500', error: 'bg-red-500', warning: 'bg-amber-500', info: 'bg-indigo-500',
};

export function ToastContainer() {
  const toasts = useToastList();
  const reduceMotion = useReducedMotion();

  return (
    <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2">
      <AnimatePresence mode="sync">
        {toasts.map(t => {
          const Icona = ICONE[t.tipo];
          return (
            <motion.div
              key={t.id}
              layout
              initial={reduceMotion ? { opacity: 0 } : { opacity: 0, x: 60, scale: 0.9 }}
              animate={reduceMotion ? { opacity: 1 } : { opacity: 1, x: 0, scale: 1 }}
              exit={reduceMotion ? { opacity: 0 } : { opacity: 0, x: 60, scale: 0.9, transition: { duration: 0.2 } }}
              transition={reduceMotion ? { duration: 0.15 } : { type: 'spring', stiffness: 400, damping: 30 }}
              className="relative min-w-[320px] max-w-[420px] bg-white dark:bg-[#1E2130] border border-gray-200 dark:border-[#2A2D3E] rounded-xl shadow-lg px-4 py-3 flex items-start gap-3 overflow-hidden"
            >
              <Icona size={20} className={`shrink-0 mt-0.5 ${ICONA_CLS[t.tipo]}`} />
              <div className="min-w-0 flex-1">
                {t.titolo && <div className="text-sm font-semibold text-gray-900 dark:text-[#E8EAF0]">{t.titolo}</div>}
                <div className="text-xs mt-0.5 text-gray-600 dark:text-[#8B8FA8]">{t.messaggio}</div>
              </div>
              <button onClick={() => dismissToast(t.id)} className="ml-auto shrink-0 text-gray-400 dark:text-[#8B8FA8] hover:text-gray-600 dark:hover:text-[#E8EAF0]">
                <X size={14} />
              </button>
              {t.durata !== null && (
                <motion.div
                  initial={{ scaleX: 1 }}
                  animate={{ scaleX: 0 }}
                  transition={{ duration: t.durata / 1000, ease: 'linear' }}
                  style={{ transformOrigin: 'left' }}
                  className={`absolute bottom-0 left-0 w-full h-[3px] rounded-b ${BARRA_CLS[t.tipo]}`}
                />
              )}
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
