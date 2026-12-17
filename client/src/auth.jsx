import React, { createContext, useContext, useEffect, useState } from 'react';
import api from './api';

const AuthCtx = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [settings, setSettings] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get('/auth/me')
      .then((r) => { setUser(r.data.user); setSettings(r.data.settings); })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const login = async (identifier, password) => {
    const r = await api.post('/auth/login', { identifier, password });
    setUser(r.data.user);
    // Reload settings tied to the branch.
    try {
      const me = await api.get('/auth/me');
      setSettings(me.data.settings);
      setUser(me.data.user);
    } catch { /* ignore */ }
    return r.data.user;
  };

  const logout = async () => {
    try { await api.post('/auth/logout'); } catch { /* ignore */ }
    setUser(null);
    setSettings(null);
  };

  return (
    <AuthCtx.Provider value={{ user, setUser, settings, login, logout, loading }}>
      {children}
    </AuthCtx.Provider>
  );
}

export function useAuth() {
  return useContext(AuthCtx);
}
