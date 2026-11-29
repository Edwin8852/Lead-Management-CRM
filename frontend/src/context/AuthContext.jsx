import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import authService from '../services/authService';
import {
  getStoredToken,
  getStoredUser,
  setStoredAuth,
  clearStoredAuth,
  setUnauthorizedHandler
} from '../services/apiClient';
import { extractErrorMessage } from '../utils/formatters';

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(() => getStoredUser());
  const [token, setToken] = useState(() => getStoredToken());
  const [loading, setLoading] = useState(() => Boolean(getStoredToken()));
  const navigate = useNavigate();

  const clearAuthAndRedirect = useCallback(() => {
    clearStoredAuth();
    setToken(null);
    setUser(null);
    navigate('/login', { replace: true });
  }, [navigate]);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      toast.error('Session expired or unauthorized. Please log in again.');
      clearAuthAndRedirect();
    });
  }, [clearAuthAndRedirect]);

  useEffect(() => {
    let active = true;
    const hydrateProfile = async () => {
      const existingToken = getStoredToken();
      if (!existingToken) {
        if (active) setLoading(false);
        return;
      }
      try {
        const res = await authService.getProfile();
        if (active && res.success && res.data) {
          setUser(res.data);
          const remember = Boolean(localStorage.getItem('crm_token'));
          setStoredAuth(existingToken, res.data, remember);
        }
      } catch {
        if (active) {
          clearStoredAuth();
          setToken(null);
          setUser(null);
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    hydrateProfile();
    return () => {
      active = false;
    };
  }, []);

  const login = async (credentials, rememberMe = true) => {
    const res = await authService.login(credentials);
    if (res.success && res.data) {
      const { token: newToken, user: loggedUser } = res.data;
      setStoredAuth(newToken, loggedUser, rememberMe);
      setToken(newToken);
      setUser(loggedUser);
      toast.success(`Welcome back, ${loggedUser.name}`);
      return loggedUser;
    }
    throw new Error(res.message || 'Login failed');
  };

  const setupAdmin = async (payload) => {
    const res = await authService.setupAdmin(payload);
    if (res.success && res.data) {
      const { token: newToken, user: adminUser } = res.data;
      setStoredAuth(newToken, adminUser, true);
      setToken(newToken);
      setUser(adminUser);
      toast.success('Administrator account created and signed in');
      return adminUser;
    }
    throw new Error(res.message || 'Admin setup failed');
  };

  const logout = async () => {
    try {
      await authService.logout();
    } catch (err) {
      // Logout is stateless on backend; still clear local session
      console.warn(extractErrorMessage(err));
    } finally {
      clearStoredAuth();
      setToken(null);
      setUser(null);
      toast.success('Logged out successfully');
      navigate('/login', { replace: true });
    }
  };

  const hasRole = (...roles) => {
    if (!user) return false;
    return roles.includes(user.role);
  };

  const updateUserSession = useCallback((updates) => {
    setUser((prev) => {
      if (!prev && !updates) return prev;
      const nextUser =
        typeof updates === 'function' ? updates(prev) : { ...(prev || {}), ...updates };
      const existingToken = getStoredToken();
      const remember = Boolean(localStorage.getItem('crm_token'));
      if (existingToken && nextUser) {
        setStoredAuth(existingToken, nextUser, remember);
      }
      return nextUser;
    });
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        loading,
        isAuthenticated: Boolean(token && user),
        login,
        setupAdmin,
        logout,
        hasRole,
        updateUserSession
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside an AuthProvider');
  }
  return ctx;
};
