import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { api } from '../api';

interface User {
  id: string;
  email: string;
  username: string;
  role?: string;
}

interface AuthState {
  user: User | null;
  token: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
}

interface AuthContextType extends AuthState {
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, username: string, password: string) => Promise<void>;
  logout: () => void;
}

const Context = createContext<AuthContextType | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({
    user: null,
    token: null,
    isAuthenticated: false,
    isLoading: true,
  });

  useEffect(() => {
    const auth = api.auth.me();
    if (auth) {
      setState({ user: auth.user, token: auth.token, isAuthenticated: true, isLoading: false });
    } else {
      setState((s) => ({ ...s, isLoading: false }));
    }
  }, []);

  const login = async (email: string, password: string) => {
    const data = await api.auth.login(email, password);
    setState({ user: data.user, token: data.token, isAuthenticated: true, isLoading: false });
  };

  const register = async (email: string, username: string, password: string) => {
    const data = await api.auth.register(email, username, password);
    setState({ user: data.user, token: data.token, isAuthenticated: true, isLoading: false });
  };

  const logout = () => {
    api.auth.logout();
    setState({ user: null, token: null, isAuthenticated: false, isLoading: false });
  };

  return (
    <Context.Provider value={{ ...state, login, register, logout }}>
      {children}
    </Context.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(Context);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
