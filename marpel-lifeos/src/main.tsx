import '@fontsource/marcellus';
import '@fontsource-variable/hanken-grotesk';
import './styles.css';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { Crash } from './components/Crash';

createRoot(document.getElementById('root')!).render(<Crash><App /></Crash>);
