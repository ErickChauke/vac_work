import { createContext } from 'react';
import type { ApiClient } from '../utils/apiClient';

export interface ApiContextType {
  apiClient: ApiClient | null;
  accessToken: string | null;
  isLoading: boolean;
  error: string | null;
  refreshToken: () => Promise<void>;
}

export const ApiContext = createContext<ApiContextType | undefined>(undefined);
