import { useEffect, useRef } from "react";

interface Props {
  message: string;
  confirmLabel: string;
  cancelLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
}

// Themed in-app confirmation. A native modal <dialog>, so the browser traps
// focus, closes it on Escape and gives focus back afterwards.
export function ConfirmDialog({
  message,
  confirmLabel,
  cancelLabel,
  onConfirm,
  onCancel,
}: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-label={message}
      onCancel={(e) => {
        e.preventDefault(); // the parent unmounts it
        onCancel();
      }}
      className="fixed inset-0 m-0 w-full h-full max-w-none max-h-none border-0 bg-[#122318]/95 backdrop-blur-sm flex items-center justify-center px-6 fade-in [overscroll-behavior:contain]"
    >
      <div className="panel w-full max-w-sm p-6 text-center">
        <p className="font-display text-xl text-parchment mb-6 text-balance">
          {message}
        </p>
        <div className="flex flex-col gap-2.5">
          <button onClick={onConfirm} className="btn-brass text-base">
            {confirmLabel}
          </button>
          <button onClick={onCancel} className="btn-quiet text-base">
            {cancelLabel}
          </button>
        </div>
      </div>
    </dialog>
  );
}
