import { useState } from "react";
import { strings } from "../i18n/strings";
import { sounds } from "../sounds";
import { ConfirmPrompt } from "./confirm_dialog";
import { HowToPlay } from "./how_to_play";
import { Modal } from "./modal";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onRestart?: () => void; // absent when the game can't be dealt again from here
  onQuit: () => void;
  quitWarning?: string; // asked before quitting; absent when the game is saved
}

// The in-game menu and the button that opens it.
export function GameMenu({ open, onOpenChange, onRestart, onQuit, quitWarning }: Props) {
  const [view, setView] = useState<"menu" | "howTo" | "restart" | "quit">("menu");
  const [muted, setMuted] = useState(sounds.isMuted());

  const close = () => {
    setView("menu");
    onOpenChange(false);
  };
  const toMenu = () => setView("menu");

  return (
    <>
      <button
        id="menu-btn"
        onClick={() => onOpenChange(true)}
        aria-label={strings.menu}
        className="btn-quiet shrink-0 w-12 h-12 !p-0 rounded-full"
      >
        <span aria-hidden className="text-xl leading-none">
          ☰
        </span>
      </button>

      {open && (
        <Modal label={strings.menu} onClose={view === "menu" ? close : toMenu}>
          {view === "howTo" && <HowToPlay onDone={toMenu} />}
          {view === "restart" && (
            <ConfirmPrompt
              message={strings.restartConfirm}
              confirmLabel={strings.restartYes}
              cancelLabel={strings.cancel}
              onConfirm={() => {
                close();
                onRestart?.();
              }}
              onCancel={toMenu}
            />
          )}
          {view === "quit" && quitWarning && (
            <ConfirmPrompt
              message={quitWarning}
              confirmLabel={strings.quitYes}
              cancelLabel={strings.cancel}
              onConfirm={onQuit}
              onCancel={toMenu}
            />
          )}
          {view === "menu" && (
            <div className="flex flex-col gap-2.5">
              <h2 className="text-2xl font-bold text-parchment mb-2">{strings.menu}</h2>
              <button onClick={close} className="btn-brass">
                {strings.menuResume}
              </button>
              <button onClick={() => setView("howTo")} className="btn-quiet">
                {strings.howToTitle}
              </button>
              <button
                onClick={() => setMuted(sounds.toggleMuted())}
                aria-pressed={!muted}
                className="btn-quiet"
              >
                {muted ? strings.soundOff : strings.soundOn}
              </button>
              {onRestart && (
                <button onClick={() => setView("restart")} className="btn-quiet">
                  {strings.restart}
                </button>
              )}
              <button onClick={quitWarning ? () => setView("quit") : onQuit} className="btn-quiet">
                {strings.quit}
              </button>
              {!quitWarning && (
                <p className="text-xs text-parchment-dim">{strings.quitSaved}</p>
              )}
            </div>
          )}
        </Modal>
      )}
    </>
  );
}
