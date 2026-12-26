import { createContext, useContext, useState, useEffect, useRef, ReactNode } from 'react';
import { recoveryRedirect } from '@/lib/complete-password-recovery';
import { useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import type { User, AuthError } from '@supabase/supabase-js';
import { useToast } from "@/hooks/use-toast";
import { isBookingHost, BOOKING_DASHBOARD } from '@/lib/booking-host';
import { identityChanged, resetPersonalQueries } from '@/lib/identity-cache';

type AuthContextType = {
  user: User | null;
  loading: boolean;
  signOut: () => Promise<void>;
  signUp: (email: string, password: string) => Promise<{ error: Error | null; message?: string }>;
  signIn: (email: string, password: string) => Promise<{ error: Error | null; message?: string }>;
  signInWithProvider: (provider: 'google' | 'facebook' | 'azure') => Promise<{ error: Error | null }>;
};

const AuthContext = createContext<AuthContextType | undefined>(undefined);

// Helper function to get error messages
const getErrorMessage = (error: AuthError): string => {
  if (error.message.includes('User already registered')) {
    return 'An account with this email already exists. Please try logging in instead.';
  }
  if (error.message.includes('Invalid email')) {
    return 'Please enter a valid email address.';
  }
  if (error.message.includes('Password should be at least')) {
    return 'Password must be at least 6 characters long.';
  }
  return error.message || 'An error occurred during registration.';
};

// Helper function to get the correct redirect URL
const getRedirectUrl = (): string => {
  // Check if we're in a Lovable preview environment
  if (window.location.hostname.includes('lovable.app')) {
    return window.location.origin;
  }
  
  // Check if we're in development
  if (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') {
    return window.location.origin;
  }
  
  // For production deployments, use the current origin
  return window.location.origin;
};

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const previousUserId = useRef<string | null | undefined>();
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const { toast } = useToast();

  useEffect(() => {

    // Check current auth status
    const checkUser = async () => {
      try {
        const { data } = await supabase.auth.getSession();
        setUser(data.session?.user ?? null);
      } catch (error) {
        console.error('Error fetching user:', error);
        setUser(null);
      } finally {
        setLoading(false);
      }
    };

    checkUser();

    // Listen for auth changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      const resetPage = recoveryRedirect(event, window.location.pathname);
      if (resetPage) {
        // The recovery session is already saved, so the reset page recognises the visitor.
        window.location.replace(resetPage);
        return;
      }
      if (identityChanged(previousUserId.current, session?.user.id)) resetPersonalQueries(queryClient);
      previousUserId.current = session?.user.id ?? null;
      setUser(session?.user ?? null);
    });

    return () => {
      subscription.unsubscribe();
    };
  }, [queryClient]);

  const signOut = async () => {
    try {
      await supabase.auth.signOut();
      resetPersonalQueries(queryClient);
      setUser(null);
    } catch (error) {
      console.error('Error signing out:', error);
    }
  };

  const signInWithProvider = async (provider: 'google' | 'facebook' | 'azure') => {
    if (isBookingHost(window.location.hostname)) return { error: new Error('Staff must sign in with username and password') };
    try {
      const redirectUrl = getRedirectUrl();
      console.log(`Using redirect URL for ${provider} login:`, redirectUrl);

      const { error } = await supabase.auth.signInWithOAuth({
        provider: provider,
        options: {
          redirectTo: isBookingHost(window.location.hostname) ? `${redirectUrl}${BOOKING_DASHBOARD}` : redirectUrl
        }
      });
      
      return { error };
    } catch (error) {
      console.error('Error during social sign in:', error);
      return { 
        error: error instanceof Error ? error : new Error('Unknown error during social sign in')
      };
    }
  };

  const signIn = async (email: string, password: string) => {
    try {
      const { error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });
      
      if (error) {
        console.error('Supabase signin error:', error);
        
        if (error.message.includes('Invalid login')) {
          return { 
            error,
            message: 'Invalid email or password. Please check your credentials and try again.'
          };
        }
        
        return { 
          error,
          message: error.message || 'Login failed. Please try again.'
        };
      }

      return { error: null };
    } catch (error) {
      console.error('Error during sign in:', error);
      
      // Handle network errors separately
      if (error instanceof TypeError && error.message.includes('fetch')) {
        toast({
          title: "Connection Error",
          description: "Unable to reach authentication service. Please check your internet connection.",
          variant: "destructive"
        });
        
        return { 
          error: error instanceof Error ? error : new Error('Network error'),
          message: 'Unable to connect to authentication service. Please check your internet connection and try again.'
        };
      }
      
      return { 
        error: error instanceof Error ? error : new Error('Unknown error during sign in'),
        message: 'Login failed due to a technical issue. Please try again later.'
      };
    }
  };

  const signUp = async (email: string, password: string) => {
    if (isBookingHost(window.location.hostname)) return { error: new Error('Staff accounts must be created by a company administrator') };
    
    try {
      // Test connectivity before attempting signup
      console.log('Testing Supabase connectivity...');
      try {
        const response = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/rest/v1/`, {
          method: 'HEAD',
          headers: {
            'apikey': import.meta.env.VITE_SUPABASE_ANON_KEY
          }
        });
        console.log('Connectivity test response status:', response.status);
      } catch (connectivityError) {
        console.error('Connectivity test failed:', connectivityError);
        return {
          error: new Error('Connection failed'),
          message: 'Unable to connect to authentication service. Please check your internet connection and try again.'
        };
      }

      console.log('Calling Supabase signUp...');
      const redirectUrl = getRedirectUrl();
      console.log('Using redirect URL for signup:', redirectUrl);

      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          emailRedirectTo: `${redirectUrl}/login`
        }
      });

      if (error) {
        console.error('Supabase signup error:', error);
        
        // Handle specific network-related errors
        if (error.message.includes('Failed to fetch') || error.message.includes('fetch')) {
          return {
            error,
            message: 'Unable to connect to authentication service. Please check your internet connection and try again.'
          };
        }
        
        return { 
          error,
          message: getErrorMessage(error)
        };
      }

      console.log('Signup successful');

      // Note: Savo sync now only happens after successful payment (PaymentSuccess page)

      console.log('Signup process completed successfully');
      return { 
        error: null,
        message: 'Registration successful! Please check your email to verify your account.'
      };
    } catch (err) {
      console.error('Unexpected signup error:', err);
      
      // Handle network errors at the catch level too
      if (err instanceof TypeError && err.message.includes('fetch')) {
        return {
          error: err,
          message: 'Unable to connect to authentication service. Please check your internet connection and try again.'
        };
      }
      
      return { 
        error: new Error('An unexpected error occurred'),
        message: 'An unexpected error occurred during registration. Please try again.'
      };
    }
  };

  return (
    <AuthContext.Provider value={{ user, loading, signOut, signUp, signIn, signInWithProvider }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    // During HMR or when component renders outside provider temporarily,
    // return a safe default instead of crashing the entire app
    console.warn('useAuth called outside AuthProvider — returning defaults');
    return {
      user: null,
      loading: true,
      signOut: async () => {},
      signUp: async () => ({ error: new Error('Auth not ready'), message: 'Auth not ready' }),
      signIn: async () => ({ error: new Error('Auth not ready'), message: 'Auth not ready' }),
      signInWithProvider: async () => ({ error: new Error('Auth not ready') }),
    } as AuthContextType;
  }
  return context;
}
