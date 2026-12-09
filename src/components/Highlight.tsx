interface HighlightProps {
  text: string;
  query: string;
}

/** Case-insensitive highlighting for the first occurrence of each query token. */
export function Highlight({ text, query }: HighlightProps) {
  const trimmed = query.trim();
  if (!trimmed) return <>{text}</>;

  const tokens = [...new Set(trimmed.split(/\s+/).filter((token) => token.length > 1))];
  if (tokens.length === 0) return <>{text}</>;

  const pattern = new RegExp(
    `(${tokens.map((token) => token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`,
    'gi',
  );
  const parts = text.split(pattern);
  const tokenSet = new Set(tokens.map((token) => token.toLowerCase()));
  return (
    <>
      {parts.map((part, index) =>
        tokenSet.has(part.toLowerCase()) ? (
          <mark key={index}>{part}</mark>
        ) : (
          <span key={index}>{part}</span>
        ),
      )}
    </>
  );
}
