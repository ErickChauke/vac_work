import React from 'react';
import {
  Popover,
  Box,
  Typography,
  IconButton,
  Stack,
  Divider,
  CircularProgress,
} from '@mui/material';
import {
  Close as CloseIcon,
  Circle as CircleIcon,
  CheckCircleOutline as CheckCircleOutlineIcon,
} from '@mui/icons-material';
import type { Notification } from '../utils/types';

interface NotificationPopoverProps {
  anchorEl: HTMLElement | null;
  open: boolean;
  onClose: () => void;
  notifications: Notification[];
  loading: boolean;
  onMarkAsRead: (id: number) => void;
  onDelete: (id: number) => void;
  alignment?: 'left' | 'right';
}

const formatRelativeTime = (dateString: string): string => {
  const date = new Date(dateString);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffSec = Math.floor(diffMs / 1000);
  const diffMin = Math.floor(diffSec / 60);
  const diffHour = Math.floor(diffMin / 60);
  const diffDay = Math.floor(diffHour / 24);

  if (diffSec < 60) return 'Just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  if (diffHour < 24) return `${diffHour}h ago`;
  if (diffDay < 7) return `${diffDay}d ago`;
  return date.toLocaleDateString();
};

interface NotificationItemProps {
  notification: Notification;
  onMarkAsRead: (id: number) => void;
  onDelete: (id: number) => void;
}

const NotificationItem: React.FC<NotificationItemProps> = ({
  notification,
  onMarkAsRead,
  onDelete,
}) => {
  const isUnread = !notification.readAt;

  return (
    <Box
      sx={{
        display: 'flex',
        alignItems: 'flex-start',
        px: 2,
        py: 1.5,
        gap: 1.5,
        '&:hover': {
          bgcolor: 'action.hover',
        },
      }}
    >
      {/* Unread indicator / Mark as read button */}
      <Box sx={{ pt: 0.5 }}>
        {isUnread ? (
          <IconButton
            size="small"
            onClick={() => onMarkAsRead(notification.id)}
            sx={{ p: 0 }}
            title="Mark as read"
          >
            <CircleIcon sx={{ fontSize: 12, color: 'primary.main' }} />
          </IconButton>
        ) : (
          <IconButton
            size="small"
            sx={{ p: 0, visibility: 'hidden' }}
            disabled
          >
            <CheckCircleOutlineIcon sx={{ fontSize: 12, color: 'text.disabled' }} />
          </IconButton>
        )}
      </Box>

      {/* Content */}
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography
          variant="body2"
          sx={{
            fontWeight: isUnread ? 600 : 400,
            color: 'text.primary',
            wordBreak: 'break-word',
          }}
        >
          {notification.title}
        </Typography>
        {notification.description && (
          <Typography
            variant="body2"
            sx={{
              color: 'text.secondary',
              fontSize: '0.8rem',
              mt: 0.25,
              wordBreak: 'break-word',
            }}
          >
            {notification.description}
          </Typography>
        )}
        <Typography
          variant="caption"
          sx={{ color: 'text.disabled', display: 'block', mt: 0.5 }}
        >
          {formatRelativeTime(notification.createdAt)}
        </Typography>
      </Box>

      {/* Delete button */}
      <IconButton
        size="small"
        onClick={() => onDelete(notification.id)}
        sx={{
          p: 0.5,
          color: 'text.secondary',
          '&:hover': {
            color: 'text.primary',
          },
        }}
        title="Delete notification"
      >
        <CloseIcon sx={{ fontSize: 18 }} />
      </IconButton>
    </Box>
  );
};

export const NotificationPopover: React.FC<NotificationPopoverProps> = ({
  anchorEl,
  open,
  onClose,
  notifications,
  loading,
  onMarkAsRead,
  onDelete,
  alignment = 'left',
}) => {
  return (
    <Popover
      open={open}
      anchorEl={anchorEl}
      onClose={onClose}
      anchorOrigin={{
        vertical: 'bottom',
        horizontal: alignment,
      }}
      transformOrigin={{
        vertical: 'top',
        horizontal: alignment,
      }}
      slotProps={{
        paper: {
          sx: {
            width: 360,
            maxWidth: '90vw',
            maxHeight: 400,
            borderRadius: 2,
            boxShadow: '0 4px 20px rgba(0,0,0,0.15)',
          },
        },
      }}
    >
      {/* Header */}
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          px: 2,
          py: 1.5,
        }}
      >
        <Typography variant="h6" sx={{ fontWeight: 600 }}>
          Notifications
        </Typography>
        <IconButton size="small" onClick={onClose}>
          <CloseIcon />
        </IconButton>
      </Box>

      <Divider />

      {/* Content */}
      <Box sx={{ maxHeight: 320, overflowY: 'auto' }}>
        {loading ? (
          <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}>
            <CircularProgress size={24} />
          </Box>
        ) : notifications.length === 0 ? (
          <Box sx={{ py: 4, textAlign: 'center' }}>
            <Typography variant="body2" color="text.secondary">
              No notifications
            </Typography>
          </Box>
        ) : (
          <Stack divider={<Divider />}>
            {notifications.map((notification) => (
              <NotificationItem
                key={notification.id}
                notification={notification}
                onMarkAsRead={onMarkAsRead}
                onDelete={onDelete}
              />
            ))}
          </Stack>
        )}
      </Box>
    </Popover>
  );
};
