import React from 'react';

/* ===== SELECTIONWAY BRAND LOGO (EXACT VECTOR RECREATION) ===== */
export const SelectionWayLogo: React.FC<{ className?: string; size?: number }> = ({
  className = '',
  size = 38,
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 120 120"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-label="SelectionWay Logo"
  >
    <rect width="120" height="120" rx="28" fill="#23252A" />
    {/* Cyan Top & Left Book Frame */}
    <path
      d="M42 48H24V86H40C52 86 55 77 55 60C55 43 58 27 77 27H99"
      stroke="#00C4FF"
      strokeWidth="8"
      strokeLinecap="square"
      strokeLinejoin="round"
    />
    {/* Cyan Horizontal Lines on Right Page */}
    <g stroke="#00C4FF" strokeWidth="4.5" strokeLinecap="round">
      <line x1="72" y1="45" x2="90" y2="45" />
      <line x1="68" y1="53" x2="90" y2="53" />
      <line x1="67" y1="61" x2="90" y2="61" />
      <line x1="69" y1="69" x2="90" y2="69" />
      <line x1="74" y1="77" x2="90" y2="77" />
    </g>
    {/* White Bottom & Right Book Frame */}
    <path
      d="M78 72H96V36H79C66 36 63 45 63 62C63 79 59 95 40 95H21"
      stroke="#FFFFFF"
      strokeWidth="8"
      strokeLinecap="square"
      strokeLinejoin="round"
    />
    {/* White Horizontal Lines on Left Page */}
    <g stroke="#FFFFFF" strokeWidth="4.5" strokeLinecap="round">
      <line x1="30" y1="55" x2="43" y2="55" />
      <line x1="30" y1="62" x2="45" y2="62" />
      <line x1="30" y1="69" x2="46" y2="69" />
      <line x1="30" y1="76" x2="45" y2="76" />
    </g>
  </svg>
);

/* ===== QUICK ACCESS CATEGORY ILLUSTRATIONS (BESPOKE SVG) ===== */
export const MyBatchesSvg: React.FC<{ className?: string }> = ({ className = 'w-12 h-12' }) => (
  <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
    <rect x="10" y="38" width="44" height="11" rx="3.5" fill="#0284C7" />
    <rect x="13" y="41" width="38" height="4" rx="2" fill="#E0F2FE" />
    <rect x="14" y="26" width="38" height="11" rx="3.5" fill="#F59E0B" />
    <rect x="17" y="29" width="32" height="4" rx="2" fill="#FEF3C7" />
    {/* Graduation Cap */}
    <path d="M32 10L54 19L32 28L10 19L32 10Z" fill="#0F172A" stroke="#38BDF8" strokeWidth="2" strokeLinejoin="round" />
    <path d="M20 23.5V31C20 33.5 25.4 36 32 36C38.6 36 44 33.5 44 31V23.5" fill="#1E293B" stroke="#38BDF8" strokeWidth="1.8" />
    <path d="M51 20.5V32" stroke="#FBBF24" strokeWidth="2.4" strokeLinecap="round" />
    <circle cx="51" cy="33.5" r="2.5" fill="#FBBF24" />
  </svg>
);

export const LiveBatchesSvg: React.FC<{ className?: string }> = ({ className = 'w-12 h-12' }) => (
  <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
    <circle cx="32" cy="30" r="22" fill="#EF4444" fillOpacity="0.14" stroke="#EF4444" strokeWidth="2" />
    <circle cx="32" cy="30" r="15" fill="#E11D48" />
    <path d="M28 23.5L39.5 30L28 36.5V23.5Z" fill="#FFFFFF" stroke="#FFFFFF" strokeWidth="1.5" strokeLinejoin="round" />
    {/* Live Broadcast Waves */}
    <path d="M12 19C8.5 24 8.5 36 12 41" stroke="#F87171" strokeWidth="2.4" strokeLinecap="round" />
    <path d="M52 19C55.5 24 55.5 36 52 41" stroke="#F87171" strokeWidth="2.4" strokeLinecap="round" />
    <rect x="20" y="47" width="24" height="9" rx="3" fill="#DC2626" />
    <circle cx="25.5" cy="51.5" r="1.8" fill="#FFFFFF" />
    <path d="M29.5 49.5H31.5V53.5H29.5M34 49.5H36V53.5M38.5 49.5H40.5" stroke="#FFFFFF" strokeWidth="1.4" strokeLinecap="round" />
  </svg>
);

export const RecordedBatchesSvg: React.FC<{ className?: string }> = ({ className = 'w-12 h-12' }) => (
  <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
    <rect x="10" y="12" width="44" height="40" rx="10" fill="#2563EB" />
    <rect x="14" y="16" width="36" height="32" rx="6" fill="#1D4ED8" />
    {/* Film Strip Perforations */}
    <g fill="#BFDBFE">
      <rect x="14" y="18" width="4" height="4" rx="1" />
      <rect x="14" y="26" width="4" height="4" rx="1" />
      <rect x="14" y="34" width="4" height="4" rx="1" />
      <rect x="14" y="42" width="4" height="4" rx="1" />
      <rect x="46" y="18" width="4" height="4" rx="1" />
      <rect x="46" y="26" width="4" height="4" rx="1" />
      <rect x="46" y="34" width="4" height="4" rx="1" />
      <rect x="46" y="42" width="4" height="4" rx="1" />
    </g>
    <path d="M27.5 24.5L40.5 32L27.5 39.5V24.5Z" fill="#FFFFFF" stroke="#FFFFFF" strokeWidth="1.5" strokeLinejoin="round" />
  </svg>
);

/* ===== PREMIUM SUBJECT / CHAPTER SVG MAPPER ===== */
export const SubjectIcon: React.FC<{ topicName: string; className?: string }> = ({
  topicName,
  className = 'w-10 h-10',
}) => {
  const t = (topicName || '').toLowerCase();

  // Geometry / Trigonometry / Mensuration
  if (/(geometry|trigonomet|mensuration|triangle|circle|coordinate|angle|2d|3d)/.test(t)) {
    return (
      <svg viewBox="0 0 44 44" fill="none" className={className} aria-hidden="true">
        <rect width="44" height="44" rx="12" fill="#0EA5E9" fillOpacity="0.14" />
        <path d="M12 31L22 12L32 31H12Z" stroke="#0284C7" strokeWidth="2.2" strokeLinejoin="round" fill="#38BDF8" fillOpacity="0.2" />
        <circle cx="22" cy="24" r="5" stroke="#0EA5E9" strokeWidth="1.8" />
        <path d="M17 31H27" stroke="#0EA5E9" strokeWidth="2.2" strokeLinecap="round" />
      </svg>
    );
  }

  // Number System / Algebra / Maths / Arithmetic / Ratio / Profit / Percentage
  if (/(math|number|algebra|arith|ratio|percent|profit|interest|lcm|hcf|simplif|average|time|work|speed|mixture|pipe|boat|series|di|data)/.test(t)) {
    return (
      <svg viewBox="0 0 44 44" fill="none" className={className} aria-hidden="true">
        <rect width="44" height="44" rx="12" fill="#6366F1" fillOpacity="0.14" />
        <path d="M13 16H31M18 16V30M26 16V27C26 29 27.5 30 29.5 30" stroke="#6366F1" strokeWidth="2.4" strokeLinecap="round" />
        <circle cx="30" cy="12" r="2" fill="#818CF8" />
        <path d="M12 33H21" stroke="#818CF8" strokeWidth="2" strokeLinecap="round" />
      </svg>
    );
  }

  // Reasoning / Logic / Puzzle
  if (/(reason|logic|puzzle|coding|blood|syllogism|dice|clock|calendar|analogy|mirror|figure)/.test(t)) {
    return (
      <svg viewBox="0 0 44 44" fill="none" className={className} aria-hidden="true">
        <rect width="44" height="44" rx="12" fill="#F59E0B" fillOpacity="0.14" />
        <path d="M22 10L32 16V28L22 34L12 28V16L22 10Z" fill="#F59E0B" fillOpacity="0.18" stroke="#D97706" strokeWidth="2" strokeLinejoin="round" />
        <path d="M22 22L32 16M22 22L12 16M22 22V34" stroke="#F59E0B" strokeWidth="2" strokeLinecap="round" />
      </svg>
    );
  }

  // English / Grammar / Vocab / Comprehension
  if (/(english|grammar|vocab|comprehen|tense|noun|verb|idiom|synonym|cloze|narration|voice)/.test(t)) {
    return (
      <svg viewBox="0 0 44 44" fill="none" className={className} aria-hidden="true">
        <rect width="44" height="44" rx="12" fill="#10B981" fillOpacity="0.14" />
        <path d="M12 14C12 12.9 12.9 12 14 12H22V31H14C12.9 31 12 31.9 12 33V14Z" fill="#10B981" fillOpacity="0.2" stroke="#059669" strokeWidth="2" />
        <path d="M32 14C32 12.9 31.1 12 30 12H22V31H30C31.1 31 32 31.9 32 33V14Z" stroke="#10B981" strokeWidth="2" />
        <path d="M15.5 18H19M15.5 22H19M25 18H28.5M25 22H28.5" stroke="#10B981" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
    );
  }

  // Physics / Science / Chemistry / Biology
  if (/(science|physics|chem|bio|atom|optics|electric|cell|botany|zoology|motion|force)/.test(t)) {
    return (
      <svg viewBox="0 0 44 44" fill="none" className={className} aria-hidden="true">
        <rect width="44" height="44" rx="12" fill="#06B6D4" fillOpacity="0.14" />
        <ellipse cx="22" cy="22" rx="12" ry="5" transform="rotate(45 22 22)" stroke="#06B6D4" strokeWidth="2" />
        <ellipse cx="22" cy="22" rx="12" ry="5" transform="rotate(-45 22 22)" stroke="#0891B2" strokeWidth="2" />
        <circle cx="22" cy="22" r="2.8" fill="#06B6D4" />
      </svg>
    );
  }

  // Polity / Constitution / Law / Economy
  if (/(polity|constit|law|econom|budget|bank|rbi|tax|article|parliament)/.test(t)) {
    return (
      <svg viewBox="0 0 44 44" fill="none" className={className} aria-hidden="true">
        <rect width="44" height="44" rx="12" fill="#8B5CF6" fillOpacity="0.14" />
        <path d="M12 17L22 11L32 17H12Z" fill="#8B5CF6" fillOpacity="0.25" stroke="#7C3AED" strokeWidth="2" strokeLinejoin="round" />
        <path d="M15 17V29M22 17V29M29 17V29M12 31H32" stroke="#8B5CF6" strokeWidth="2.2" strokeLinecap="round" />
      </svg>
    );
  }

  // History / Geography / Static GK / Current Affairs
  if (/(history|geog|static|gk|gs|current|river|mountain|world|india|ancient|medieval|modern)/.test(t)) {
    return (
      <svg viewBox="0 0 44 44" fill="none" className={className} aria-hidden="true">
        <rect width="44" height="44" rx="12" fill="#EC4899" fillOpacity="0.14" />
        <circle cx="22" cy="22" r="10.5" stroke="#DB2777" strokeWidth="2" fill="#EC4899" fillOpacity="0.15" />
        <ellipse cx="22" cy="22" rx="4.5" ry="10.5" stroke="#EC4899" strokeWidth="1.6" />
        <path d="M12 22H32" stroke="#EC4899" strokeWidth="1.6" />
      </svg>
    );
  }

  // Computer / IT
  if (/(computer|cpu|network|software|internet|hardware|memory)/.test(t)) {
    return (
      <svg viewBox="0 0 44 44" fill="none" className={className} aria-hidden="true">
        <rect width="44" height="44" rx="12" fill="#3B82F6" fillOpacity="0.14" />
        <rect x="14" y="14" width="16" height="16" rx="3" fill="#3B82F6" fillOpacity="0.2" stroke="#2563EB" strokeWidth="2" />
        <rect x="19" y="19" width="6" height="6" rx="1" fill="#3B82F6" />
        <path d="M18 10V14M26 10V14M18 30V34M26 30V34M10 18H14M10 26H14M30 18H34M30 26H34" stroke="#3B82F6" strokeWidth="2" strokeLinecap="round" />
      </svg>
    );
  }

  // Default Chapter / Introduction Icon
  return (
    <svg viewBox="0 0 44 44" fill="none" className={className} aria-hidden="true">
      <rect width="44" height="44" rx="12" fill="#0EA5E9" fillOpacity="0.14" />
      <rect x="12" y="11" width="20" height="22" rx="4" fill="#0EA5E9" fillOpacity="0.18" stroke="#0284C7" strokeWidth="2" />
      <path d="M19 17.5L27 22L19 26.5V17.5Z" fill="#0EA5E9" />
    </svg>
  );
};
