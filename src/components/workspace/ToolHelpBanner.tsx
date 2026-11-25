import React, { useEffect, useState } from 'react';
import { HelpCircle, ChevronDown, ChevronUp } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';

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
  const storageKey = `be_tool_help_open_${toolId}`;

  // Collapsed by default so students see the interactive canvas immediately above the fold
  const [expanded, setExpanded] = useState<boolean>(() => {
    try {
      return localStorage.getItem(storageKey) === '1';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    try {
      setExpanded(localStorage.getItem(storageKey) === '1');
    } catch {
      setExpanded(false);
    }
  }, [storageKey]);

  const toggle = () => {
    setExpanded((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(storageKey, next ? '1' : '0');
      } catch {
        // ignore storage quota errors
      }
      return next;
    });
  };

  return (
    <div className={`no-print ${className}`}>
      <div className="flex items-center justify-between gap-3 rounded-xl border border-[#E5ECF4] dark:border-[#1E2738] bg-[#F8FAFC]/80 dark:bg-[#111826]/80 px-3 py-1.5">
        <div className="flex items-center gap-2 min-w-0">
          <HelpCircle className="w-3.5 h-3.5 text-[#3F9E14] dark:text-[#80FF3B] shrink-0" />
          <p className="text-xs text-[#475569] dark:text-[#94A3B8] truncate">
            <span className="font-semibold text-[#0F172A] dark:text-[#F8FAFC] mr-1.5">
              {title}:
            </span>
            <span>{whatItDoes}</span>
          </p>
        </div>

        <button
          type="button"
          onClick={toggle}
          aria-expanded={expanded}
          className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold text-[#2E7D10] dark:text-[#80FF3B] hover:bg-[#E7F4E1] dark:hover:bg-[#142718] transition-colors shrink-0 cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3F9E14]"
        >
          <span>{expanded ? 'Hide steps' : '3-Step Guide'}</span>
          {expanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
        </button>
      </div>

      <AnimatePresence initial={false}>
        {expanded && (
          <motion.ol
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            className="mt-2 rounded-xl border border-[#DCE3EC] dark:border-[#222C3E] bg-[#F8FAFC] dark:bg-[#121926] px-4 py-3 grid grid-cols-1 sm:grid-cols-3 gap-2.5"
          >
            {steps.map((step, index) => (
              <li
                key={index}
                className="flex items-start gap-2 text-xs text-[#334155] dark:text-[#CBD5E1]"
              >
                <span className="inline-flex items-center justify-center w-5 h-5 rounded-md bg-[#EEF6EA] dark:bg-[#162918] text-[#2B770F] dark:text-[#80FF3B] font-semibold text-[11px] font-mono-tabular shrink-0 mt-0.5">
                  {index + 1}
                </span>
                <span className="leading-relaxed">{step}</span>
              </li>
            ))}
          </motion.ol>
        )}
      </AnimatePresence>
    </div>
  );
};
