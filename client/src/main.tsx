import '@fontsource-variable/archivo';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { startAlerts } from './lib/alerts';
import { applyTokens } from './styles/tokens';
import './styles/global.css';

applyTokens();
startAlerts();
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
