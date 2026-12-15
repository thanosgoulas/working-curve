import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import 'katex/dist/katex.min.css'
import './index.css'
import App from './App'
import { loadDataFiles } from './lib/storage'
// In the Windows app, read the saved settings file first so the app opens the way it was left.
loadDataFiles().catch(() => {}).finally(() => createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>))
