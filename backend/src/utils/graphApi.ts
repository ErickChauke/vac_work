import { Client } from '@microsoft/microsoft-graph-client';
import { msalInstance } from '../config/msal.config';

// Cache for tokens (not stored long-term, just to prevent re-acquiring within same second)
let lastTokenTime = 0;
let cachedToken: string | null = null;
const TOKEN_CACHE_DURATION_MS = 500; // Cache for 500ms only

const getGraphAccessToken = async (): Promise<string> => {
  try {
    const now = Date.now();

    // Use cached token if it's fresh enough
    if (cachedToken && (now - lastTokenTime) < TOKEN_CACHE_DURATION_MS) {
      return cachedToken;
    }

    const tokenRequest = {
      scopes: ["https://graph.microsoft.com/.default"],
    };

    // Acquire with timeout to prevent hanging
    const timeoutPromise = new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error("Token acquisition timeout after 10s")), 10000)
    );

    const response = await Promise.race([
      msalInstance.acquireTokenByClientCredential(tokenRequest),
      timeoutPromise
    ]);

    if (!response?.accessToken) {
      throw new Error("Failed to acquire access token for Microsoft Graph");
    }

    // Cache the token briefly
    cachedToken = response.accessToken;
    lastTokenTime = now;

    return response.accessToken;
  } catch (error) {
    console.error("❌ Error acquiring Graph API token:", error);
    // Clear cache on error
    cachedToken = null;
    throw new Error(
      `Failed to acquire Graph API token: ${
        error instanceof Error ? error.message : "Unknown error"
      }`
    );
  }
};

const getGraphClient = async (): Promise<Client> => {
  const accessToken = await getGraphAccessToken();

  return Client.init({
    authProvider: (done) => {
      done(null, accessToken);
    },
  });
};

export interface GraphUserData {
  microsoftId: string;
  firstName: string | null;
  lastName: string | null;
  email: string | null;
}

/**
 * Extract real email from Graph API user object
 * Handles external users with #EXT# format
 */
const getRealEmail = (user: any): string | null => {
  if (user.mail) return user.mail;

  // Extract from #EXT# format (e.g., "user_domain.com#EXT#@tenant.onmicrosoft.com")
  if (user.userPrincipalName?.includes("#EXT#")) {
    return user.userPrincipalName.split("#EXT#")[0].replace("_", "@");
  }

  return user.userPrincipalName || null;
};

/**
 * Retry helper with exponential backoff
 */
const retryWithBackoff = async <T>(
  fn: () => Promise<T>,
  maxRetries: number = 3,
  initialDelayMs: number = 100
): Promise<T> => {
  let lastError: Error | null = null;

  for (let attempt = 0; attempt < maxRetries; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error as Error;

      // Don't retry on 404 (user not found)
      if (error instanceof Error && error.message.includes('404')) {
        throw error;
      }

      if (attempt < maxRetries - 1) {
        const delayMs = initialDelayMs * Math.pow(2, attempt);
        console.warn(`⚠️ Attempt ${attempt + 1} failed, retrying in ${delayMs}ms...`);
        await new Promise(resolve => setTimeout(resolve, delayMs));
      }
    }
  }

  throw lastError || new Error('All retry attempts failed');
};

export const getUserFromGraph = async (
  microsoftId: string
): Promise<GraphUserData> => {
  try {
    const userData = await retryWithBackoff(async () => {
      const client = await getGraphClient();

      // Fetch user with selected fields
      return await client
        .api(`/users/${microsoftId}`)
        .select("id,givenName,surname,mail,userPrincipalName")
        .get();
    });

    return {
      microsoftId: userData.id,
      firstName: userData.givenName || null,
      lastName: userData.surname || null,
      email: getRealEmail(userData),
    };
  } catch (error) {
    console.error(`Error fetching user ${microsoftId} from Graph API:`, error);
    throw new Error(
      `Failed to fetch user from Microsoft Graph: ${
        error instanceof Error ? error.message : "Unknown error"
      }`
    );
  }
};

/**
 * Fetch multiple users from Microsoft Graph API
 * This can be used to sync all users or fetch specific users in batch
 * @param microsoftIds - Optional array of Microsoft IDs to fetch. If not provided, fetches all users.
 * @returns Array of user data
 */
export const getUsersFromGraph = async (
  microsoftIds?: string[]
): Promise<GraphUserData[]> => {
  try {
    const client = await getGraphClient();

    if (microsoftIds && microsoftIds.length > 0) {
      // Fetch specific users by ID
      const userPromises = microsoftIds.map((id) => getUserFromGraph(id));
      return await Promise.all(userPromises);
    } else {
      // Fetch all users
      const response = await client
        .api("/users")
        .select("id,givenName,surname,mail,userPrincipalName")
        .get();

      return response.value.map((user: any) => ({
        microsoftId: user.id,
        firstName: user.givenName || null,
        lastName: user.surname || null,
        email: getRealEmail(user),
      }));
    }
  } catch (error) {
    console.error("Error fetching users from Graph API:", error);
    throw new Error(
      `Failed to fetch users from Microsoft Graph: ${
        error instanceof Error ? error.message : "Unknown error"
      }`
    );
  }
};
