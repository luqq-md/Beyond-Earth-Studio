import { useState } from 'react';
import { Download, Share, Smartphone, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'header' | 'sidebar';
  onAction?: () => void;
}

export function PWAInstallButton({ variant = 'header', onAction }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  // Automatically hide when already running as an installed PWA or Play Store TWA
  if (isInstalled) {
    return null;
  }

  // Chromium / Android / Desktop native install flow
  if (isInstallable) {
    if (variant === 'sidebar') {
      return (
        <button
          type="button"
          onClick={() => {
            onAction?.();
            void install();
          }}
          className="w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#EEF6EA] dark:bg-[#142516] border border-[#C6E4B7] dark:border-[#244329] text-[11px] font-semibold text-[#2A720F] dark:text-[#80FF3B] hover:opacity-90 transition-opacity cursor-pointer"
        >
          <Download className="w-3.5 h-3.5 shrink-0" />
          <span>Install App</span>
        </button>
      );
    }

    return (
      <button
        type="button"
        onClick={() => {
          onAction?.();
          void install();
        }}
        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#C6E4B7] bg-[#F4FAF1] hover:bg-[#E7F5E1] text-[#2A720F] text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
      >
        <Download className="w-3.5 h-3.5 shrink-0" />
        <span className="hidden sm:inline">Install App</span>
        <span className="sm:hidden">Install</span>
      </button>
    );
  }

  // iOS Safari guided installation flow
  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => {
            onAction?.();
            setShowIOSGuide(true);
          }}
          className={
            variant === 'sidebar'
              ? 'w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#141C29] border border-[#DCE3EC] dark:border-[#243044] text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#1B2536] transition-colors cursor-pointer'
              : 'inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-lg border border-[#DCE3EC] bg-white hover:bg-slate-50 text-slate-700 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer'
          }
        >
          <Smartphone className="w-3.5 h-3.5 text-[#3F9E14] shrink-0" />
          <span>Install</span>
        </button>

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 backdrop-blur-[2px] p-4"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) setShowIOSGuide(false);
            }}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="ios-install-title"
              className="w-full max-w-sm rounded-2xl bg-white dark:bg-[#0F1623] border border-[#DCE3EC] dark:border-[#222D40] p-5 shadow-2xl"
            >
              <div className="flex items-center justify-between gap-2 mb-3">
                <h3
                  id="ios-install-title"
                  className="text-sm font-bold text-slate-950 dark:text-white"
                >
                  Install on iPhone or iPad
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Close install instructions"
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#192334] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <ol className="space-y-2.5 text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                <li className="flex items-start gap-2">
                  <span className="font-bold text-[#3F9E14] dark:text-[#80FF3B]">1.</span>
                  <span>
                    Tap the{' '}
                    <span className="inline-flex items-center gap-1 font-semibold text-slate-900 dark:text-white">
                      <Share className="w-3.5 h-3.5 inline" /> Share
                    </span>{' '}
                    button in your Safari toolbar.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="font-bold text-[#3F9E14] dark:text-[#80FF3B]">2.</span>
                  <span>
                    Scroll down and tap <strong className="text-slate-900 dark:text-white">Add to Home Screen</strong>.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="font-bold text-[#3F9E14] dark:text-[#80FF3B]">3.</span>
                  <span>
                    Tap <strong className="text-slate-900 dark:text-white">Add</strong> to launch Beyond Earth Study full-screen like a native app.
                  </span>
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-4 w-full py-2.5 rounded-xl bg-[#3F9E14] hover:bg-[#348710] text-white text-xs sm:text-sm font-semibold transition-colors cursor-pointer"
              >
                Got It
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="no-print fixed bottom-3 left-3 right-3 sm:right-auto z-50 inline-flex items-center gap-2 rounded-xl bg-amber-600 text-white px-3.5 py-2 text-xs font-semibold shadow-lg pb-safe"
    >
      <WifiOff className="w-3.5 h-3.5 shrink-0" />
      <span>Offline Mode — Local notes stay saved on this device.</span>
    </div>
  );
}
