import { Component, type ReactNode } from "react";
import { strings } from "../i18n/strings";

interface Props {
  children: ReactNode;
}

// Last line of defence: a render error shows a way back instead of a blank
// page. Reloading (rather than resetting state) also drops whatever bad state
// caused the crash.
export class ErrorBoundary extends Component<Props, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    console.error("Unhandled render error:", error);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div
        role="alert"
        className="min-h-screen flex flex-col items-center justify-center gap-5 px-6 text-center"
      >
        <h1 className="text-2xl font-bold text-parchment">{strings.errorTitle}</h1>
        <p className="text-parchment-dim text-sm max-w-xs">{strings.errorBody}</p>
        <button onClick={() => window.location.reload()} className="btn-brass px-8">
          {strings.errorBack}
        </button>
      </div>
    );
  }
}
