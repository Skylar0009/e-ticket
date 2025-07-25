import React, { createContext, useContext, useState, useEffect } from 'react';
import { apiRequest } from '@/lib/queryClient';

interface User {
  id: number;
  cnic: string;
  fullName: string;
  phoneNumber: string;
}

interface AuthContextType {
  user: User | null;
  token: string | null;
  login: (token: string, user: User) => void;
  logout: () => void;
  isAuthenticated: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const storedToken = localStorage.getItem('auth_token');
    const storedUser = localStorage.getItem('auth_user');

    if (storedToken && storedUser) {
      setToken(storedToken);
      setUser(JSON.parse(storedUser));

      // Verify token is still valid
      verifyToken(storedToken);
    } else {
      setIsLoading(false);
    }
  }, []);

  const verifyToken = async (token: string) => {
    try {
      const response = await apiRequest('/api/auth/verify', 'GET', undefined, {
        headers: { Authorization: `Bearer ${token}` }
      });

      if (response.ok) {
        const data = await response.json();
        setUser(data.user);
      } else {
        logout();
      }
    } catch (error) {
      console.error('Token verification failed:', error);
      logout();
    } finally {
      setIsLoading(false);
    }
  };

  const login = (newToken: string, newUser: User) => {
    // If switching users, clear all previous user data
    if (user && user.id !== newUser.id) {
      localStorage.clear();
      if (typeof window !== 'undefined' && window.queryClient) {
        window.queryClient.clear();
      }
    }
    
    setToken(newToken);
    setUser(newUser);
    localStorage.setItem('auth_token', newToken);
    localStorage.setItem('auth_user', JSON.stringify(newUser));
  };

  const logout = () => {
    // Clear chat messages for the current user before logout
    if (user) {
      localStorage.removeItem(`chatMessages_${user.id}`);
      localStorage.removeItem(`chatInitialized_${user.id}`);
    }
    
    setToken(null);
    setUser(null);
    
    // Clear all localStorage data
    localStorage.removeItem('auth_token');
    localStorage.removeItem('auth_user');
    localStorage.removeItem('selectedVehicle');
    localStorage.removeItem('selectedVehicleUserCnic');
    localStorage.removeItem('selectedVehicles');
    localStorage.removeItem('returnToChatAfterNavigation');
    
    // Clear session storage to reset accordion behavior for next login
    sessionStorage.removeItem('chatPageVisited');
    
    // Clear all React Query cache to prevent data leakage between users
    if (typeof window !== 'undefined' && window.queryClient) {
      window.queryClient.clear();
    }
    
    // Force page reload to completely reset application state
    window.location.href = '/login';
  };

  if (isLoading) {
    return <div className="flex items-center justify-center min-h-screen">Loading...</div>;
  }

  return (
    <AuthContext.Provider value={{
      user,
      token,
      login,
      logout,
      isAuthenticated: !!token && !!user
    }}>
      {children}
    </AuthContext.Provider>
  );
};