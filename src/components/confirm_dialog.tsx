import { Modal } from "./modal";

interface Props {
  message: string;
  confirmLabel: string;
  cancelLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
}

// Themed in-app confirmation.
export function ConfirmDialog(props: Props) {
  return (
    <Modal label={props.message} onClose={props.onCancel}>
      <ConfirmPrompt {...props} />
    </Modal>
  );
}

// The question and its two buttons, for a modal that is already open.
export function ConfirmPrompt({ message, confirmLabel, cancelLabel, onConfirm, onCancel }: Props) {
  return (
    <>
      <p className="font-display text-xl text-parchment mb-6 text-balance">{message}</p>
      <div className="flex flex-col gap-2.5">
        <button onClick={onConfirm} className="btn-brass text-base">
          {confirmLabel}
        </button>
        <button onClick={onCancel} className="btn-quiet text-base">
          {cancelLabel}
        </button>
      </div>
    </>
  );
}
