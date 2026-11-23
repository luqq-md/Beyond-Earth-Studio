import React, { useState, useEffect } from 'react';
import { HelpCircle, ChevronDown, ChevronUp } from 'lucide-react';

interface ToolHelpBannerProps {
  toolId: string;
  title: string;
  whatItDoes: string;
  steps: [string, string, string];
  className?: string;
}

export const ToolHelpBanner: React.FC<ToolHelpBannerProps> = ({
  toolId,
  title,
  whatItDoes,
  steps,
  className = '',
}) => {
  const storageKey = `be_tool_help_collapsed_${toolId}`;

  const [collapsed, setCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(storageKey) === '1';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    try {
      setCollapsed(localStorage.getItem(storageKey) === '1');
    } catch {
      setCollapsed(false);
    }
  }, [storageKey]);

  const toggle = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(storageKey, next ? '1' : '0');
      } catch {
        // ignore storage quota errors
      }
      return next;
    });
  };

  if (collapsed) {
    return (
      <div className={`no-print mb-3 flex items-center justify-end ${className}`}>
        <button
          type="button"
          onClick={toggle}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#DCE3EC] dark:border-[#222C3E] bg-white/80 dark:bg-[#111827]/80 hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B] px-3 py-1.5 text-xs font-medium text-[#475569] dark:text-[#94A3B8] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3F9E14]"
        >
          <HelpCircle className="w-3.5 h-3.5 text-[#3F9E14] dark:text-[#80FF3B]" />
          How to use {title}
          <ChevronDown className="w-3.5 h-3.5" />
        </button>
      </div>
    );
  }

  return (
    <div
      className={`no-print mb-4 rounded-xl border border-[#DCE3EC] dark:border-[#222C3E] bg-[#F8FAFC] dark:bg-[#121926] px-4 py-3.5 ${className}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-2.5 min-w-0">
          <HelpCircle className="w-4 h-4 text-[#3F9E14] dark:text-[#80FF3B] shrink-0 mt-0.5" />
          <div className="min-w-0">
            <h3 className="text-xs sm:text-sm font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
              What {title} Does
            </h3>
            <p className="text-xs text-[#475569] dark:text-[#94A3B8] leading-relaxed mt-0.5">
              {whatItDoes}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={toggle}
          aria-label={`Hide guide for ${title}`}
          className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F8FAFC] hover:bg-[#E2E8F0]/60 dark:hover:bg-[#1E293B] transition-colors shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3F9E14]"
        >
          Hide guide
          <ChevronUp className="w-3.5 h-3.5" />
        </button>
      </div>

      <ol className="mt-3 pt-3 border-t border-[#E2E8F0] dark:border-[#1E2738] grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        {steps.map((step, index) => (
          <li key={index} className="flex items-start gap-2 text-xs text-[#334155] dark:text-[#CBD5E1]">
            <span className="inline-flex items-center justify-center w-5 h-5 rounded-md bg-[#EEF6EA] dark:bg-[#162918] text-[#2B770F] dark:text-[#80FF3B] font-semibold text-[11px] font-mono-tabular shrink-0 mt-0.5">
              {index + 1}
            </span>
            <span className="leading-relaxed">{step}</span>
          </li>
        ))}
      </ol>
    </div>
  );
};
