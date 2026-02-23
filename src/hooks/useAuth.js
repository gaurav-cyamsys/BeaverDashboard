import { useState, useEffect } from 'react';
import toast from 'react-hot-toast';
import { jwtDecode } from 'jwt-decode';

export const useAuth = () => {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [user, setUser] = useState(null);
  const [timeRemaining, setTimeRemaining] = useState(0);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    setIsLoading(true);
    const token = localStorage.getItem('jwt_token');
    
    if (token) {
      try {
        const decoded = jwtDecode(token);
        const currentTime = Date.now() / 1000;
        
        if (decoded.exp > currentTime) {
          setIsAuthenticated(true);
          setUser({ username: decoded.username || 'User' });
          setTimeRemaining((decoded.exp * 1000) - Date.now());
          
          // Set up countdown timer
          const interval = setInterval(() => {
            const remaining = decoded.exp * 1000 - Date.now();
            
            if (remaining <= 0) {
              logout();
              clearInterval(interval);
            } else {
              setTimeRemaining(remaining);
            }
          }, 1000);
          
          setIsLoading(false);
          return () => clearInterval(interval);
        } else {
          logout();
          setIsLoading(false);
        }
      } catch (error) {
        console.error('Token decode error:', error);
        logout();
        setIsLoading(false);
      }
    } else {
      setIsLoading(false);
    }
  }, []);

  const login = (token) => {
    try {
      const decoded = jwtDecode(token);
      const currentTime = Date.now() / 1000;
      
      if (decoded.exp > currentTime) {
        localStorage.setItem('jwt_token', token);
        setIsAuthenticated(true);
        setUser({ username: decoded.username || 'User' });
        setTimeRemaining((decoded.exp * 1000) - Date.now());
        
        // Set up countdown timer
        const interval = setInterval(() => {
          const remaining = decoded.exp * 1000 - Date.now();
          
          if (remaining <= 0) {
            logout();
            clearInterval(interval);
          } else {
            setTimeRemaining(remaining);
          }
        }, 1000);
        
        return true;
      } else {
        logout();
        return false;
      }
    } catch (error) {
      console.error('Invalid token:', error);
      logout();
      return false;
    }
  };

  const logout = () => {
    localStorage.removeItem('jwt_token');
    setIsAuthenticated(false);
    setUser(null);
    setTimeRemaining(0);
    // Force page reload to clear any cached data
    window.location.href = '/login';
  };

  const formatTimeRemaining = () => {
    if (timeRemaining <= 0) return '0:00';
    const minutes = Math.floor(timeRemaining / 60000);
    const seconds = Math.floor((timeRemaining % 60000) / 1000);
    return `${minutes}:${seconds.toString().padStart(2, '0')}`;
  };

  return {
    isAuthenticated,
    user,
    timeRemaining,
    isLoading,
    formatTimeRemaining,
    login,
    logout,
  };
};