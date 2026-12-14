import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { useEffect } from 'react';
import { HashRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { GlobalSheets } from './components/GlobalSheets';
import { Sidebar } from './components/layout/Sidebar';
import { TabBar } from './components/layout/TabBar';
import { TanBanner } from './components/layout/TanBanner';
import { TransactionDetail } from './components/tx/TransactionDetail';
import { ToastHost } from './components/ui/Toast';
import { UpdatePrompt } from './components/UpdatePrompt';
import { actions, useStore } from './data/store';
import { useApplyTheme } from './hooks/useTheme';
import Budgets from './pages/Budgets';
import Dashboard from './pages/Dashboard';
import Login from './pages/Login';
import Settings from './pages/Settings';
import Statistics from './pages/Statistics';
import Subscriptions from './pages/Subscriptions';
import Transactions from './pages/Transactions';

export default function App() {
  useApplyTheme();
  const loggedIn = useStore((s) => s.loggedIn);

  useEffect(() => {
    void actions.init();
  }, []);

  return (
    // reducedMotion="user": respektiert „Bewegung reduzieren“ in den Systemeinstellungen
    <MotionConfig reducedMotion="user">
      <HashRouter>
        <AnimatePresence mode="wait">{loggedIn ? <Shell key="app" /> : <Login key="login" />}</AnimatePresence>
        <ToastHost />
      </HashRouter>
    </MotionConfig>
  );
}

function Shell() {
  const location = useLocation();

  // Beim Seitenwechsel nach oben scrollen
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [location.pathname]);

  return (
    <motion.div className="flex min-h-dvh" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <Sidebar />
      <div className="min-w-0 flex-1 pt-[env(safe-area-inset-top)]">
        <div className="px-4 sm:px-6">
          <TanBanner />
        </div>
        <main className="mx-auto w-full max-w-6xl px-4 pb-32 sm:px-6 lg:pb-12">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={location.pathname}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0, transition: { duration: 0.28, ease: [0.22, 1, 0.36, 1] } }}
              exit={{ opacity: 0, y: -6, transition: { duration: 0.12 } }}
            >
              <Routes location={location}>
                <Route path="/" element={<Dashboard />} />
                <Route path="/umsaetze" element={<Transactions />} />
                <Route path="/statistik" element={<Statistics />} />
                <Route path="/budgets" element={<Budgets />} />
                <Route path="/abos" element={<Subscriptions />} />
                <Route path="/einstellungen" element={<Settings />} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </motion.div>
          </AnimatePresence>
        </main>
      </div>
      <TabBar />
      <TransactionDetail />
      <GlobalSheets />
      <UpdatePrompt />
    </motion.div>
  );
}
