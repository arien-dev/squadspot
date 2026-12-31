export function BrandMark({ compact = false }: { compact?: boolean }) {
  return (
    <div className={`brand${compact ? ' brand-compact' : ''}`}>
      <span className="brand-mark" aria-hidden="true">
        <span className="brand-ring" />
        <span className="brand-dot" />
      </span>
      <span className="brand-name">SQUADSPOT</span>
    </div>
  );
}
