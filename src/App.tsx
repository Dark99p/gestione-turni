import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ShieldCheck, ChevronRight, LayoutDashboard, Calendar, UserX,
  Users, GitFork, Settings, BarChart2, ScrollText, Moon, Sun } from 'lucide-react';
import { useTurni } from './TurniContext';
import DashboardTab from './components/DashboardTab';
import CalendarTab from './components/CalendarTab';
import UnavailabilityTab from './components/UnavailabilityTab';
import EmployeesTab from './components/EmployeesTab';
import IncompatibilitiesTab from './components/IncompatibilitiesTab';
import ReportsTab from './components/ReportsTab';
import SettingsTab from './components/SettingsTab';
import { ToastContainer } from './components/ui/ToastContainer';

type TabId = 'dashboard' | 'calendario' | 'indisponibilita' | 'personale'
           | 'incompatibilita' | 'impostazioni' | 'report' | 'log';

interface NavItem {
  id: TabId;
  label: string;
  icon: React.ReactNode;
  section: 'generale' | 'configurazione' | 'analytics';
}

const NAV_ITEMS: NavItem[] = [
  { id: 'dashboard',       label: 'Dashboard',       icon: <LayoutDashboard size={15} />, section: 'generale' },
  { id: 'calendario',      label: 'Calendario',      icon: <Calendar size={15} />,        section: 'generale' },
  { id: 'indisponibilita', label: 'Indisponibilità', icon: <UserX size={15} />,           section: 'generale' },
  { id: 'personale',       label: 'Personale',       icon: <Users size={15} />,           section: 'configurazione' },
  { id: 'incompatibilita', label: 'Incompatibilità', icon: <GitFork size={15} />,         section: 'configurazione' },
  { id: 'impostazioni',    label: 'Impostazioni',    icon: <Settings size={15} />,        section: 'configurazione' },
  { id: 'report',          label: 'Report',          icon: <BarChart2 size={15} />,       section: 'analytics' },
  { id: 'log',             label: 'Registro Log',    icon: <ScrollText size={15} />,      section: 'analytics' },
];

const MESI = ['Gen','Feb','Mar','Apr','Mag','Giu','Lug','Ago','Set','Ott','Nov','Dic'];

export default function App() {
  const [activeTab, setActiveTab] = useState<TabId>('dashboard');
  const [clock, setClock] = useState('');
  const [dark, setDark] = useState(() => {
    const saved = localStorage.getItem('turni_dark');
    return saved ? saved === '1' : window.matchMedia('(prefers-color-scheme: dark)').matches;
  });
  const { selectedYear, selectedMonth, revision, dipendenti } = useTurni();

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    localStorage.setItem('turni_dark', dark ? '1' : '0');
  }, [dark]);

  useEffect(() => {
    const tick = () => setClock(new Date().toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);

  const activeNav = NAV_ITEMS.find(n => n.id === activeTab);
  const udsLabel = 'UDS 1+2';

  function renderTab() {
    switch (activeTab) {
      case 'dashboard':       return <DashboardTab />;
      case 'calendario':      return <CalendarTab />;
      case 'indisponibilita': return <UnavailabilityTab />;
      case 'personale':       return <EmployeesTab />;
      case 'incompatibilita': return <IncompatibilitiesTab />;
      case 'impostazioni':    return <SettingsTab />;
      case 'report':          return <ReportsTab />;
      case 'log':             return <LogTab />;
    }
  }

  return (
    <>
    <div className="h-screen w-screen flex overflow-hidden bg-white dark:bg-[#0F1117]">

      {/* Main card */}
      <div className="flex-1 flex overflow-hidden">

        {/* Sidebar */}
        <aside className="w-[240px] border-r border-gray-100 dark:border-[#2A2D3E] flex flex-col bg-white dark:bg-[#1E2130] shrink-0">
          {/* Logo */}
          <div className="p-5 border-b border-gray-100 dark:border-[#2A2D3E]">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 bg-indigo-600 rounded-lg flex items-center justify-center flex-shrink-0"><span className="text-white font-bold text-lg">T</span></div>
              <div>
                <div className="font-bold text-xs text-gray-900 dark:text-[#E8EAF0]">Gestione Turni</div>
                <div className="font-mono text-[10px] text-gray-400 dark:text-[#8B8FA8] tracking-wider">TURNI AUTOMATICI</div>
              </div>
            </div>
          </div>

          {/* Nav */}
          <nav className="flex-1 overflow-y-auto p-3 space-y-4">
            {(['generale', 'configurazione', 'analytics'] as const).map(section => (
              <div key={section}>
                <div className="px-2 mb-1 text-[10px] font-semibold text-gray-400 dark:text-[#8B8FA8] uppercase tracking-wider">
                  {section}
                </div>
                {NAV_ITEMS.filter(n => n.section === section).map(item => (
                  <motion.button
                    key={item.id}
                    onClick={() => setActiveTab(item.id)}
                    whileHover={{ x: 4 }}
                    transition={{ duration: 0.15, ease: 'easeOut' }}
                    className={`relative w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                      activeTab === item.id
                        ? 'text-gray-900 dark:text-[#E8EAF0]'
                        : 'text-gray-600 dark:text-[#8B8FA8] hover:bg-gray-50 dark:hover:bg-[#1A1D27] hover:text-gray-900 dark:hover:text-[#E8EAF0]'
                    }`}
                  >
                    {activeTab === item.id && (
                      <motion.div
                        layoutId="activeNav"
                        className="absolute inset-0 bg-gray-100 dark:bg-[#1A1D27] rounded-lg -z-10"
                        transition={{ type: 'spring', stiffness: 400, damping: 35 }}
                      />
                    )}
                    <span className="relative z-10 flex items-center gap-2 w-full">
                      {item.icon}
                      {item.label}
                    </span>
                  </motion.button>
                ))}
              </div>
            ))}
          </nav>

          {/* Footer sidebar */}
          <div className="p-4 border-t border-gray-100 dark:border-[#2A2D3E] flex items-center gap-2 text-xs text-gray-500 dark:text-[#8B8FA8]">
            <ShieldCheck size={14} className="text-emerald-500" />
            <span>{dipendenti.filter(d => d.attivo).length} attivi</span>
            <motion.button
              onClick={() => setDark(d => !d)}
              whileHover={{ scale: 1.1 }}
              whileTap={{ scale: 0.9 }}
              className="ml-auto p-1 rounded hover:bg-gray-100 dark:hover:bg-[#2A2D3E] text-gray-400 dark:text-[#8B8FA8] hover:text-gray-600 dark:hover:text-[#E8EAF0] transition-colors"
              title={dark ? 'Modalità chiara' : 'Modalità scura'}
            >
              <motion.div
                animate={{ rotate: dark ? 180 : 0 }}
                transition={{ type: 'spring', stiffness: 300, damping: 25 }}
              >
                {dark ? <Sun size={14} /> : <Moon size={14} />}
              </motion.div>
            </motion.button>
          </div>
        </aside>

        {/* Content area */}
        <div className="flex-1 flex flex-col overflow-hidden bg-white dark:bg-[#0F1117]">
          {/* Header */}
          <header className="px-6 py-3 border-b border-gray-100 dark:border-[#2A2D3E] dark:bg-[#1E2130] flex items-center justify-between shrink-0">
            <div className="flex items-center gap-1 text-xs text-gray-500 dark:text-[#8B8FA8]">
              <span>Home</span>
              <ChevronRight size={12} />
              <span className="text-gray-900 dark:text-[#E8EAF0] font-medium">{activeNav?.label}</span>
            </div>
            <div className="flex items-center gap-3">
              <span className="bg-indigo-50 text-indigo-700 text-xs font-medium px-2 py-0.5 rounded-full">{udsLabel}</span>
              <span className="font-mono text-xs text-gray-500 dark:text-[#8B8FA8]">{clock}</span>
              <span className="bg-gray-100 dark:bg-[#1A1D27] text-gray-600 dark:text-[#8B8FA8] text-xs font-medium px-2 py-0.5 rounded-full">
                Rev {revision} — {MESI[selectedMonth - 1]} {selectedYear}
              </span>
            </div>
          </header>

          {/* Tab content */}
          <main className="flex-1 overflow-y-auto relative">
            <AnimatePresence mode="wait">
              <motion.div
                key={activeTab}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.16, ease: [0.23, 1, 0.32, 1] }}
              >
                {renderTab()}
              </motion.div>
            </AnimatePresence>
          </main>
        </div>
      </div>
    </div>
    <ToastContainer />
    </>
  );
}

// ── Log Tab inline ────────────────────────────────────────────────────────────
function LogTab() {
  const { auditLogs } = useTurni();
  return (
    <div className="p-6">
      <h2 className="text-lg font-semibold text-gray-900 dark:text-[#E8EAF0] mb-4">Registro Operazioni</h2>
      <div className="space-y-1">
        {auditLogs.length === 0 && (
          <p className="text-sm text-gray-400 dark:text-[#8B8FA8]">Nessuna operazione registrata.</p>
        )}
        {auditLogs.map(log => (
          <div key={log.id} className="flex items-start gap-3 py-2 border-b border-gray-50 dark:border-[#2A2D3E] text-xs">
            <span className="text-gray-400 dark:text-[#8B8FA8] shrink-0 font-mono">
              {new Date(log.timestamp).toLocaleString('it-IT')}
            </span>
            <span className="font-medium text-gray-700 dark:text-[#E8EAF0]">{log.azione}</span>
            {log.dettagli && <span className="text-gray-400 dark:text-[#8B8FA8]">{log.dettagli}</span>}
          </div>
        ))}
      </div>
    </div>
  );
}
