import { useEffect, useRef, type ReactNode } from "react";

interface Props {
  label: string;
  onClose: () => void; // Escape / the system back gesture
  children: ReactNode;
}

// The app's one modal. A native <dialog>, so the browser traps focus, closes it
// on Escape and gives focus back afterwards.
export function Modal({ label, onClose, children }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-label={label}
      onCancel={(e) => {
        e.preventDefault(); // the parent unmounts it
        onClose();
      }}
      className="fixed inset-0 m-0 w-full h-full max-w-none max-h-none border-0 bg-[#122318]/95 backdrop-blur-sm flex px-6 py-6 overflow-y-auto fade-in [overscroll-behavior:contain]"
    >
      <div className="panel w-full max-w-sm m-auto p-6 text-center">{children}</div>
    </dialog>
  );
}
