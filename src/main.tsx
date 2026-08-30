import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter, useLocation } from 'react-router-dom'
import App from './App'
import { BusinessOS } from '@/components/admin/business-os'
import { InteractiveRobotInjector } from '@/components/ui/interactive-robot'
import './index.css'

function Root() {
  const location = useLocation()
  if (location.pathname === '/dashboard') return <BusinessOS />
  return <>
    <App />
    <InteractiveRobotInjector />
  </>
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <BrowserRouter>
      <Root />
    </BrowserRouter>
  </React.StrictMode>,
)
