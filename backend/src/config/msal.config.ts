import { Configuration, ConfidentialClientApplication } from '@azure/msal-node';
import jwksClient from 'jwks-rsa';
import jwt from 'jsonwebtoken';

/**
 * MSAL Configuration for Confidential Client (Server-side)
 * Uses AZURE_GRAPH_TENANT_ID for Graph API calls (to query specific tenant's users)
 * Token verification uses AZURE_TENANT_ID which can be 'common' for multi-tenant
 */
export const msalConfig: Configuration = {
  auth: {
    clientId: process.env.AZURE_CLIENT_ID || '',
    authority: `https://login.microsoftonline.com/${process.env.AZURE_GRAPH_TENANT_ID || process.env.AZURE_TENANT_ID || 'common'}`,
    clientSecret: process.env.AZURE_CLIENT_SECRET || '',
  },
  system: {
    loggerOptions: {
      loggerCallback(_loglevel: any, _message: any, _containsPii: any) {
        if (process.env.NODE_ENV === 'development') {
          // console.log(_message);
        }
      },
      piiLoggingEnabled: false,
      logLevel: process.env.NODE_ENV === 'development' ? 3 : 1,
    },
  },
};

/**
 * Protected resource configuration (your API)
 */
export const protectedResources = {
  api: {
    endpoint: process.env.API_ENDPOINT || 'http://localhost:3000/api',
    scopes: [`api://${process.env.AZURE_CLIENT_ID}/access_as_user`],
  },
};

/**
 * Initialize MSAL Confidential Client Application
 */
export const msalInstance = new ConfidentialClientApplication(msalConfig);

/**
 * JWKS Client to fetch Microsoft's public signing keys
 * This verifies that tokens were actually signed by Microsoft
 */
const tenantId = process.env.AZURE_TENANT_ID || 'common';
const jwksUri = `https://login.microsoftonline.com/${tenantId}/discovery/v2.0/keys`;

const client = jwksClient({
  jwksUri,
  cache: true,
  cacheMaxAge: 3600000, // 1 hour (reduced from 24 hours for faster key rotation)
  rateLimit: true,
});

/**
 * Get the signing key from Microsoft's JWKS endpoint
 */
const getSigningKey = (header: jwt.JwtHeader): Promise<string> => {
  return new Promise((resolve, reject) => {
    client.getSigningKey(header.kid, (err, key) => {
      if (err) {
        reject(err);
      } else {
        const signingKey = key?.getPublicKey();
        if (signingKey) {
          resolve(signingKey);
        } else {
          reject(new Error('No signing key found'));
        }
      }
    });
  });
};

/**
 * Securely validate Microsoft issuer for multi-tenant apps
 * Following Microsoft's official guidance
 */
const isValidMicrosoftIssuer = (issuer: string): boolean => {
  try {
    const url = new URL(issuer);

    // Check exact hostname (prevents domain spoofing like login.microsoftonline.com.evil.com)
    const validHostnames = [
      'login.microsoftonline.com',
      'sts.windows.net'
    ];

    if (!validHostnames.includes(url.hostname)) {
      return false;
    }

    // Validate HTTPS
    if (url.protocol !== 'https:') {
      return false;
    }

    // Validate path structure for login.microsoftonline.com
    if (url.hostname === 'login.microsoftonline.com') {
      // Should match: /{tenant-id}/v2.0 or /{tenant-id}/v2.0/
      const pathPattern = /^\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/v2\.0\/?$/i;
      if (!pathPattern.test(url.pathname)) {
        return false;
      }
    }

    // Validate path structure for sts.windows.net
    if (url.hostname === 'sts.windows.net') {
      // Should match: /{tenant-id}/ or /{tenant-id}
      const pathPattern = /^\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/?$/i;
      if (!pathPattern.test(url.pathname)) {
        return false;
      }
    }

    return true;
  } catch (error) {
    // Invalid URL format
    return false;
  }
};

/**
 * Verify and decode Microsoft access token with signature verification
 * This ensures the token was actually issued by Microsoft
 */
export const verifyToken = async (token: string): Promise<any> => {
  return new Promise((resolve, reject) => {
    // First, decode the token header to get the key ID
    const decoded = jwt.decode(token, { complete: true });

    if (!decoded || !decoded.header || !decoded.payload) {
      reject(new Error('Invalid token format'));
      return;
    }

    // Get Microsoft's public key for this token
    getSigningKey(decoded.header)
      .then((signingKey) => {
        // Verify the token signature and validate claims
        const clientId = process.env.AZURE_CLIENT_ID || '';
        const audiences = clientId ? [clientId, `api://${clientId}`] : [];

        // Build issuer validation based on tenant configuration
        const verifyOptions: jwt.VerifyOptions = {
          audience: audiences.length > 0 ? audiences as [string, ...string[]] : undefined,
          algorithms: ['RS256'], // Microsoft uses RS256
        };

        // Only validate issuer if we have a specific tenant ID (not 'common')
        if (tenantId && tenantId !== 'common') {
          verifyOptions.issuer = [
            `https://login.microsoftonline.com/${tenantId}/v2.0`,
            `https://sts.windows.net/${tenantId}/`,
          ];
        }
        // For 'common' tenant, skip issuer validation in jwt.verify
        // We'll validate it manually afterward using secure URL parsing

        jwt.verify(
          token,
          signingKey,
          verifyOptions,
          (err: any, decodedPayload: any) => {
            if (err) {
              reject(err);
            } else {
              // If using 'common' tenant, securely validate Microsoft issuer
              if (tenantId === 'common') {
                const issuer = decodedPayload.iss;

                if (!issuer || !isValidMicrosoftIssuer(issuer)) {
                  reject(new Error('Invalid issuer: not a valid Microsoft issuer'));
                  return;
                }

                // Additional security: verify tenant ID in issuer matches 'tid' claim
                const tidClaim = decodedPayload.tid;
                if (tidClaim && issuer) {
                  if (!issuer.includes(tidClaim)) {
                    reject(new Error('Issuer tenant ID does not match tid claim'));
                    return;
                  }
                }
              }

              resolve(decodedPayload);
            }
          }
        );
      })
      .catch((err) => {
        reject(err);
      });
  });
};

/**
 * Additional claim validation
 */
export const validateTokenClaims = (claims: any): boolean => {
  const audience = claims.aud;
  const issuer = claims.iss;

  // Validate audience (should be client ID or api://<client-id>)
  const clientId = process.env.AZURE_CLIENT_ID;
  const validAudiences = clientId ? [clientId, `api://${clientId}`] : [];

  if (!validAudiences.includes(audience)) {
    console.error('Invalid audience:', audience);
    return false;
  }

  // Validate issuer
  if (tenantId === 'common') {
    // For multi-tenant apps, use secure validation
    if (!isValidMicrosoftIssuer(issuer)) {
      console.error('Invalid issuer (not a valid Microsoft issuer):', issuer);
      return false;
    }

    // Verify tenant ID consistency
    const tidClaim = claims.tid;
    if (tidClaim && !issuer.includes(tidClaim)) {
      console.error('Issuer tenant ID does not match tid claim');
      return false;
    }
  } else {
    // For single-tenant apps, validate specific tenant
    const expectedIssuers = [
      `https://login.microsoftonline.com/${tenantId}/v2.0`,
      `https://sts.windows.net/${tenantId}/`,
    ];

    if (!expectedIssuers.includes(issuer)) {
      console.error('Invalid issuer:', issuer);
      return false;
    }
  }

  return true;
};
