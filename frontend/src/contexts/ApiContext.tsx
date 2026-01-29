import { useEffect, useState, useCallback, type ReactNode } from 'react';
import { useMsal, useIsAuthenticated } from '@azure/msal-react';
import { InteractionStatus } from '@azure/msal-browser';
import { ApiClient } from '../utils/apiClient';
import { loginRequest } from '../authConfig';
import { ApiContext, type ApiContextType } from './ApiContextDefinition';

interface ApiProviderProps {
  children: ReactNode;
}

// ApiProvider component that manages the API client and access token
export function ApiProvider({ children }: ApiProviderProps) {
  const { instance, accounts, inProgress } = useMsal();
  const isAuthenticated = useIsAuthenticated();
  const [apiClient, setApiClient] = useState<ApiClient | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const acquireToken = useCallback(async (): Promise<string | null> => {
    if (!isAuthenticated || accounts.length === 0) {
      return null;
    }

    try {
      const response = await instance.acquireTokenSilent({
        ...loginRequest,
        account: accounts[0],
      });

      return response.accessToken;
    } catch (error) {
      console.error('Silent token acquisition failed:', error);

      // If silent acquisition fails, try interactive (MS login page)
      try {
        await instance.acquireTokenRedirect({
          ...loginRequest,
          account: accounts[0],
        });
        return null; // Will redirect, so return null
      } catch (redirectError) {
        console.error('Token redirect failed:', redirectError);
        throw new Error('Failed to acquire access token');
      }
    }
  }, [isAuthenticated, accounts, instance]);

  const refreshToken = useCallback(async () => {
    try {
      setIsLoading(true);
      setError(null);
      const token = await acquireToken();

      if (token) {
        setAccessToken(token);
        setApiClient(new ApiClient(token));
      }
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to refresh token';
      setError(errorMessage);
      console.error('Error refreshing token:', err);
    } finally {
      setIsLoading(false);
    }
  }, [acquireToken]);

  // Sync profile data from MSAL account to backend
  // Profile sync removed - User model doesn't support email/firstName/lastName fields

  // Initialize token and API client when authenticated
  useEffect(() => {
    const initializeApi = async () => {
      if (isAuthenticated && accounts.length > 0 && inProgress === InteractionStatus.None) {
        try {
          setIsLoading(true);
          setError(null);

          const token = await acquireToken();

          if (token) {
            setAccessToken(token);
            setApiClient(new ApiClient(token));
          }
        } catch (err) {
          const errorMessage = err instanceof Error ? err.message : 'Failed to initialize API';
          setError(errorMessage);
          console.error('Error initializing API:', err);
        } finally {
          setIsLoading(false);
        }
      } else if (inProgress === InteractionStatus.None && !isAuthenticated) {
        // User is not authenticated
        setIsLoading(false);
        setApiClient(null);
        setAccessToken(null);
      }
    };

    initializeApi();
  }, [isAuthenticated, accounts, inProgress, acquireToken]);

  const value: ApiContextType = {
    apiClient,
    accessToken,
    isLoading,
    error,
    refreshToken,
  };

  return <ApiContext.Provider value={value}>{children}</ApiContext.Provider>;
}
