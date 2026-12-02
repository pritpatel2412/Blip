import React from 'react';
import ReactDOM from 'react-dom/client';
import './styles/web.css';
import { App, parseRoute } from './App';

const rootEl = document.getElementById('root')!;
const app = (
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

const currentRoute = parseRoute(window.location.pathname);
if (rootEl.dataset.ssrRoute === currentRoute && rootEl.firstElementChild) {
  ReactDOM.hydrateRoot(rootEl, app);
} else {
  ReactDOM.createRoot(rootEl).render(app);
}
