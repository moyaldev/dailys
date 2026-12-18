import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { applyDayPhaseToDocument, getDayPhase } from './utils/dayPhase';

applyDayPhaseToDocument(getDayPhase(), 'light');

createRoot(document.getElementById('root')!).render(<App />);
