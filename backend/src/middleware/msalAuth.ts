import { Request, Response, NextFunction } from 'express';
import { verifyToken } from '../config/msal.config';
import prisma from '../config/prisma';
import { userCache } from '../utils/userCache';
import { createMultipleNotifications } from '../utils/notification';
import { getUserFromGraph } from '../utils/graphApi';

/**
 * MSAL Bearer Token Authentication Middleware
 * @param forceRefresh - If true, bypass cache and fetch fresh data from DB
 */
export const msalAuthenticate = (forceRefresh: boolean = false) => async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    // Extract token from Authorization header
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({
        error: 'Authentication required',
        message: 'No bearer token provided',
      });
      return;
    }

    const token = authHeader.split(' ')[1];

    // Verify token signature with Microsoft's public keys
    let tokenClaims;
    try {
      tokenClaims = await verifyToken(token);
    } catch (error) {
      console.error('Token verification failed:', error);
      res.status(401).json({
        error: 'Invalid token',
        message: error instanceof Error ? error.message : 'Token verification failed',
      });
      return;
    }

    // Extract user information from verified token claims
    const microsoftId = tokenClaims.oid || tokenClaims.sub;

    if (!microsoftId) {
      res.status(401).json({
        error: 'Invalid token',
        message: 'Token missing required user information (oid/sub)',
      });
      return;
    }

    // Try to get from cache first (unless force refresh requested)
    if (!forceRefresh) {
      const cachedUser = userCache.get(microsoftId);
      if (cachedUser) {
        req.user = cachedUser;
        next();
        return;
      }
    }

    // Cache miss or force refresh - fetch from database
    let user = await prisma.user.findFirst({
      where: {
        microsoftId,
      },
      select: {
        id: true,
        microsoftId: true,
        officeId: true,
        deletedAt: true,
        userRoles: {
          select: {
            userType: {
              select: {
                name: true,
              },
            },
          },
        },
      },
    });

    // Block access if user is deactivated
    if (user && user.deletedAt) {
      res.status(403).json({
        error: 'Account deactivated',
        message: 'Your account has been deactivated. Please contact an administrator.',
      });
      return;
    }

    // Auto-create user if they don't exist
    if (!user) {
      let pendingUserType = await prisma.userTypeEnum.findUnique({
        where: { name: 'PENDING' },
      });

      if (!pendingUserType) {
        console.warn("[auth] 'PENDING' user type not found — creating it as part of auth flow.");
        pendingUserType = await prisma.userTypeEnum.create({ data: { name: 'PENDING', description: 'User pending approval' } });
      }

      user = await prisma.user.create({
        data: {
          microsoftId,
          // officeId is null - will be set during onboarding
          userRoles: {
            create: {
              userTypeId: pendingUserType.id,
            },
          },
        },
        select: {
          id: true,
          microsoftId: true,
          officeId: true,
          deletedAt: true,
          userRoles: {
            select: {
              userType: {
                select: {
                  name: true,
                },
              },
            },
          },
        },
      });
      console.log(`Auto-created new user with Microsoft ID: ${microsoftId}`);

      // Notify all user managers about the new pending user
      try {
        const userManagerType = await prisma.userTypeEnum.findUnique({ where: { name: 'USER_MANAGER' } });
        if (!userManagerType) {
          console.warn("[auth] 'USER_MANAGER' user type not found — skipping manager notifications.");
        }

        let userManagerIds: number[] = [];
        if (userManagerType) {
          const userManagers = await prisma.user.findMany({
            where: {
              deletedAt: null,
              userRoles: {
                some: { userTypeId: userManagerType.id },
              },
            },
            select: { id: true },
          });

          userManagerIds = userManagers.map((u: any) => u.id);
        }

        if (userManagerIds.length > 0) {
          // Fetch user details from Microsoft Graph for the notification
          let userName = 'New user';
          try {
            const graphUser = await getUserFromGraph(microsoftId);
            const nameParts = [graphUser.firstName, graphUser.lastName].filter(Boolean);
            userName = nameParts.length > 0 ? nameParts.join(' ') : (graphUser.email || 'New user');
          } catch (graphError) {
            console.error('Failed to fetch user details from Graph API for notification:', graphError);
            // Continue with default name
          }

          await createMultipleNotifications(
            userManagerIds,
            'New User Pending Approval',
            `${userName} has registered and is awaiting role assignment.`
          );
        }
      } catch (notificationError) {
        console.error('Failed to notify user managers about new pending user:', notificationError);
        // Don't fail the authentication if notification fails
      }
    }

    // Attach user to request
    req.user = {
      id: user.id,
      microsoftId: user.microsoftId,
      userTypes: user.userRoles.map((role: any) => role.userType.name),
      officeId: user.officeId || undefined,
    };

    // Cache the user data for future requests
    userCache.set(microsoftId, req.user);

    next();
  } catch (error) {
    console.error('Authentication error:', error);
    res.status(500).json({ error: 'Authentication failed' });
  }
};

/**
 * Middleware to check if user has completed onboarding
 * Use this on routes that require type and branch to be set
 */
export const requireOnboarding = (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  if (!req.user.officeId) {
    res.status(403).json({
      error: 'Onboarding required',
      message: 'Please complete your profile setup before accessing this resource',
      onboardingRequired: true,
    });
    return;
  }

  next();
};

/**
 * Authorization middleware factory
 * Checks if user has required role(s)
 */
export const authorize = (...allowedTypes: string[]) => {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }

    if (!req.user.userTypes || !req.user.userTypes.some(type => allowedTypes.includes(type))) {
      res.status(403).json({
        error: 'Access denied',
        message: `This endpoint requires one of the following roles: ${allowedTypes.join(', ')}`,
      });
      return;
    }

    next();
  };
};
