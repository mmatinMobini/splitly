import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import '@fontsource-variable/manrope';
import '@fontsource/instrument-serif';
import '@fontsource/instrument-serif/400-italic.css';
import './styles/index.css';
import App from './App';
import { AppProviders } from './app/AppProviders';
import { routerBasename } from './lib/appUrls';

const container = document.getElementById('root');
if (!container) {
  throw new Error('Root element #root was not found in index.html.');
}

createRoot(container).render(
  <StrictMode>
    <AppProviders>
      <BrowserRouter basename={routerBasename()}>
        <App />
      </BrowserRouter>
    </AppProviders>
  </StrictMode>,
);
