export function BrandShieldIcon({ className = '' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 40 40" fill="none" aria-hidden="true">
      <path
        d="M20 3L34 9V20C34 28.5 27.9 34.8 20 37.5C12.1 34.8 6 28.5 6 20V9L20 3Z"
        fill="url(#mmShieldGold)"
        stroke="#774107"
        strokeWidth="2.5"
      />
      <path
        d="M20 7.2L30 11.5V19.8C30 26.2 25.6 31.1 20 33.4C14.4 31.1 10 26.2 10 19.8V11.5L20 7.2Z"
        fill="url(#mmShieldBlue)"
      />
      <path
        d="M20 11.5L22.6 17L28.5 17.7L24.1 21.8L25.2 27.6L20 24.7L14.8 27.6L15.9 21.8L11.5 17.7L17.4 17L20 11.5Z"
        fill="#FFE366"
        stroke="#7A4409"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <defs>
        <linearGradient id="mmShieldGold" x1="20" y1="3" x2="20" y2="37.5" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FFE873" />
          <stop offset="1" stopColor="#D7880B" />
        </linearGradient>
        <linearGradient id="mmShieldBlue" x1="20" y1="7" x2="20" y2="33" gradientUnits="userSpaceOnUse">
          <stop stopColor="#2F72C4" />
          <stop offset="1" stopColor="#143A72" />
        </linearGradient>
      </defs>
    </svg>
  );
}

export function TabNewsIcon({ active }: { active?: boolean }) {
  const fill = active ? '#633804' : '#85C3FF';
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="4" y="3" width="16" height="18" rx="3" fill={fill} />
      <rect x="7" y="7" width="10" height="3" rx="1" fill={active ? '#FFE66D' : '#133768'} />
      <rect x="7" y="12" width="10" height="2" rx="1" fill={active ? '#FFE66D' : '#133768'} />
      <rect x="7" y="16" width="6" height="2" rx="1" fill={active ? '#FFE66D' : '#133768'} />
    </svg>
  );
}

export function TabCreatorsIcon({ active }: { active?: boolean }) {
  const fill = active ? '#633804' : '#FFD34D';
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M12 2.8L14.9 8.7L21.4 9.6L16.7 14.2L17.8 20.7L12 17.6L6.2 20.7L7.3 14.2L2.6 9.6L9.1 8.7L12 2.8Z"
        fill={fill}
        stroke={active ? '#4A2902' : '#805209'}
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function TabEventsIcon({ active }: { active?: boolean }) {
  const fill = active ? '#633804' : '#FFD34D';
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M6 4H18V9C18 12.3 15.3 15 12 15C8.7 15 6 12.3 6 9V4Z"
        fill={fill}
      />
      <path d="M6 6H3.5C3.5 9 4.5 10.5 6 11" stroke={fill} strokeWidth="2" strokeLinecap="round" />
      <path d="M18 6H20.5C20.5 9 19.5 10.5 18 11" stroke={fill} strokeWidth="2" strokeLinecap="round" />
      <rect x="10.5" y="15" width="3" height="3" fill={fill} />
      <rect x="7" y="18" width="10" height="3" rx="1.5" fill={fill} />
    </svg>
  );
}

export function ChevronIcon({ direction = 'right' }: { direction?: 'left' | 'right' | 'down' }) {
  const rotate = direction === 'left' ? 180 : direction === 'down' ? 90 : 0;
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 16 16"
      fill="none"
      style={{ transform: `rotate(${rotate}deg)`, flexShrink: 0 }}
      aria-hidden="true"
    >
      <path
        d="M6 3.5L10.5 8L6 12.5"
        stroke="currentColor"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function ArchiveIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="3" y="4" width="18" height="4.5" rx="1.5" fill="#FFD34D" />
      <path
        d="M4.5 9.5H19.5V18C19.5 19.1 18.6 20 17.5 20H6.5C5.4 20 4.5 19.1 4.5 18V9.5Z"
        fill="#7EB7F6"
      />
      <rect x="9.5" y="12.5" width="5" height="2" rx="1" fill="#102E56" />
    </svg>
  );
}

export function BalanceScaleIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M12 4V20M7 20H17M5 8L19 6" stroke="#FFD34D" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M5 8L2.5 13H7.5L5 8Z" fill="#4EC464" />
      <path d="M19 6L16.5 11H21.5L19 6Z" fill="#EF5D65" />
    </svg>
  );
}

export function LockIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M7 10V7.5C7 4.8 9.2 3 12 3C14.8 3 17 4.8 17 7.5V10" stroke="#9FC2EC" strokeWidth="2.4" />
      <rect x="5" y="10" width="14" height="11" rx="2.5" fill="#9FC2EC" />
    </svg>
  );
}
