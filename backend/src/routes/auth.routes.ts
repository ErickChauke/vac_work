import { Router, Request, Response } from 'express';
import { msalAuthenticate, authorize } from '../middleware/msalAuth';
import prisma from '../config/prisma';
import { userCache } from '../utils/userCache';

const router = Router();

/**
 * GET /api/auth/me
 * Get current authenticated user info
 * Requires valid Microsoft access token in Authorization header
 */
router.get('/me', msalAuthenticate(), async (req: Request, res: Response) => {
  try {
    const user = await prisma.user.findFirst({
      where: {
        microsoftId: req.user!.microsoftId,
        deletedAt: null, // Current version is not deleted
      },
      select: {
        id: true,
        microsoftId: true,
        userRoles: {
          select: {
            userType: {
              select: {
                id: true,
                name: true,
              },
            },
          },
        },
        officeId: true,
        office: {
          select: {
            id: true,
            name: true,
          },
        },
        createdAt: true,
      },
    });

    if (!user) {
      res.status(404).json({ error: 'User not found' });
      return;
    }

    // Include onboarding status
    const response = {
      id: user.id,
      microsoftId: user.microsoftId,
      userTypes: user.userRoles.map((role: any) => ({
        id: role.userType.id,
        name: role.userType.name,
      })),
      officeId: user.officeId,
      office: user.office,
      createdAt: user.createdAt,
      onboardingComplete: !!(user.userRoles.length > 0 && user.officeId),
    };

    res.json(response);
  } catch (error) {
    console.error('Error fetching user:', error);
    res.status(500).json({ error: 'Failed to fetch user' });
  }
});

/**
 * GET /api/auth/cache-stats
 * Get user cache statistics (for debugging/monitoring)
 */
router.get('/cache-stats', msalAuthenticate(), async (req: Request, res: Response) => {
  try {
    const stats = userCache.getStats();
    res.json(stats);
  } catch (error) {
    console.error('Error fetching cache stats:', error);
    res.status(500).json({ error: 'Failed to fetch cache stats' });
  }
});

/**
 * POST /api/auth/cache-clear
 * Clear user cache (USER_MANAGER only)
 */
router.post('/cache-clear', msalAuthenticate(), authorize('USER_MANAGER'), async (_req: Request, res: Response) => {
  try {
    userCache.clear();
    res.json({ success: true, message: 'User cache cleared' });
  } catch (error) {
    console.error('Error clearing cache:', error);
    res.status(500).json({ error: 'Failed to clear cache' });
  }
});

export default router;
