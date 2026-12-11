import { lazy, Suspense, useEffect, useState } from 'react';
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ToastProvider } from './ui/toast';
import { SettingsCtx, useKeyboardInset, useSettingsLoaded } from './lib/hooks';
import { DEFAULT_SETTINGS } from './db/settings';
import { Shell } from './features/shell/Shell';
import { Onboarding } from './features/shell/Onboarding';
import { LockScreen, useLock } from './features/shell/Lock';
import { UpdatePrompt } from './features/shell/UpdatePrompt';
import { db, requestPersist } from './db/db';
import { updateSettings } from './db/settings';
import { Today } from './features/today/Today';
import { HealthSendProvider } from './features/connect/HealthSend';

const Protocol = lazy(() => import('./features/protocol/Protocol'));
const EntryDetail = lazy(() => import('./features/protocol/EntryDetail'));
const Sites = lazy(() => import('./features/protocol/Sites'));
const Health = lazy(() => import('./features/health/Health'));
const PanelDetail = lazy(() => import('./features/health/PanelDetail'));
const MarkerTrend = lazy(() => import('./features/health/MarkerTrend'));
const PhotoCompare = lazy(() => import('./features/health/PhotoCompare'));
const Training = lazy(() => import('./features/training/Training'));
const WorkoutView = lazy(() => import('./features/training/WorkoutView'));
const PlanEdit = lazy(() => import('./features/training/PlanEdit'));
const ExerciseDetail = lazy(() => import('./features/training/ExerciseDetail'));
const Exercises = lazy(() => import('./features/training/Exercises'));
const Nutrition = lazy(() => import('./features/nutrition/Nutrition'));
const Foods = lazy(() => import('./features/nutrition/Foods'));
const Goals = lazy(() => import('./features/nutrition/Goals'));
const Timeline = lazy(() => import('./features/timeline/Timeline'));
const CalendarView = lazy(() => import('./features/calendar/CalendarView'));
const Notes = lazy(() => import('./features/notes/Notes'));
const Calculators = lazy(() => import('./features/calc/Calculators'));
const DataPage = lazy(() => import('./features/data/DataPage'));
const Report = lazy(() => import('./features/data/Report'));
const SettingsPage = lazy(() => import('./features/settings/SettingsPage'));
const Help = lazy(() => import('./features/help/Help'));
const Connections = lazy(() => import('./features/connect/Connections'));

function Loading() {
  return <div className="main" aria-busy="true"><span className="sr-only">Lädt …</span></div>;
}

export function App() {
  useKeyboardInset();
  const settings = useSettingsLoaded();
  const [dbError, setDbError] = useState<string | null>(null);
  const lock = useLock(settings ?? null);

  useEffect(() => {
    db.open().catch((e: unknown) => setDbError(e instanceof Error ? e.message : String(e)));
  }, []);

  useEffect(() => {
    if (settings?.onboarded && settings.persisted !== true) {
      requestPersist().then((p) => { if (p !== settings.persisted) void updateSettings({ persisted: p }); });
    }
  }, [settings?.onboarded, settings?.persisted]);

  if (dbError) {
    return (
      <div className="fullscreen"><div className="inner">
        <h1>Speicher nicht verfügbar</h1>
        <p className="silver">HormoneX speichert alles lokal in diesem Browser. Der Speicher konnte nicht geöffnet werden ({dbError}). Bitte privaten Modus beenden oder Speicher für diese Seite erlauben und neu laden.</p>
        <button className="btn primary" onClick={() => location.reload()}>Neu laden</button>
      </div></div>
    );
  }
  if (settings === undefined) return null;

  return (
    <SettingsCtx.Provider value={settings ?? DEFAULT_SETTINGS}>
    <ToastProvider>
      <HealthSendProvider>
      <HashRouter>
        {!settings?.onboarded ? (
          <Routes>
            <Route path="/hilfe" element={<Suspense fallback={<Loading />}><Help /></Suspense>} />
            <Route path="*" element={<Onboarding />} />
          </Routes>
        ) : lock.locked && settings.pin ? (
          <LockScreen pin={settings.pin} onUnlock={lock.unlock} />
        ) : (
          <Shell settings={settings}>
            <Suspense fallback={<Loading />}>
              <Routes>
                <Route path="/" element={<Today />} />
                <Route path="/protokoll" element={<Protocol />} />
                <Route path="/protokoll/eintrag/:id" element={<EntryDetail />} />
                <Route path="/protokoll/stellen" element={<Sites />} />
                <Route path="/gesundheit" element={<Navigate to="/gesundheit/koerper" replace />} />
                <Route path="/gesundheit/labor/panel/:id" element={<PanelDetail />} />
                <Route path="/gesundheit/labor/marker/:key" element={<MarkerTrend />} />
                <Route path="/gesundheit/fotos/vergleich" element={<PhotoCompare />} />
                <Route path="/gesundheit/:tab" element={<Health />} />
                <Route path="/training" element={<Training />} />
                <Route path="/training/workout/:id" element={<WorkoutView />} />
                <Route path="/training/plan/:id" element={<PlanEdit />} />
                <Route path="/training/uebung/:id" element={<ExerciseDetail />} />
                <Route path="/training/uebungen" element={<Exercises />} />
                <Route path="/ernaehrung" element={<Nutrition />} />
                <Route path="/ernaehrung/lebensmittel" element={<Foods />} />
                <Route path="/ernaehrung/ziele" element={<Goals />} />
                <Route path="/zeitachse" element={<Timeline />} />
                <Route path="/kalender" element={<CalendarView />} />
                <Route path="/notizen" element={<Notes />} />
                <Route path="/rechner" element={<Calculators />} />
                <Route path="/daten" element={<DataPage />} />
                <Route path="/bericht" element={<Report />} />
                <Route path="/einstellungen" element={<SettingsPage />} />
                <Route path="/einstellungen/:bereich" element={<SettingsPage />} />
                <Route path="/verbindungen" element={<Connections />} />
                <Route path="/hilfe" element={<Help />} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </Suspense>
          </Shell>
        )}
        <UpdatePrompt />
      </HashRouter>
      </HealthSendProvider>
    </ToastProvider>
    </SettingsCtx.Provider>
  );
}
