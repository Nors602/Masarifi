import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { DataProvider } from './app/providers/data';
import { AppRoutes } from './app/router/routes';
import './styles/index.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <DataProvider>
      <AppRoutes />
    </DataProvider>
  </StrictMode>,
);
