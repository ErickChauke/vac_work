import { useContext } from 'react';
import { ApiContext, type ApiContextType } from './ApiContextDefinition';
import type { ApiClient } from '../utils/apiClient';

export function useApi(): ApiContextType {
  const context = useContext(ApiContext);

  if (context === undefined) {
    throw new Error('useApi must be used within an ApiProvider');
  }

  return context;
}

export function useApiClient(): ApiClient {
  const { apiClient, isLoading } = useApi();

  if (!apiClient && !isLoading) {
    throw new Error('API client is not available. User may not be authenticated.');
  }

  if (!apiClient) {
    throw new Error('API client is still loading');
  }

  return apiClient;
}

export function useAccessToken(): string | null {
  const { accessToken } = useApi();
  return accessToken;
}
