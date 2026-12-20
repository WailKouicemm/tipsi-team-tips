import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { ManagerPage } from './pages/ManagerPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { TipPage } from './pages/TipPage';
import './styles.css';

function Page() {
  const path = window.location.pathname;
  const tipPage = /^\/t\/([a-z0-9-]+)$/.exec(path);
  if (tipPage) return <TipPage slug={tipPage[1]} />;
  if (path === '/manager') return <ManagerPage />;
  return <NotFoundPage />;
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Page />
  </StrictMode>,
);
