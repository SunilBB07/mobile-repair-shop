import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import App from './App'
import { AuthProvider } from './lib/auth'
import './index.css'

// App version — new versions are detected from this value after wrangler deployment.
// Bump APP_VERSION on each release so installed phones get the update banner.
// A build-time VITE_APP_VERSION / VITE_APP_BUILD env var (if set) overrides this.
const APP_VERSION = '2026.11.30.1';
(window as Window & { __APP_VERSION__?: string }).__APP_VERSION__ =
  import.meta.env.VITE_APP_VERSION || import.meta.env.VITE_APP_BUILD || APP_VERSION

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <App />
      </AuthProvider>
    </BrowserRouter>
  </React.StrictMode>,
)
