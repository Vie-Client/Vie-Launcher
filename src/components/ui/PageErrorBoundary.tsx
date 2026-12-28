import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import { I18nContext } from '../../i18n/I18nContext';

interface PageErrorBoundaryProps {
  resetKey: string;
  children: React.ReactNode;
}

interface PageErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class PageErrorBoundary extends React.Component<
  PageErrorBoundaryProps,
  PageErrorBoundaryState
> {
  state: PageErrorBoundaryState = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): PageErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'Unexpected rendering error.',
    };
  }

  componentDidUpdate(prevProps: PageErrorBoundaryProps): void {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false, message: '' });
    }
  }

  render(): React.ReactNode {
    if (this.state.hasError) {
      return (
        <I18nContext.Consumer>
          {({ t }) => (
            <div className="panel flex flex-col items-center justify-center rounded-xl px-6 py-14 text-center">
              <AlertTriangle className="mb-3 h-7 w-7 text-crimson" />
              <div className="text-[14px] font-semibold text-ink-primary">
                {t('errorBoundaryTitle')}
              </div>
              <p className="mt-1 max-w-md text-[12px] text-ink-muted">{this.state.message}</p>
              <button
                onClick={() => this.setState({ hasError: false, message: '' })}
                className="mt-4 inline-flex h-8 items-center gap-1.5 rounded-lg border border-line bg-surface-hover px-3.5 text-xs font-medium text-ink-primary hover:border-line-strong"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>{t('errorBoundaryRetry')}</span>
              </button>
            </div>
          )}
        </I18nContext.Consumer>
      );
    }
    return this.props.children;
  }
}
