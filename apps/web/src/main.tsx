import { createRoot } from 'react-dom/client';
import App from './App';
import './index.css';
if (import.meta.env.PROD && !import.meta.env.VITE_SIM_ONLY) navigator.serviceWorker?.register('/sw.js');
createRoot(document.getElementById('root')!).render(<App />);
