import { useEffect } from 'react'
import { useLocation, useNavigationType } from 'react-router-dom'

export default function ScrollToTop() {
  const { pathname } = useLocation()
  const navigationType = useNavigationType()

  useEffect(() => {
    // En atrás/adelante no forzamos el inicio: el navegador o la página
    // (por ejemplo, el catálogo) restauran la posición anterior.
    if (navigationType === 'POP') return
    window.scrollTo({ top: 0, behavior: 'instant' })
  }, [pathname, navigationType])

  return null
}
