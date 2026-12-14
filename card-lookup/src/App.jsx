import { Navigate, Route, Routes, useParams } from 'react-router-dom'
import Layout from './components/Layout'
import Home from './pages/Home'
import { StoreCardPage, StorePage } from './pages/Store'
import Sell from './pages/Sell'
import { ResetPassword, VerifyEmail } from './pages/Account'
import Admin from './pages/Admin'
import NotFound from './pages/NotFound'

// Old store links (/vendors/<store>) still work
function OldStoreLink() {
  const { slug } = useParams()
  return <Navigate to={`/s/${slug}`} replace />
}

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Home />} />
        <Route path="s/:slug" element={<StorePage />} />
        <Route path="s/:slug/cards/:cardId" element={<StoreCardPage />} />
        <Route path="vendors/:slug" element={<OldStoreLink />} />
        <Route path="sell" element={<Sell />} />
        <Route path="reset" element={<ResetPassword />} />
        <Route path="verify" element={<VerifyEmail />} />
        <Route path="admin" element={<Admin />} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  )
}
