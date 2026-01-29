import type { Configuration, RedirectRequest } from '@azure/msal-browser';

/**
 * MSAL Configuration for frontend (Public Client Application)
 * This configures the Microsoft Authentication Library for browser-based auth
 */
export const msalConfig: Configuration = {
  auth: {
    clientId: import.meta.env.VITE_AZURE_CLIENT_ID || '',
    authority: `https://login.microsoftonline.com/${import.meta.env.VITE_AZURE_TENANT_ID || 'common'}`,
    redirectUri: import.meta.env.VITE_REDIRECT_URI || 'http://localhost:3001',
    postLogoutRedirectUri: import.meta.env.VITE_REDIRECT_URI || 'http://localhost:3001',
  },
  cache: {
    cacheLocation: 'localStorage', // Use localStorage for persistent sessions
    storeAuthStateInCookie: false,
  },
  system: {
    loggerOptions: {
      loggerCallback: (level, message, containsPii) => {
        if (containsPii) {
          return;
        }
        switch (level) {
          case 0: // LogLevel.Error
            console.error(message);
            return;
          case 1: // LogLevel.Warning
            console.warn(message);
            return;
          case 2: // LogLevel.Info
            console.info(message);
            return;
          case 3: // LogLevel.Verbose
            console.debug(message);
            return;
        }
      },
    },
  },
};

/**
 * Scopes you want to request from Microsoft
 * These determine what permissions the access token will have
 */
export const loginRequest: RedirectRequest = {
  scopes: [
    'openid',
    'profile',
    'email',
    `api://${import.meta.env.VITE_AZURE_CLIENT_ID}/access_as_user`, // Custom API scope for backend
  ],
};

/**
 * API endpoint configuration
 */
export const apiConfig = {
  baseUrl: import.meta.env.VITE_API_URL || 'http://localhost:3000/api',
};
