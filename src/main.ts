import './style.css';
import { App } from './render/app';

function requireElement<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing #${id} in index.html`);
  return el as T;
}

new App({
  canvas: requireElement<HTMLCanvasElement>('canvas'),
  stage: requireElement<HTMLElement>('stage'),
  nodeEditor: requireElement<HTMLInputElement>('node-editor'),
  exportPngButton: requireElement<HTMLButtonElement>('btn-export-png'),
  exportJsonButton: requireElement<HTMLButtonElement>('btn-export-json'),
  importJsonInput: requireElement<HTMLInputElement>('import-json'),
  resetViewButton: requireElement<HTMLButtonElement>('btn-reset-view'),
  clearButton: requireElement<HTMLButtonElement>('btn-clear'),
  zoomIndicator: requireElement<HTMLElement>('zoom-indicator'),
});
