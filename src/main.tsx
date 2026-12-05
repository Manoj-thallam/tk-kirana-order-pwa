import {createRoot} from 'react-dom/client';
import {registerSW} from 'virtual:pwa-register';
import App from './App.tsx';
import {ErrorBoundary} from './components/ErrorBoundary.tsx';
import './index.css';

// Register PWA service worker for offline support and Add-to-Home-Screen installability
registerSW({
  immediate: true,
  onRegisterError() {
    // Gracefully ignore SW registration failures inside restricted preview iframes
  },
});

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>
);
