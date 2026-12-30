import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import { Toaster } from 'sonner'
import { App } from './App'
import { ThemeProvider } from './theme/ThemeContext'
import { SettingsProvider } from './settings/SettingsContext'
import { ServiceStatusProvider } from './status/ServiceStatusContext'
import './styles.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ThemeProvider>
    <SettingsProvider>
      <ServiceStatusProvider>
        <BrowserRouter>
          <App />
        </BrowserRouter>
        <Toaster theme="system" position="top-right" richColors closeButton />
      </ServiceStatusProvider>
    </SettingsProvider>
    </ThemeProvider>
  </StrictMode>,
)
