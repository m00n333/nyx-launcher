import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { applyAppearance, loadAppearance } from './appearance'
import { applySavedAppIcon } from './appIcon'
import { initLocale } from './i18n'
import './styles.css'

applyAppearance(loadAppearance())
void applySavedAppIcon()

void initLocale().then(() => {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
})
