import React from 'react';

import {
  AppBar,
  Badge,
  Box,
  Button,
  Chip,
  Divider,
  Drawer,
  IconButton,
  Stack, 
  List,
  ListItem,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Toolbar,
  Typography,
  useMediaQuery,
  useTheme,
} from '@mui/material';

import {
  Add,
  Assignment,
  Close as CloseIcon,
  Event as EventIcon,
  History as HistoryIcon,
  Inventory2,
  Logout,
  Menu as MenuIcon,
  NotificationsNone as NotificationsIcon,
  Warning as AlertTriangle,
} from '@mui/icons-material';

import { useMsal } from '@azure/msal-react';

import type { AuthMeResponse, Notification, TabType, UserTypeName } from '../utils/types';
import { SidebarHeader } from '../pages/userManager/userManagerPortal';
import { NotificationPopover } from '../components/NotificationPopover';
import { useApi } from '../contexts/useApi';

interface DashboardLayoutProps {
  userType?: UserTypeName;
  setUserType?: (type: UserTypeName) => void;
  activeTab: TabType;
  setActiveTab: (tab: TabType) => void;
  pendingTaskCount: number;
  lowStockCount: number;
  onCreateClick: () => void;
  children: React.ReactNode;
  availableRoles?: UserTypeName[];
  currentUser?: AuthMeResponse;
  customNavItems?: Array<{ label: string; value: string; icon?: React.ReactNode }>;
  customActive?: string | null;
  onCustomNavClick?: (value: string) => void;
  contentPadding?: { desktop: number; mobile: number };
  disableContentScroll?: boolean;
}

const navItemButtonSx = {
  px: 1.75,
  py: 1.05,
  borderRadius: 3,
  gap: 1.25,
  color: 'white',
  border: '1px solid transparent',
  transition: 'background-color 140ms ease, border-color 140ms ease',
  '&:hover': { bgcolor: 'rgba(255,255,255,0.04)' },
  '&.Mui-selected': { bgcolor: 'transparent', borderColor: 'rgba(255,255,255,0.85)' },
  '&.Mui-selected:hover': { bgcolor: 'rgba(255,255,255,0.04)' },
} as const;

const navItemIconSx = {
  minWidth: 30,
  color: 'white',
  '& svg': { fontSize: 20 },
} as const;

const navItemTextSx = {
  '& .MuiListItemText-primary': {
    color: 'white',
    fontWeight: 500,
    fontSize: '0.92rem',
    letterSpacing: 0.15,
  },
} as const;

interface NavItemProps {
  label: string;
  value: TabType;
  icon: React.ReactNode;
  badgeCount?: number;
  badgeColor?: 'error' | 'primary' | 'default';
  isSelected: boolean;
  onClick: (tab: TabType) => void;
}

const NavItem: React.FC<NavItemProps> = ({
  label,
  value,
  icon,
  badgeCount,
  badgeColor = 'error',
  isSelected,
  onClick,
}) => {
  return (
    <ListItem disablePadding sx={{ mb: 0.75 }}>
      <ListItemButton selected={isSelected} onClick={() => onClick(value)} sx={navItemButtonSx}>
        <ListItemIcon sx={navItemIconSx}>{icon}</ListItemIcon>
        <ListItemText primary={label} sx={navItemTextSx} />
        {badgeCount !== undefined && badgeCount > 0 && (
          <Chip
            label={badgeCount}
            color={badgeColor}
            size="small"
            sx={{ height: 22, fontWeight: 700, '& .MuiChip-label': { px: 1 } }}
          />
        )}
      </ListItemButton>
    </ListItem>
  );
};

interface OfficeHeaderProps {
  officeName?: string;
  variant?: 'desktop' | 'mobile';
  notificationBell?: React.ReactNode;
}

const OfficeHeader: React.FC<OfficeHeaderProps> = ({ officeName, variant = 'desktop', notificationBell }) => {
  const office = (officeName || 'Pretoria').trim();

  if (variant === 'mobile') {
  return (
    <Stack direction="row" spacing={1.25} alignItems="center" sx={{ minWidth: 0 }}>
      <Box
        component="img"
        src="/logo-no-bg.svg"
        alt="Stock Management"
        sx={{
          width: 26,
          height: 26,
          flex: '0 0 auto',
          display: 'block',
        }}
      />

      <Box sx={{ minWidth: 0 }}>
        <Typography
          sx={{
            color: 'text.primary',
            fontWeight: 600,
            fontSize: '1.1rem',
            lineHeight: 1.1,
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
          }}
        >
          Stock Management
        </Typography>

        <Typography
          sx={{
            color: 'rgba(17, 24, 39, 0.55)',
            fontWeight: 500,
            fontSize: '0.9rem',
            lineHeight: 1.1,
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
          }}
        >
          {office} Office
        </Typography>
      </Box>
    </Stack>
  );
}

  return (
    <Box
      sx={{
        minHeight: 86,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        mb: 1.25,
      }}
    >
      <Box
        sx={{
          width: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 1.5,
        }}
      >
        <Box
          sx={{
            display: 'flex',
            alignItems: 'center',
            gap: 1.5,
            minWidth: 0,
            mt: 2,
          }}
        >
          <Box
            component="img"
            src="/logo-no-bg.svg"
            alt="Stock Management"
            sx={{ width: 34, height: 34, flex: '0 0 auto', display: 'block' }}
          />
          <Box sx={{ minWidth: 0 }}>
            <Typography
              sx={{
                color: 'white',
                fontWeight: 550,
                fontSize: '1.30rem',
                lineHeight: 1.15,
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              Stock Management
            </Typography>
            <Typography
              sx={{
                color: 'rgba(255,255,255,0.72)',
                fontWeight: 500,
                fontSize: '0.92rem',
                lineHeight: 1.2,
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              {office} Office
            </Typography>
          </Box>
        </Box>

        {notificationBell}
      </Box>
    </Box>
  );
};

type NavRole = 'PROCURER' | 'PACKER';
type NavConfigItem = { label: string; value: TabType; icon: React.ReactNode; role: NavRole };

const getNavigationItems = (availableRoles?: UserTypeName[]): NavConfigItem[] => {
  const procurerItems: NavConfigItem[] = [
    { label: 'Scheduled Tasks', value: 'events', icon: <EventIcon />, role: 'PROCURER' },
    { label: 'Inventory', value: 'inventory', icon: <Inventory2 />, role: 'PROCURER' },
    { label: 'Low Stock', value: 'alerts', icon: <AlertTriangle />, role: 'PROCURER' },
    { label: 'History', value: 'history', icon: <HistoryIcon />, role: 'PROCURER' },
  ];

  const packerItems: NavConfigItem[] = [
    { label: 'My Tasks', value: 'tasks', icon: <Assignment />, role: 'PACKER' },
    { label: 'Inventory', value: 'inventory', icon: <Inventory2 />, role: 'PACKER' },
    { label: 'History', value: 'history', icon: <HistoryIcon />, role: 'PACKER' },
  ];

  const merged = [...procurerItems, ...packerItems].filter(item =>
    availableRoles?.includes(item.role as UserTypeName)
  );

  const seen = new Set<TabType>();
  return merged.filter(item => {
    if (seen.has(item.value)) return false;
    seen.add(item.value);
    return true;
  });
};

const NavigationList: React.FC<
  Omit<DashboardLayoutProps, 'children' | 'onCreateClick' | 'customNavItems' | 'onCustomNavClick'> & {
    onClick?: (tab: TabType) => void;
  }
> = ({ activeTab, availableRoles, customActive, onClick, setActiveTab }) => {
  const items = getNavigationItems(availableRoles);
  const effectiveActiveTab = customActive ? ('' as TabType) : activeTab;

  const handleItemClick = (tab: TabType) => {
    if (onClick) onClick(tab);
    else setActiveTab(tab);
  };

  return (
    <List>
      {items.map(item => (
        <NavItem
          key={item.value}
          label={item.label}
          value={item.value}
          icon={item.icon}
          isSelected={effectiveActiveTab === item.value}
          onClick={handleItemClick}
        />
      ))}
    </List>
  );
};

export const DashboardLayout: React.FC<DashboardLayoutProps> = props => {
  const { activeTab, onCreateClick, children, customNavItems, customActive, onCustomNavClick } = props;

  const theme = useTheme();
  const { instance } = useMsal();
  const { apiClient } = useApi();

  const isDesktop = useMediaQuery(theme.breakpoints.up('md'));
  const drawerWidth = 340;

  const [mobileMenuOpen, setMobileMenuOpen] = React.useState<boolean>(false);

  const [notificationAnchorEl, setNotificationAnchorEl] = React.useState<HTMLElement | null>(null);
  const [notifications, setNotifications] = React.useState<Notification[]>([]);
  const [notificationsLoading, setNotificationsLoading] = React.useState<boolean>(false);
  const [notificationAlignment, setNotificationAlignment] = React.useState<'left' | 'right'>('left');

  const notificationPopoverOpen = Boolean(notificationAnchorEl);
  const unreadCount = notifications.filter(n => !n.readAt).length;

  const fetchNotifications = React.useCallback(async () => {
    if (!apiClient) return;
    setNotificationsLoading(true);
    try {
      const data = await apiClient.getNotifications();
      setNotifications(data);
    } catch (err) {
      console.error('Failed to fetch notifications:', err);
    } finally {
      setNotificationsLoading(false);
    }
  }, [apiClient]);

  const handleNotificationBellClick = React.useCallback(
    (event: React.MouseEvent<HTMLElement>, alignment: 'left' | 'right') => {
      setNotificationAnchorEl(event.currentTarget);
      setNotificationAlignment(alignment);
      fetchNotifications();
    },
    [fetchNotifications]
  );

  const handleNotificationPopoverClose = React.useCallback(() => setNotificationAnchorEl(null), []);

  const handleMarkAsRead = React.useCallback(
    async (id: number) => {
      if (!apiClient) return;
      try {
        await apiClient.markNotificationAsRead(id);
        setNotifications(prev =>
          prev.map(n => (n.id === id ? { ...n, readAt: new Date().toISOString() } : n))
        );
      } catch (err) {
        console.error('Failed to mark notification as read:', err);
      }
    },
    [apiClient]
  );

  const handleDeleteNotification = React.useCallback(
    async (id: number) => {
      if (!apiClient) return;
      try {
        await apiClient.deleteNotification(id);
        setNotifications(prev => prev.filter(n => n.id !== id));
      } catch (err) {
        console.error('Failed to delete notification:', err);
      }
    },
    [apiClient]
  );

  React.useEffect(() => {
    fetchNotifications();
  }, [fetchNotifications]);

  const renderNotificationBell = (
  alignment: 'left' | 'right' = 'left',
  tone: 'dark' | 'light' = 'dark'
  ) => (
    <IconButton
      onClick={(e) => handleNotificationBellClick(e, alignment)}
      size="small"
      sx={{
        color: tone === 'dark' ? 'white' : 'text.primary',
        '&:hover': {
          bgcolor: tone === 'dark' ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.04)',
        },
      }}
    >
      <Badge
        badgeContent={unreadCount}
        color="primary"
        sx={{
          '& .MuiBadge-badge': {
            fontSize: '0.65rem',
            minWidth: 16,
            height: 16,
          },
        }}
      >
        <NotificationsIcon sx={{ fontSize: 22 }} />
      </Badge>
    </IconButton>
  );

  const handleLogout = React.useCallback(() => {
    instance.logoutRedirect({ postLogoutRedirectUri: '/' });
  }, [instance]);

  const renderSidebarContent = (isMobile: boolean) => (
    <Box
      sx={{
        position: 'relative',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        color: 'white',
        bgcolor: 'black.main',
        px: 2.25,
        py: 2.5,
      }}
    >
      {isMobile && (
        <Box display="flex" justifyContent="flex-end" alignItems="center" mb={3}>
          <IconButton color="inherit" onClick={() => setMobileMenuOpen(false)} size="small">
            <CloseIcon />
          </IconButton>
        </Box>
      )}

      <SidebarHeader />

      {!isMobile && 
        <Box sx={{ position: 'absolute', top: 10, right: 10, zIndex: 2 }}
          >{renderNotificationBell('left', 'dark')}
        </Box>}

      <OfficeHeader officeName={props.currentUser?.office?.name} variant="desktop" />

      <Divider sx={{ mt: 0.75, mb: 1.5, borderColor: 'hsla(0, 0%, 100%, 0.18)', opacity: 1 }} />

      <NavigationList
        {...props}
        onClick={
          isMobile
            ? tab => {
                props.setActiveTab(tab);
                setMobileMenuOpen(false);
              }
            : undefined
        }
      />

      {props.availableRoles?.includes('USER_MANAGER') && customNavItems && customNavItems.length > 0 && (
        <>
          {props.availableRoles?.some(role => role !== 'USER_MANAGER') && (
            <Divider sx={{ my: 2, borderColor: 'rgba(255,255,255,0.1)' }} />
          )}

          <List>
            {customNavItems
              .filter(item => item.value !== 'offices')
              .map(item => {
                const selected = customActive === item.value;
                return (
                  <ListItem disablePadding key={item.value} sx={{ mb: 1 }}>
                    <ListItemButton
                      selected={selected}
                      onClick={() => {
                        onCustomNavClick?.(item.value);
                        if (isMobile) setMobileMenuOpen(false);
                      }}
                      sx={navItemButtonSx}
                    >
                      {item.icon && <ListItemIcon sx={navItemIconSx}>{item.icon}</ListItemIcon>}
                      <ListItemText primary={item.label} sx={navItemTextSx} />
                    </ListItemButton>
                  </ListItem>
                );
              })}
          </List>
        </>
      )}

      <Box mt="auto" pt={4}>
        <Divider sx={{ mb: 2, borderColor: 'rgba(255,255,255,0.1)' }} />
        <Button
          variant="text"
          fullWidth
          startIcon={<Logout />}
          onClick={handleLogout}
          sx={{
            color: 'white',
            justifyContent: 'flex-start',
            px: 2,
            '&:hover': { bgcolor: 'rgba(255,255,255,0.10)' },
          }}
        >
          Logout
        </Button>
      </Box>
    </Box>
  );

  const renderMobileHeader = () => (
  <AppBar
    position="static"
    elevation={0}
    color="transparent"
    sx={{
      bgcolor: 'background.paper',
      borderBottom: 'none', // ✅ remove divider line
    }}
  >
    <Toolbar
      disableGutters
      sx={{
        px: 1.5,
        pt: 1.75,        // ✅ pushes content down slightly
        pb: 1,        // ✅ keeps balance
        minHeight: 70,   // ✅ taller header
        '@media (min-width:600px)': { minHeight: 70},
      }}
    >
      {/* Left: logo + text */}
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <OfficeHeader officeName={props.currentUser?.office?.name} variant="mobile" />
      </Box>

      {/* Right: bell + hamburger */}
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
        {renderNotificationBell('right', 'light')}

        <IconButton
          onClick={() => setMobileMenuOpen(true)}
          size="small"
          sx={{
            color: 'text.primary',
            '&:hover': { bgcolor: 'rgba(0,0,0,0.04)' },
          }}
        >
          <MenuIcon />
        </IconButton>
      </Box>
    </Toolbar>
  </AppBar>
);

  const renderMobileDrawer = () => (
    <Drawer
      anchor="right"
      open={mobileMenuOpen}
      onClose={() => setMobileMenuOpen(false)}
      sx={{
        '& .MuiDrawer-paper': {
          width: drawerWidth,
          bgcolor: 'black.main',
          right: 0,
          borderLeft: 'none',
          boxSizing: 'border-box',
          overflowX: 'hidden',
          maxWidth: 'calc(100vw + 1px)',
        },
      }}
    >
      {renderSidebarContent(true)}
    </Drawer>
  );

  return (
    <Box
      sx={{
        display: 'flex',
        height: '100vh',
        width: '100%',
        bgcolor: 'background.default',
        overflow: 'hidden',
      }}
    >
      {isDesktop && (
        <Drawer
          variant="permanent"
          sx={{
            width: drawerWidth,
            flexShrink: 0,
            '& .MuiDrawer-paper': {
              width: drawerWidth,
              boxSizing: 'border-box',
              bgcolor: 'black.main',
              border: 'none',
            },
          }}
        >
          {renderSidebarContent(false)}
        </Drawer>
      )}

      <Box
        component="main"
        sx={{
          flexGrow: 1,
          display: 'flex',
          flexDirection: 'column',
          minHeight: 0,
          width: '100%',
          position: 'relative',
        }}
      >
        {!isDesktop && renderMobileHeader()}

        <Box
          sx={{
            p: isDesktop ? (props.contentPadding?.desktop ?? 4) : (props.contentPadding?.mobile ?? 2),
            flex: 1,
            overflowY: props.disableContentScroll ? 'hidden' : 'auto',
            pb: isDesktop ? (props.contentPadding?.desktop ?? 4) : (props.contentPadding?.mobile ?? 2),
            width: '100%',
            boxSizing: 'border-box',
            position: 'relative',
            minHeight: 0,
          }}
        >
          {isDesktop && props.availableRoles?.includes('PROCURER') && activeTab === 'events' && !customActive && (
            <Box sx={{ position: 'absolute', top: 32, right: 32, zIndex: 10 }}>
              <Button variant="contained" startIcon={<Add />} onClick={onCreateClick} sx={{ px: 3, py: 1 }}>
                Create Task
              </Button>
            </Box>
          )}

          {children}
        </Box>

        {!isDesktop && props.availableRoles?.includes('PROCURER') && activeTab === 'events' && !customActive && (
          <IconButton
            onClick={onCreateClick}
            sx={{
              position: 'fixed',
              bottom: 20,
              right: 20,
              bgcolor: 'primary.main',
              color: 'white',
              zIndex: theme.zIndex.appBar + 3,
              width: 56,
              height: 56,
              borderRadius: '50%',
              '&:hover': { bgcolor: 'primary.dark' },
            }}
          >
            <Add />
          </IconButton>
        )}

        {!isDesktop && renderMobileDrawer()}

        <NotificationPopover
          anchorEl={notificationAnchorEl}
          open={notificationPopoverOpen}
          onClose={handleNotificationPopoverClose}
          notifications={notifications}
          loading={notificationsLoading}
          onMarkAsRead={handleMarkAsRead}
          onDelete={handleDeleteNotification}
          alignment={notificationAlignment}
        />
      </Box>
    </Box>
  );
};
