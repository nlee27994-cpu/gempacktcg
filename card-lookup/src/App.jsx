import { Route, Routes } from 'react-router-dom'
import Layout from './components/Layout'
import Lookup from './pages/Lookup'
import CardPage from './pages/CardPage'
import { VendorDirectory, VendorStore } from './pages/Vendors'
import Sell from './pages/Sell'
import NotFound from './pages/NotFound'
import { ResetPassword, VerifyEmail } from './pages/Account'
import Admin from './pages/Admin'

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Lookup />} />
        <Route path="cards/:id" element={<CardPage />} />
        <Route path="vendors" element={<VendorDirectory />} />
        <Route path="vendors/:slug" element={<VendorStore />} />
        <Route path="sell" element={<Sell />} />
        <Route path="reset" element={<ResetPassword />} />
        <Route path="verify" element={<VerifyEmail />} />
        <Route path="admin" element={<Admin />} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  )
}
