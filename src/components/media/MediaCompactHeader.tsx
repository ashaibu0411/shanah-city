type MediaCompactHeaderProps = {
  title?: string;
};

export function MediaCompactHeader({ title = "Media" }: MediaCompactHeaderProps) {
  return (
    <header className="media-v3-header flex items-end justify-between gap-3 pb-1 pt-0.5">
      <div className="min-w-0">
        <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-gold-700 dark:text-gold-400">
          Watch &amp; Listen
        </p>
        <h1 className="font-display text-2xl font-semibold leading-tight tracking-tight text-night-900 dark:text-sand-50">
          {title}
        </h1>
      </div>
    </header>
  );
}