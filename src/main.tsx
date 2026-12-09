import React from 'react'
import ReactDOM from 'react-dom/client'
import AuthGate from './components/auth-gate'
import { SplashGate } from './components/splash-screen'
// @ts-ignore
import './index.css'

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <SplashGate>
      <AuthGate />
    </SplashGate>
  </React.StrictMode>,
)