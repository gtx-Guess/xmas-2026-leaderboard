/**
 * Step title with a back button and progress dots. When editing a saved photo there are no steps to count:
 * pass `tag` instead of `step` (shown where the dots go) and `onCancel` for a "Cancel" button on the right.
 */
export function StepHeader({
  step,
  tag,
  title,
  hint,
  onBack,
  onCancel,
}: {
  step?: 1 | 2 | 3;
  tag?: string;
  title: string;
  hint: string;
  onBack?: () => void;
  onCancel?: () => void;
}) {
  return (
    <header className="join-header">
      <div className="join-header-row">
        {onBack ? (
          <button className="join-back" onClick={onBack} aria-label="Back">
            <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden>
              <path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        ) : (
          <span className="join-back-spacer" />
        )}
        {step ? (
          <ol className="join-dots" aria-label={`Step ${step} of 3`}>
            {[1, 2, 3].map((n) => (
              <li key={n} className={n === step ? 'is-current' : n < step ? 'is-done' : ''} />
            ))}
          </ol>
        ) : (
          <span className="join-header-tag">{tag}</span>
        )}
        {onCancel ? (
          <button className="join-cancel" onClick={onCancel}>
            Cancel
          </button>
        ) : (
          <span className="join-back-spacer" />
        )}
      </div>
      <h1>{title}</h1>
      <p className="join-hint">{hint}</p>
    </header>
  );
}
