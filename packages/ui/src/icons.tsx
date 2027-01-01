export function BrandShieldIcon({ className = '' }: { className?: string }) {
  return (
    <img
      src="/assets/icon_temple.png?v=20261231c"
      alt=""
      width={32}
      height={32}
      aria-hidden="true"
      className={className}
      style={{ objectFit: 'contain' }}
    />
  );
}

export function TabNewsIcon({ active }: { active?: boolean }) {
  return (
    <img
      src="/assets/icon_scroll.png?v=20261231c"
      alt=""
      width={19}
      height={19}
      aria-hidden="true"
      style={{
        width: 19,
        height: 19,
        objectFit: 'contain',
        filter: active ? 'drop-shadow(0 1px 0 rgba(255,255,255,0.45))' : 'drop-shadow(0 1px 0 rgba(0,0,0,0.35))',
      }}
    />
  );
}

export function TabCreatorsIcon({ active }: { active?: boolean }) {
  return (
    <img
      src="/assets/icon_cards.png?v=20261231c"
      alt=""
      width={19}
      height={19}
      aria-hidden="true"
      style={{
        width: 19,
        height: 19,
        objectFit: 'contain',
        filter: active ? 'drop-shadow(0 1px 0 rgba(255,255,255,0.45))' : 'drop-shadow(0 1px 0 rgba(0,0,0,0.35))',
      }}
    />
  );
}

export function TabEventsIcon({ active }: { active?: boolean }) {
  return (
    <img
      src="/assets/icon_trophy.png?v=20261231c"
      alt=""
      width={19}
      height={19}
      aria-hidden="true"
      style={{
        width: 19,
        height: 19,
        objectFit: 'contain',
        filter: active ? 'drop-shadow(0 1px 0 rgba(255,255,255,0.45))' : 'drop-shadow(0 1px 0 rgba(0,0,0,0.35))',
      }}
    />
  );
}

export function MythsHelmetIcon() {
  return (
    <img
      src="/assets/icon_helmet.png?v=20261231c"
      alt=""
      width={20}
      height={20}
      aria-hidden="true"
      style={{ width: 20, height: 20, objectFit: 'contain' }}
    />
  );
}

export function ChampionsCrownIcon() {
  return (
    <img
      src="/assets/icon_crown.png?v=20261231c"
      alt=""
      width={20}
      height={20}
      aria-hidden="true"
      style={{ width: 20, height: 20, objectFit: 'contain' }}
    />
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
        d="M5.5 3L10.5 8L5.5 13"
        stroke="currentColor"
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function ArchiveIcon() {
  return (
    <img
      src="/assets/icon_scroll.png?v=20261231c"
      alt=""
      width={20}
      height={20}
      aria-hidden="true"
      style={{ width: 20, height: 20, objectFit: 'contain', flexShrink: 0 }}
    />
  );
}

export function BalanceScaleIcon() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true" style={{ flexShrink: 0 }}>
      <path
        d="M12 4V20M7.5 20H16.5M4.5 8L19.5 6"
        stroke="#1E1828"
        strokeWidth="3.6"
        strokeLinecap="round"
      />
      <path
        d="M12 4V20M7.5 20H16.5M4.5 8L19.5 6"
        stroke="#FFD43B"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <path d="M4.5 8.5L1.8 14H7.2L4.5 8.5Z" fill="#34BD4B" stroke="#1E1828" strokeWidth="1.6" strokeLinejoin="round" />
      <path d="M19.5 6.5L16.8 12H22.2L19.5 6.5Z" fill="#ED433C" stroke="#1E1828" strokeWidth="1.6" strokeLinejoin="round" />
    </svg>
  );
}

export function LockIcon() {
  return (
    <img
      src="/assets/icon_lock.png?v=20261231c"
      alt=""
      width={18}
      height={18}
      aria-hidden="true"
      style={{ width: 18, height: 18, objectFit: 'contain' }}
    />
  );
}

export function DiscordIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" style={{ flexShrink: 0 }}>
      <path d="M19.7 5.3A16.5 16.5 0 0 0 15.6 4l-.5 1a15.2 15.2 0 0 0-6.2 0L8.4 4A16.5 16.5 0 0 0 4.3 5.3C1.7 9.2 1 13 1.3 16.7a16.8 16.8 0 0 0 5 2.5l1.1-1.7c-.6-.2-1.2-.5-1.7-.9.4.2 1 .4 1.5.6a11.7 11.7 0 0 0 9.6 0c.5-.2 1.1-.4 1.5-.6-.5.4-1.1.7-1.7.9l1.1 1.7a16.8 16.8 0 0 0 5-2.5c.4-4.3-.7-8-3-11.4ZM8.7 14.3c-1 0-1.8-.9-1.8-2s.8-2 1.8-2 1.8.9 1.8 2-.8 2-1.8 2Zm6.6 0c-1 0-1.8-.9-1.8-2s.8-2 1.8-2 1.8.9 1.8 2-.8 2-1.8 2Z" />
    </svg>
  );
}

export function YouTubeIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" style={{ flexShrink: 0 }}>
      <path d="M22.5 7.2a2.9 2.9 0 0 0-2-2C18.7 4.7 12 4.7 12 4.7s-6.7 0-8.5.5a2.9 2.9 0 0 0-2 2C1 9 1 12 1 12s0 3 .5 4.8a2.9 2.9 0 0 0 2 2c1.8.5 8.5.5 8.5.5s6.7 0 8.5-.5a2.9 2.9 0 0 0 2-2C23 15 23 12 23 12s0-3-.5-4.8ZM9.8 15.2V8.8l5.6 3.2-5.6 3.2Z" />
    </svg>
  );
}

export function RedditIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" style={{ flexShrink: 0 }}>
      <path d="M22 12a2.3 2.3 0 0 0-3.9-1.6 10.6 10.6 0 0 0-5.4-1.6l1-4.3 3 .7a1.7 1.7 0 1 0 .4-1.3l-3.6-.8a.6.6 0 0 0-.7.5L11.5 8.8a10.6 10.6 0 0 0-5.5 1.6 2.3 2.3 0 1 0-2.5 3.7 4 4 0 0 0-.1 1c0 3.7 3.9 6.7 8.6 6.7s8.6-3 8.6-6.7a4 4 0 0 0-.1-1A2.3 2.3 0 0 0 22 12Zm-13.4 1.6a1.4 1.4 0 1 1 2.8 0 1.4 1.4 0 0 1-2.8 0Zm6.8 3.6c-.8.8-2.2 1.1-3.4 1.1s-2.6-.3-3.4-1.1a.6.6 0 0 1 .8-.8c.6.6 1.6.8 2.6.8s2-.2 2.6-.8a.6.6 0 0 1 .8.8Zm-1.2-2.2a1.4 1.4 0 1 1 1.4-1.4 1.4 1.4 0 0 1-1.4 1.4Z" />
    </svg>
  );
}

export function RedeemTicketIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true" style={{ flexShrink: 0 }}>
      <path
        d="M3 8a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-2a2 2 0 0 0 0-4V8Z"
        fill="#FFE259"
        stroke="#4E2700"
        strokeWidth="2"
      />
      <path d="M9 9.5L15 14.5M15 9.5L9 14.5" stroke="#4E2700" strokeWidth="2.1" strokeLinecap="round" />
    </svg>
  );
}

export function FeedbackBugIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true" style={{ flexShrink: 0 }}>
      <rect x="4" y="5" width="16" height="12" rx="3" fill="#FFF7E2" stroke="#153C6E" strokeWidth="2" />
      <path d="M8 17v3l4-3" fill="#FFF7E2" stroke="#153C6E" strokeWidth="2" strokeLinejoin="round" />
      <path d="M8.5 10.5h7M8.5 13.5h4.5" stroke="#153C6E" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}
