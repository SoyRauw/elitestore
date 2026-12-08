import { Outlet } from 'react-router-dom'
import { StorefrontProvider } from '../../context/StorefrontContext'
import Navbar from '../../components/store/Navbar'
import Footer from '../../components/store/Footer'
import MenComingSoon from './MenComingSoon'
import { useMenStoreStatus } from '../../hooks/useMenStoreStatus'

export default function MenStoreGate() {
  const { loading, hasProducts } = useMenStoreStatus()

  if (loading) {
    return (
      <div
        style={{
          minHeight: '100dvh',
          display: 'grid',
          placeItems: 'center',
          background: '#07070B',
          color: '#C0C0C0',
          fontFamily: 'Inter, system-ui, sans-serif',
          letterSpacing: '0.12em',
          fontSize: '0.78rem',
          textTransform: 'uppercase',
        }}
      >
        Cargando Men&apos;s...
      </div>
    )
  }

  if (!hasProducts) {
    return <MenComingSoon />
  }

  return (
    <StorefrontProvider store="men">
      <div className="men-theme">
        <Navbar />
        <Outlet />
        <Footer />
      </div>
    </StorefrontProvider>
  )
}
