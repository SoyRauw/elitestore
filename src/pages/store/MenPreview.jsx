import { StorefrontProvider } from '../../context/StorefrontContext'
import Navbar from '../../components/store/Navbar'
import Footer from '../../components/store/Footer'
import MenHome from './MenHome'

export default function MenPreview() {
  return (
    <StorefrontProvider store="menPreview">
      <div className="men-theme">
        <Navbar />
        <MenHome preview />
        <Footer />
      </div>
    </StorefrontProvider>
  )
}
