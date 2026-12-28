import type { DataSettings } from '../../../lib/types';

export function StorageHeroCard({
  settings,
  saving,
  onClearCache,
}: {
  settings: DataSettings;
  saving: boolean;
  onClearCache: () => void;
}) {
  return (
    <div className="storage-hero">
      <div className="storage-hero__top">
        <div>
          <div className="storage-hero__eyebrow">Estimated Storage Used</div>
          <strong className="storage-hero__total">{settings.formatted_total_used}</strong>
        </div>
        <button
          type="button"
          className="storage-hero__clear"
          disabled={saving}
          onClick={onClearCache}
        >
          <span>Clear Cache</span>
        </button>
      </div>

      <div className="storage-hero__bar" aria-label="Storage breakdown">
        {settings.breakdown && settings.breakdown.length > 0 && settings.total_used_bytes > 0 ? (
          settings.breakdown.map((item) => {
            const total = Math.max(settings.total_used_bytes, 1);
            const pct = item.size_bytes > 0
              ? Math.max(Math.min((item.size_bytes / total) * 100, 100), 4)
              : 0;
            if (pct === 0) return null;
            return (
              <div
                key={item.category}
                className="storage-hero__segment"
                title={
                  item.category === 'Local App File Cache'
                    ? `${item.category}: ${item.formatted_size}`
                    : `${item.category}: ${item.formatted_size} (${item.count})`
                }
                style={{ width: `${pct}%`, backgroundColor: item.color }}
              />
            );
          })
        ) : (
          <div className="storage-hero__fill" />
        )}
      </div>

      {settings.breakdown && settings.breakdown.length > 0 && (
        <div className="storage-hero__legend">
          {settings.breakdown.map((item) => (
            <div key={item.category} className="storage-hero__legend-item">
              <span className="storage-hero__dot" style={{ backgroundColor: item.color }} aria-hidden="true" />
              <div className="storage-hero__legend-copy">
                <span className="storage-hero__legend-label">{item.category}</span>
                <span className="storage-hero__legend-value">
                  {item.category === 'Local App File Cache'
                    ? item.formatted_size
                    : `${item.formatted_size} (${item.count})`}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
