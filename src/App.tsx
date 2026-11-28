/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { AppErrorBoundary } from './components/AppErrorBoundary';
import { BeyondEarthSplash } from './components/BeyondEarthSplash';
import { OfflineIndicator } from './components/PWAInstallButton';
import { TactileClickPulse } from './components/TactileClickPulse';
import { AuthProvider } from './context/AuthContext';
import type { SubjectStarterPack } from './data/starterPacks';
import type { CenterViewMode } from './types/workspace';
import { shouldSkipSplash } from './utils/workspaceHelpers';

const loadStudentLandingPage = () =>
  import('./components/StudentLandingPage').then((m) => ({ default: m.StudentLandingPage }));
const loadWorkspaceShell = () =>
  import('./components/workspace/WorkspaceShell').then((m) => ({ default: m.WorkspaceShell }));
const loadAuthPortal = () =>
  import('./components/AuthModal').then((m) => ({ default: m.AuthPortal }));

const StudentLandingPage = lazy(loadStudentLandingPage);
const WorkspaceShell = lazy(loadWorkspaceShell);
const AuthPortal = lazy(loadAuthPortal);

type AppRoute = 'landing' | 'login' | 'signup' | 'workspace';

function resolvePathRoute(): AppRoute {
  if (typeof window === 'undefined') return 'landing';
  const pathname = window.location.pathname;
  if (pathname.startsWith('/workspace') || window.location.hash.startsWith('#share=')) {
    return 'workspace';
  }
  if (pathname === '/login') return 'login';
  if (pathname === '/signup') return 'signup';
  return 'landing';
}

function readInitialSplashVisible(): boolean {
  if (typeof window === 'undefined') return false;
  if (shouldSkipSplash(window.location.search)) return false;
  return true;
}

function AppContent() {
  const [route, setRoute] = useState<AppRoute>(resolvePathRoute);
  const [showBootSplash, setShowBootSplash] = useState<boolean>(readInitialSplashVisible);
  const [launchOptions, setLaunchOptions] = useState<{
    initialView?: CenterViewMode;
    starterPackId?: SubjectStarterPack['id'] | null;
  }>({});

  // Warm adjacent route chunks on idle so navigating between Home, Auth, and Workspace is instant.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const warmChunks = () => {
      void loadWorkspaceShell();
      void loadAuthPortal();
      void loadStudentLandingPage();
    };
    const ric = (window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    }).requestIdleCallback;
    if (typeof ric === 'function') {
      const id = ric(warmChunks, { timeout: 1800 });
      return () => {
        (window as Window & { cancelIdleCallback?: (id: number) => void }).cancelIdleCallback?.(id);
      };
    }
    const timer = window.setTimeout(warmChunks, 900);
    return () => window.clearTimeout(timer);
  }, []);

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
      setRoute(resolvePathRoute());
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Pin document scroll cleanly while inside the full-viewport workspace so tablets,
  // mobile WebViews, and preview iframes never scroll the workspace top bar out of view.
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const isWorkspace = route === 'workspace';
    document.documentElement.classList.toggle('workspace-locked', isWorkspace);
    if (isWorkspace) {
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
      document.documentElement.scrollTop = 0;
      if (document.body) document.body.scrollTop = 0;
    }
    return () => {
      document.documentElement.classList.remove('workspace-locked');
    };
  }, [route]);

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

  const openAuthRoute = useCallback((mode: 'login' | 'signup') => {
    const targetPath = mode === 'signup' ? '/signup' : '/login';
    if (window.location.pathname !== targetPath) {
      window.history.pushState({}, '', targetPath);
    }
    setRoute(mode);
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, []);

  const switchAuthRouteMode = useCallback((mode: 'login' | 'signup') => {
    const targetPath = mode === 'signup' ? '/signup' : '/login';
    if (window.location.pathname !== targetPath) {
      window.history.replaceState({}, '', targetPath);
    }
    setRoute(mode);
  }, []);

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
      <OfflineIndicator />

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
                <StudentLandingPage
                  onLaunchWorkspace={launchWorkspace}
                  onOpenAuth={openAuthRoute}
                />
              </AppErrorBoundary>
            </motion.div>
          ) : route === 'login' || route === 'signup' ? (
            <motion.div
              key="auth-view"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            >
              <AppErrorBoundary sectionName="Account Sign In" onReset={returnToLanding}>
                <AuthPortal
                  mode={route}
                  variant="page"
                  onModeChange={switchAuthRouteMode}
                  onSuccess={() => launchWorkspace()}
                  onContinueGuest={() => launchWorkspace()}
                  onBackHome={returnToLanding}
                />
              </AppErrorBoundary>
            </motion.div>
          ) : (
            <motion.div
              key="workspace-view"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16, ease: 'easeOut' }}
              className="fixed inset-0 w-full h-dvh overflow-clip"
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
