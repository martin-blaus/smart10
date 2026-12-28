import { strings } from "../i18n/strings";

// Full-screen wait for a room, with a way out in case it never comes.
export function Connecting({ onCancel }: { onCancel?: () => void }) {
  return (
    <div
      role="status"
      className="min-h-screen flex flex-col items-center justify-center bg-background px-6"
    >
      <div className="w-10 h-10 border-4 border-brass border-t-transparent rounded-full animate-spin mb-4" />
      <p className="text-parchment-dim text-sm italic">{strings.onlineConnecting}</p>
      {onCancel && (
        <button onClick={onCancel} className="btn-quiet mt-8">
          {strings.backHome}
        </button>
      )}
    </div>
  );
}
