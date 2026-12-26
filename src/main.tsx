import { createRoot } from 'react-dom/client';
import '@fontsource/oxanium/latin-600.css';
import '@fontsource/oxanium/latin-800.css';
import './ui/styles.css';
import './ui/pop.css';
import './ui/battle.css';
import { App } from './ui/App';

createRoot(document.getElementById('root')!).render(<App />);

// PWA：1ファイル版や埋め込み表示では登録しない
if (import.meta.env.PROD && 'serviceWorker' in navigator && !document.documentElement.dataset.single && window.isSecureContext)
  window.addEventListener('load', () => { navigator.serviceWorker.register('./sw.js').catch(() => {}); });
