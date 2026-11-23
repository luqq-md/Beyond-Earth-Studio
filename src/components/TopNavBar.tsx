import { useState } from 'react';
import { Menu, X } from 'lucide-react';
import { NavSectionId } from '../types/hero';

interface NavItem {
  id: NavSectionId;
  label: string;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'device', label: 'Device' },
  { id: 'real-stories', label: 'Real Stories' },
  { id: 'science', label: 'Science' },
  { id: 'plans', label: 'Plans' },
  { id: 'reach-us', label: 'Reach Us' },
];

export interface TopNavBarProps {
  activeSection: NavSectionId;
  onSelectSection: (id: NavSectionId) => void;
  onLaunchWorkspace: () => void;
  isSoftwareGl: boolean;
}

export function TopNavBar({
  activeSection,
  onSelectSection,
  onLaunchWorkspace,
  isSoftwareGl,
}: TopNavBarProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Use backdrop-blur-md on GPU; solid-translucent fallback on software WebGL so frame pacing never stalls
  const glassClass = isSoftwareGl ? 'bg-zinc-900/94' : 'bg-zinc-900/90 backdrop-blur-md';

  return (
    <header className="pointer-events-none fixed top-0 left-0 right-0 z-30 px-4 sm:px-7 pt-4 sm:pt-6">
      <div className="relative flex items-center justify-between md:justify-center max-w-[1440px] mx-auto">
        {/* Mobile Menu Trigger (shown only below md so desktop nav stays centered) */}
        <button
          type="button"
          onClick={() => setMobileMenuOpen((v) => !v)}
          aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
          aria-expanded={mobileMenuOpen}
          data-cursor-interactive="true"
          className={`pointer-events-auto md:hidden inline-flex items-center justify-center w-11 h-11 rounded-full ${glassClass} text-white border border-white/10 shadow-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7CFF3B]`}
        >
          {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>

        {/* Centered Floating Dark Translucent Pill Navigation Bar */}
        <nav
          aria-label="Primary navigation"
          className={`pointer-events-auto hidden md:flex items-center gap-1 ${glassClass} rounded-full p-1.5 border border-white/10 shadow-[0_12px_36px_rgba(9,16,28,0.28)]`}
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectSection(item.id)}
                data-cursor-interactive="true"
                aria-current={isActive ? 'page' : undefined}
                className={`px-4 py-2 rounded-full text-[13px] font-medium whitespace-nowrap shrink-0 transition-all duration-200 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7CFF3B] ${
                  isActive
                    ? 'bg-white text-zinc-950 font-semibold shadow-sm'
                    : 'text-white/75 hover:text-white hover:bg-white/10'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Top-Right Separate Dark Pill CTA Button with Pulsing Emerald Status Dot */}
        <div className="pointer-events-auto md:absolute md:right-0 md:top-1/2 md:-translate-y-1/2">
          <button
            type="button"
            onClick={onLaunchWorkspace}
            data-cursor-interactive="true"
            className={`group inline-flex items-center gap-2.5 ${glassClass} hover:bg-zinc-800 text-white text-[13px] font-semibold px-4 sm:px-5 py-2.5 rounded-full border border-white/12 shadow-[0_12px_36px_rgba(9,16,28,0.28)] transition-all duration-200 whitespace-nowrap shrink-0 cursor-pointer active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7CFF3B]`}
          >
            <span className="relative flex h-2.5 w-2.5 items-center justify-center" aria-hidden="true">
              <span className="animate-emerald-ring absolute inline-flex h-full w-full rounded-full bg-emerald-400" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.9)]" />
            </span>
            <span>Launch Workspace</span>
          </button>
        </div>
      </div>

      {/* Responsive Mobile Navigation Sheet */}
      {mobileMenuOpen && (
        <div
          className={`pointer-events-auto md:hidden mt-3 rounded-2xl ${glassClass} border border-white/12 p-2 shadow-2xl`}
        >
          <div className="flex flex-col gap-1">
            {NAV_ITEMS.map((item) => {
              const isActive = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onSelectSection(item.id);
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full text-left px-4 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-white text-zinc-950 font-semibold'
                      : 'text-white/80 hover:text-white hover:bg-white/10'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </header>
  );
}
