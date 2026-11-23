import React from 'react';
import { AlertTriangle, RefreshCw, Home } from 'lucide-react';

interface AppErrorBoundaryProps {
  sectionName: string;
  onReset?: () => void;
  children: React.ReactNode;
}

interface AppErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class AppErrorBoundary extends React.Component<
  AppErrorBoundaryProps,
  AppErrorBoundaryState
> {
  constructor(props: AppErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): AppErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || 'An unexpected rendering issue occurred.',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error(`[ErrorBoundary:${this.props.sectionName}]`, error, info.componentStack);
  }

  handleReloadView = () => {
    this.setState({ hasError: false, errorMessage: '' });
  };

  handleResetHome = () => {
    this.setState({ hasError: false, errorMessage: '' });
    if (this.props.onReset) {
      this.props.onReset();
    } else if (typeof window !== 'undefined') {
      window.location.reload();
    }
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="min-h-[60vh] w-full flex items-center justify-center bg-[#F6F8FB] dark:bg-[#0B0F17] px-6 py-16">
        <div className="max-w-md w-full rounded-xl border border-[#DCE3EC] dark:border-[#222C3E] bg-white dark:bg-[#111827] p-7">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-10 h-10 rounded-lg bg-[#FEF2F2] dark:bg-[#2A1519] text-[#B91C1C] dark:text-[#FCA5A5] flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8]">
                Safe Recovery Mode
              </p>
              <h2 className="text-base font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                {this.props.sectionName} hit a snag
              </h2>
            </div>
          </div>

          <p className="text-sm text-[#475569] dark:text-[#CBD5E1] leading-relaxed mb-4">
            Your notes and study progress are safely saved in your browser. Reload this view to keep
            studying without losing your work.
          </p>

          {this.state.errorMessage && (
            <div className="mb-5 rounded-lg border border-[#E2E8F0] dark:border-[#1E293B] bg-[#F8FAFC] dark:bg-[#0B1220] px-3 py-2 text-xs text-[#64748B] dark:text-[#94A3B8] font-mono break-words">
              {this.state.errorMessage}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={this.handleReloadView}
              className="inline-flex items-center gap-2 rounded-lg bg-[#3F9E14] hover:bg-[#348710] dark:bg-[#80FF3B] dark:hover:bg-[#95ff5c] text-white dark:text-zinc-950 text-sm font-semibold px-4 py-2 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3F9E14] focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#111827]"
            >
              <RefreshCw className="w-4 h-4" />
              Reload View
            </button>
            <button
              type="button"
              onClick={this.handleResetHome}
              className="inline-flex items-center gap-2 rounded-lg border border-[#CBD5E1] dark:border-[#334155] bg-white dark:bg-[#0F172A] hover:bg-[#F8FAFC] dark:hover:bg-[#1E293B] text-[#0F172A] dark:text-[#E2E8F0] text-sm font-medium px-4 py-2 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3F9E14] focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#111827]"
            >
              <Home className="w-4 h-4" />
              Reset to Home
            </button>
          </div>
        </div>
      </div>
    );
  }
}
