/**
 * The short message at the bottom of the screen after an action (saved, refused, coming soon).
 * Pair it with `useNotice` (lib/hooks), which clears the message after a moment. Renders nothing while empty.
 */
export function Notice({ message }: { message: string | null | undefined }) {
  if (!message) return null;
  return (
    <p
      role="status"
      className="fixed inset-x-4 bottom-6 z-[60] mx-auto max-w-md rounded-md bg-inverse-surface px-5 py-3 text-center text-sm font-semibold text-inverse-on-surface shadow-ambient-lg"
    >
      {message}
    </p>
  );
}
