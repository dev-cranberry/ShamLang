import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { PythonPack } from './language/PythonPack';
import './styles/theme.css';
import './styles/app.css';

const languagePack = new PythonPack();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App pack={languagePack} />
  </StrictMode>,
);
