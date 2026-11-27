/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { AppErrorBoundary } from './components/AppErrorBoundary';
import { BeyondEarthSplash } from './components/BeyondEarthSplash';
import { TactileClickPulse } from './components/TactileClickPulse';
import { AuthProvider } from './context/AuthContext';
import type { SubjectStarterPack } from './data/starterPacks';
import type { CenterViewMode } from './types/workspace';
import { shouldSkipSplash } from './utils/workspaceHelpers';

const StudentLandingPage = lazy(() =>
  import('./components/StudentLandingPage').then((m) => ({ default: m.StudentLandingPage })),
);
const WorkspaceShell = lazy(() =>
  import('./components/workspace/WorkspaceShell').then((m) => ({ default: m.WorkspaceShell })),
);

function isWorkspacePath(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.location.pathname.startsWith('/workspace') ||
    window.location.hash.startsWith('#share=')
  );
}

function readInitialSplashVisible(): boolean {
  if (typeof window === 'undefined') return false;
  if (shouldSkipSplash(window.location.search)) return false;
  return true;
}

function AppContent() {
  const [route, setRoute] = useState<'landing' | 'workspace'>(() =>
    isWorkspacePath() ? 'workspace' : 'landing',
  );
  const [showBootSplash, setShowBootSplash] = useState<boolean>(readInitialSplashVisible);
  const [launchOptions, setLaunchOptions] = useState<{
    initialView?: CenterViewMode;
    starterPackId?: SubjectStarterPack['id'] | null;
  }>({});

  useEffect(() => {
    if (!showBootSplash) return;
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const timer = window.setTimeout(() => {
      setShowBootSplash(false);
    }, reduced ? 280 : 950);
    return () => window.clearTimeout(timer);
  }, [showBootSplash]);

  useEffect(() => {
    const onPopState = () => {
      setRoute(isWorkspacePath() ? 'workspace' : 'landing');
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const dismissSplash = useCallback(() => {
    setShowBootSplash(false);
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
    <>
      <TactileClickPulse />

      <AnimatePresence>
        {showBootSplash && <BeyondEarthSplash mode="boot" onSkip={dismissSplash} />}
      </AnimatePresence>

      <Suspense fallback={showBootSplash ? null : <BeyondEarthSplash mode="route" />}>
        <AnimatePresence mode="wait">
          {route === 'landing' ? (
            <motion.div
              key="landing-view"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16, ease: 'easeOut' }}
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
              transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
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
    </>
  );
}

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <AuthProvider>
        <AppContent />
      </AuthProvider>
    </MotionConfig>
  );
}
