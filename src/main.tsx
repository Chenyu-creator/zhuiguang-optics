import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

interface ErrorBoundaryState {
  hasError: boolean;
}

class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  public state: ErrorBoundaryState = { hasError: false };

  public static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  public componentDidCatch(error: unknown) {
    console.error('[追光] UI 异常已捕获:', error);
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div className="fixed inset-0 flex flex-col items-center justify-center bg-[#020409] p-6 text-center text-[#F5F2EB]">
          <p className="font-editorial text-xl text-[#FFFDF7]">界面渲染出现意外异常</p>
          <p className="mt-2 text-xs text-[#A8A196]">点击下方按钮即可一键恢复 3D 光学宇宙与实验台。</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-4 rounded-lg bg-[#F5D38E] px-4 py-2 text-xs font-semibold text-[#060912] cursor-pointer"
          >
            重新加载页面
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

createRoot(document.getElementById('root')!).render(
  <AppErrorBoundary>
    <App />
  </AppErrorBoundary>,
);
