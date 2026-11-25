/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { AppErrorBoundary } from './components/AppErrorBoundary';
import { AuthProvider } from './context/AuthContext';
import type { SubjectStarterPack } from './data/starterPacks';
import type { CenterViewMode } from './types/workspace';

const StudentLandingPage = lazy(() =>
  import('./components/StudentLandingPage').then((m) => ({ default: m.StudentLandingPage })),
);
const WorkspaceShell = lazy(() =>
  import('./components/workspace/WorkspaceShell').then((m) => ({ default: m.WorkspaceShell })),
);

function RouteLoadingFallback() {
  return (
    <div className="w-full h-dvh flex items-center justify-center bg-[#F8FAFC] dark:bg-[#0B0F17]">
      <div className="flex items-center gap-2.5 text-xs font-medium text-slate-500 dark:text-slate-400">
        <span className="w-4 h-4 rounded-full border-2 border-[#3F9E14]/25 dark:border-[#80FF3B]/25 border-t-[#3F9E14] dark:border-t-[#80FF3B] animate-spin" />
        <span>Loading study space...</span>
      </div>
    </div>
  );
}

function isWorkspacePath(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.location.pathname.startsWith('/workspace') ||
    window.location.hash.startsWith('#share=')
  );
}

function AppContent() {
  const [route, setRoute] = useState<'landing' | 'workspace'>(() =>
    isWorkspacePath() ? 'workspace' : 'landing',
  );
  const [launchOptions, setLaunchOptions] = useState<{
    initialView?: CenterViewMode;
    starterPackId?: SubjectStarterPack['id'] | null;
  }>({});

  useEffect(() => {
    const onPopState = () => {
      setRoute(isWorkspacePath() ? 'workspace' : 'landing');
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const launchWorkspace = useCallback(
    (options?: {
      initialView?: CenterViewMode;
      starterPackId?: SubjectStarterPack['id'];
    }) => {
      if (options) {
        setLaunchOptions({
          initialView: options.initialView,
          starterPackId: options.starterPackId ?? null,
        });
      }
      if (window.location.pathname !== '/workspace') {
        window.history.pushState({}, '', '/workspace');
      }
      setRoute('workspace');
      window.scrollTo({ top: 0, behavior: 'instant' });
    },
    [],
  );

  const returnToLanding = useCallback(() => {
    if (window.location.pathname !== '/') {
      window.history.pushState({}, '', '/');
    }
    setRoute('landing');
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, []);

  const clearLaunchOptions = useCallback(() => {
    setLaunchOptions({});
  }, []);

  return (
    <Suspense fallback={<RouteLoadingFallback />}>
      <AnimatePresence mode="wait">
        {route === 'landing' ? (
          <motion.div
            key="landing-view"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18, ease: 'easeOut' }}
          >
            <AppErrorBoundary sectionName="Home Page">
              <StudentLandingPage onLaunchWorkspace={launchWorkspace} />
            </AppErrorBoundary>
          </motion.div>
        ) : (
          <motion.div
            key="workspace-view"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="w-full h-dvh overflow-hidden"
          >
            <AppErrorBoundary sectionName="Study Workspace" onReset={returnToLanding}>
              <WorkspaceShell
                onBackToHero={returnToLanding}
                initialView={launchOptions.initialView}
                initialStarterPackId={launchOptions.starterPackId}
                onConsumeLaunchOptions={clearLaunchOptions}
              />
            </AppErrorBoundary>
          </motion.div>
        )}
      </AnimatePresence>
    </Suspense>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <AppContent />
    </AuthProvider>
  );
}
