import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './theme.css';
import { JoinPage } from './join/JoinPage';
import { TvPage } from './tv/TvPage';
import { AdminPage } from './admin/AdminPage';
import { QrPage } from './QrPage';

function App() {
  const path = window.location.pathname.replace(/\/+$/, '');
  if (path === '/tv') return <TvPage />;
  if (path === '/admin') return <AdminPage />;
  if (path === '/qr') return <QrPage />;
  return <JoinPage />; // "/" and "/join"
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
