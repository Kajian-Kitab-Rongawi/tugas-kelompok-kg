import { Component, type ErrorInfo, type ReactNode } from "react";
import { ErrorState } from "./ErrorState";

type Props = { children: ReactNode };
type State = { error: Error | null };

export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(_error: Error, _info: ErrorInfo) {
    // Error is rendered in-view via ErrorState.
  }

  render() {
    if (this.state.error !== null) {
      return (
        <ErrorState
          title="Unexpected interface error"
          message={this.state.error.message || "An unhandled rendering error occurred."}
          onRetry={() => this.setState({ error: null })}
          showHomeLink
        />
      );
    }
    return this.props.children;
  }
}
