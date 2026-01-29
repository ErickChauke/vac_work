import React from 'react';
import {
  Box,
  Drawer,
  Typography,
  Button,
  Stack,
  Paper,
  Container,
  Divider,
} from '@mui/material';
import {
  Logout,
  ChevronRight,
} from '@mui/icons-material';
import { useMsal } from '@azure/msal-react';
import type { AuthMeResponse, UserTypeName } from '../../utils/types';

interface UserManagerPortalProps {
  currentUser: AuthMeResponse;
  availableRoles: UserTypeName[];
  selectedRole: UserTypeName;
  onRoleChange: (role: UserTypeName) => void;
}

export const SidebarHeader: React.FC = () => (
<></>
);

const RoleSelector: React.FC<{
  availableRoles: UserTypeName[];
  selectedRole: UserTypeName;
  onRoleChange: (role: UserTypeName) => void;
}> = ({ availableRoles, selectedRole, onRoleChange }) => {
  const [open, setOpen] = React.useState(false);

  const handleToggle = () => {
    setOpen(!open);
  };

  const handleRoleSelect = (role: UserTypeName) => {
    onRoleChange(role);
    setOpen(false);
  };



  if (availableRoles.length <= 1) {
    return null;
  }

  return (
    <Box sx={{ position: 'relative' }}>
      <Paper
        onClick={handleToggle}
        sx={{
          p: 2,
          bgcolor: 'rgba(255,255,255,0.1)',
          color: 'white',
          cursor: 'pointer',
          transition: '0.2s',
          '&:hover': { bgcolor: 'rgba(255,255,255,0.2)' },
          border: open ? '1px solid rgba(255,255,255,0.3)' : 'none',
        }}
      >
        <Typography variant="caption" sx={{ opacity: 0.7, display: 'block', mb: 0.5 }}>
          SWITCH ROLE
        </Typography>
        <Stack direction="row" justifyContent="space-between" alignItems="center">
          <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>
            {selectedRole}
          </Typography>
          <ChevronRight
            sx={{
              transform: open ? 'rotate(90deg)' : 'rotate(0deg)',
              transition: 'transform 0.2s',
            }}
          />
        </Stack>
      </Paper>

      {open && (
        <Paper
          sx={{
            position: 'absolute',
            bottom: '100%',
            left: 0,
            right: 0,
            mb: 1,
            bgcolor: '#1a2332',
            border: '1px solid rgba(255,255,255,0.2)',
            overflow: 'hidden',
            zIndex: 1000,
          }}
        >
          {availableRoles.map((role) => (
            <Box
              key={role}
              onClick={() => handleRoleSelect(role)}
              sx={{
                p: 2,
                color: 'white',
                cursor: 'pointer',
                bgcolor: selectedRole === role ? 'rgba(13, 148, 136, 0.2)' : 'transparent',
                borderLeft: selectedRole === role ? '3px solid' : '3px solid transparent',
                borderColor: 'primary.main',
                transition: '0.2s',
                '&:hover': {
                  bgcolor: 'rgba(255,255,255,0.1)',
                },
              }}
            >
              <Typography variant="body2" sx={{ fontWeight: selectedRole === role ? 600 : 400 }}>
                {role}
              </Typography>
            </Box>
          ))}
        </Paper>
      )}
    </Box>
  );
};

export const UserManagerPortal: React.FC<UserManagerPortalProps> = ({
  availableRoles,
  selectedRole,
  onRoleChange,
}) => {
  const { instance } = useMsal();
  const drawerWidth = 340;

  const handleLogout = () => {
    instance.logoutRedirect({
      postLogoutRedirectUri: '/',
    });
  };

  const renderSidebarContent = () => (
    <Box
      p={3}
      sx={{
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        color: 'white',
        bgcolor: 'black.main',
      }}
    >
      <SidebarHeader />

      <Box mt="auto" pt={4}>
        <Divider sx={{ mb: 2, borderColor: 'rgba(255,255,255,0.1)' }} />

        {availableRoles.length > 1 && (
          <Box mb={2}>
            <RoleSelector
              availableRoles={availableRoles}
              selectedRole={selectedRole}
              onRoleChange={onRoleChange}
            />
          </Box>
        )}

        <Button
          variant="text"
          fullWidth
          startIcon={<Logout />}
          onClick={handleLogout}
          sx={{
            color: 'white',
            justifyContent: 'flex-start',
            px: 2,
            '&:hover': {
              bgcolor: 'rgba(255,255,255,0.1)',
            },
          }}
        >
          Logout
        </Button>
      </Box>
    </Box>
  );

  return (
    <Box
      sx={{
        display: 'flex',
        minHeight: '100vh',
        width: '100%',
        bgcolor: 'background.default',
      }}
    >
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
        {renderSidebarContent()}
      </Drawer>

      <Box
        component="main"
        sx={{
          flexGrow: 1,
          display: 'flex',
          flexDirection: 'column',
          minHeight: '100vh',
          width: '100%',
          position: 'relative',
        }}
      >
        <Container maxWidth="lg" sx={{ py: 4 }}>
          {/* User Manager content goes here */}
        </Container>
      </Box>
    </Box>
  );
};

export default UserManagerPortal;
