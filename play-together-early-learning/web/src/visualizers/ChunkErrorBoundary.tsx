import { Component, type ErrorInfo, type ReactElement, type ReactNode } from "react";
import { InlineRetryCard } from "./InlineRetryCard";

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
}

export class ChunkErrorBoundary extends Component<Props, State> {
  public override state: State = { hasError: false };

  public static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  public override componentDidCatch(_error: Error, _info: ErrorInfo): void {
    // Error boundary presents reload fallback below
  }

  public override render(): ReactElement | ReactNode {
    if (this.state.hasError) {
      return (
        <div className="mx-auto flex min-h-screen max-w-lg items-center justify-center px-5">
          <InlineRetryCard
            message="页面资源刚更新或网络波动，点下面按钮刷新即可恢复正常。"
            retryLabel="刷新恢复页面"
            onRetry={() => window.location.reload()}
          />
        </div>
      );
    }
    return this.props.children;
  }
}
