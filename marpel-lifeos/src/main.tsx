import '@fontsource/marcellus';
import '@fontsource-variable/hanken-grotesk';
import '@fontsource/gloock';
import './styles.css';
import './library.css';
import './wishlist.css';
import './workouts.css';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { Crash } from './components/Crash';
import { CLOUD } from './cloud/config';

if (CLOUD) void import('./cloud/start').then((m) => m.start());

createRoot(document.getElementById('root')!).render(<Crash><App /></Crash>);
