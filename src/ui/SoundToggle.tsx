export function SoundToggle({ on, onToggle }: { on: boolean; onToggle: () => void }) {
  return (
    <button type="button" className="quiet icon" onClick={onToggle} aria-pressed={on} aria-label={on ? 'Sound on' : 'Sound off'} title={on ? 'Mute sound' : 'Turn sound on'}>
      <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round">
        <path d="M3 7h2.6L9 4.2v9.6L5.6 11H3z" />
        {on ? (
          <>
            <path d="M11.6 6.6a3.4 3.4 0 0 1 0 4.8" />
            <path d="M13.6 4.6a6.2 6.2 0 0 1 0 8.8" />
          </>
        ) : (
          <path d="M12 7l4 4M16 7l-4 4" />
        )}
      </svg>
    </button>
  );
}
