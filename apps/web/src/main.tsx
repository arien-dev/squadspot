import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { LanguageProvider } from './lib/i18n';
import { RouterProvider } from './lib/router';
import { ThemeProvider } from './lib/theme';
import './styles.css';

const container = document.getElementById('root');
if (!container) throw new Error('Root element #root is missing in index.html');

createRoot(container).render(
  <StrictMode>
    <ThemeProvider>
      <LanguageProvider>
        <RouterProvider>
          <App />
        </RouterProvider>
      </LanguageProvider>
    </ThemeProvider>
  </StrictMode>,
);
