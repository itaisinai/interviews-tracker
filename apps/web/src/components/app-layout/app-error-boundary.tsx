import { Component, type ReactNode } from "react";

import { PageErrorState } from "@interviews-tracker/design-system";

type AppErrorBoundaryProps = {
  children: ReactNode;
  resetKey?: string;
};

type AppErrorBoundaryState = { hasError: boolean };

export class AppErrorBoundary extends Component<AppErrorBoundaryProps, AppErrorBoundaryState> {
  state = { hasError: false };

  static getDerivedStateFromError(): AppErrorBoundaryState {
    return { hasError: true };
  }

  componentDidUpdate(previousProps: AppErrorBoundaryProps, previousState: AppErrorBoundaryState) {
    if (previousState.hasError && this.state.hasError && previousProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false });
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div role="alert">
          <PageErrorState
            title="This page couldn’t open"
            description="Reload the page to try again."
            retryLabel="Reload page"
            onRetry={() => window.location.reload()}
          />
        </div>
      );
    }

    return this.props.children;
  }
}
