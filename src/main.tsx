import React from 'react';
import ReactDOM from 'react-dom/client';
import { Toaster } from 'sonner';
import App from './App';
import { CRMProvider } from './hooks/useCRM';
import './styles.css';
import './vertice-workspace.css';
class ErrorBoundary extends React.Component<{ children: React.ReactNode }, { error: boolean }> {
  state = { error: false };
  static getDerivedStateFromError() {
    return { error: true };
  }
  render() {
    return this.state.error ? (
      <div className="fatal-error">
        <h1>Não foi possível abrir esta tela.</h1>
        <p>Recarregue para tentar novamente. Os registros salvos permanecem disponíveis.</p>
        <button onClick={() => location.reload()}>Recarregar</button>
      </div>
    ) : (
      this.props.children
    );
  }
}
ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ErrorBoundary>
      <CRMProvider>
        <App />
        <Toaster richColors position="bottom-right" />
      </CRMProvider>
    </ErrorBoundary>
  </React.StrictMode>,
);
