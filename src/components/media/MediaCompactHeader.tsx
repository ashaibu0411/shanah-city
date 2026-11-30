export function MediaCompactHeader({ title = "Media" }: { title?: string }) {
  return (
    <header className="media-v3-header">
      <h1 className="font-display">{title}</h1>
    </header>
  );
}
