import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import { api, getToken, setToken } from './api'

// The signed-in vendor (or null). Buyers never need an account.
const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [vendor, setVendor] = useState(null)
  const [ready, setReady] = useState(!getToken())

  useEffect(() => {
    if (!getToken()) return
    api('/me')
      .then(setVendor)
      .catch((e) => e.status === 401 && setToken(null))
      .finally(() => setReady(true))
  }, [])

  const value = useMemo(() => {
    const start = ({ token, vendor: v }) => {
      setToken(token)
      setVendor(v)
    }
    return {
      vendor,
      ready,
      signUp: async (form) => start(await api('/auth/signup', { method: 'POST', body: form })),
      signIn: async (form) => start(await api('/auth/login', { method: 'POST', body: form })),
      signOut: async () => {
        await api('/auth/logout', { method: 'POST' }).catch(() => {})
        setToken(null)
        setVendor(null)
      },
      resetPassword: async (token, password) => start(await api('/auth/reset', { method: 'POST', body: { token, password } })),
      changePassword: async (current, password) => setToken((await api('/me/password', { method: 'PUT', body: { current, password } })).token),
      refresh: async () => setVendor(await api('/me')),
      updateProfile: async (changes) => setVendor({ ...vendor, ...(await api('/me', { method: 'PUT', body: changes })) }),
      closeStore: async () => {
        await api('/me', { method: 'DELETE' })
        setToken(null)
        setVendor(null)
      },
    }
  }, [vendor, ready])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export const useAuth = () => useContext(AuthContext)
