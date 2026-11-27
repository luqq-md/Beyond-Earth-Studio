import { memo } from 'react';

interface TriggerIconProps {
  active?: boolean;
  onDark?: boolean;
  className?: string;
}

/**
 * Bespoke top-left-most "Features & Study Tools" trigger icon.
 * Modular 3+1 bento grid where the top-right diamond module pivots
 * and illuminates when the Features & Tools sidebar is open.
 */
export const StudyToolsTriggerIcon = memo(function StudyToolsTriggerIcon({
  active = false,
  className = 'w-[18px] h-[18px]',
}: TriggerIconProps) {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={className}
    >
      {/* Top-left module */}
      <rect
        x="2.25"
        y="2.25"
        width="6.25"
        height="6.25"
        rx="1.85"
        stroke="currentColor"
        strokeWidth="1.65"
        fill={active ? 'currentColor' : 'none'}
        fillOpacity={active ? 0.14 : 0}
        className="transition-all duration-200"
      />
      {/* Bottom-left module */}
      <rect
        x="2.25"
        y="11.5"
        width="6.25"
        height="6.25"
        rx="1.85"
        stroke="currentColor"
        strokeWidth="1.65"
        fill={active ? 'currentColor' : 'none'}
        fillOpacity={active ? 0.14 : 0}
        className="transition-all duration-200"
      />
      {/* Bottom-right module */}
      <rect
        x="11.5"
        y="11.5"
        width="6.25"
        height="6.25"
        rx="1.85"
        stroke="currentColor"
        strokeWidth="1.65"
        fill={active ? 'currentColor' : 'none'}
        fillOpacity={active ? 0.14 : 0}
        className="transition-all duration-200"
      />
      {/* Top-right signature pivoting feature diamond */}
      <g
        style={{
          transformOrigin: '14.625px 5.375px',
          transform: active ? 'rotate(45deg) scale(1.06)' : 'rotate(0deg) scale(1)',
          transition: 'transform 200ms cubic-bezier(0.16, 1, 0.3, 1)',
        }}
        className="group-hover:scale-110"
      >
        <rect
          x="12"
          y="2.75"
          width="5.25"
          height="5.25"
          rx="1.45"
          className={
            active
              ? 'fill-[#3F9E14] stroke-[#3F9E14] dark:fill-[#80FF3B] dark:stroke-[#80FF3B]'
              : 'fill-[#3F9E14]/20 stroke-[#3F9E14] dark:fill-[#80FF3B]/20 dark:stroke-[#80FF3B] transition-colors duration-150 group-hover:fill-[#3F9E14]/35 dark:group-hover:fill-[#80FF3B]/35'
          }
          strokeWidth="1.5"
        />
      </g>
    </svg>
  );
});

/**
 * Bespoke top-right-most "AI Buddy & Chatbot Studio" trigger icon.
 * Conversational speech contour housing a crisp 4-point intelligence star
 * that smoothly scales and illuminates when the AI Study Studio is open.
 */
export const AIBuddyTriggerIcon = memo(function AIBuddyTriggerIcon({
  active = false,
  onDark = false,
  className = 'w-[18px] h-[18px]',
}: TriggerIconProps) {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={`${className} transition-transform duration-180 group-hover:scale-105`}
    >
      {/* Clean geometric chat bubble silhouette */}
      <path
        d="M4.2 3.25H15.8C16.88 3.25 17.75 4.12 17.75 5.2V12.6C17.75 13.68 16.88 14.55 15.8 14.55H9.35L5.45 17.35C4.88 17.76 4.1 17.35 4.1 16.65V14.55H4.2C3.12 14.55 2.25 13.68 2.25 12.6V5.2C2.25 4.12 3.12 3.25 4.2 3.25Z"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
        fill={active ? 'currentColor' : 'none'}
        fillOpacity={active ? 0.14 : 0}
        className="transition-all duration-200"
      />
      {/* Crisp 4-point intelligence star centered inside chat bubble */}
      <path
        d="M10 5.55L10.92 7.98L13.35 8.9L10.92 9.82L10 12.25L9.08 9.82L6.65 8.9L9.08 7.98L10 5.55Z"
        style={{
          transformOrigin: '10px 8.9px',
          transform: active ? 'scale(1.1) rotate(0deg)' : 'scale(0.96) rotate(-10deg)',
          transition: 'transform 200ms cubic-bezier(0.16, 1, 0.3, 1)',
        }}
        className={
          onDark
            ? 'fill-[#80FF3B]'
            : active
              ? 'fill-[#3F9E14] dark:fill-[#80FF3B]'
              : 'fill-[#3F9E14] dark:fill-[#80FF3B] opacity-90'
        }
      />
      {/* Companion micro-orbit accent dot */}
      <circle
        cx="14.5"
        cy="6.1"
        r="1.05"
        className={`transition-transform duration-200 group-hover:scale-125 ${
          onDark
            ? 'fill-[#80FF3B]'
            : active
              ? 'fill-[#3F9E14] dark:fill-[#80FF3B]'
              : 'fill-current opacity-60'
        }`}
        style={{ transformOrigin: '14.5px 6.1px' }}
      />
    </svg>
  );
});
