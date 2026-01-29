import { useCallback, useEffect, useState } from 'react';
import { Container, Paper, Button, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Chip, IconButton, Dialog, DialogTitle, DialogContent, DialogActions, FormControl, InputLabel, Select, MenuItem, Stack, Box, Snackbar, Alert, Avatar, Typography } from '@mui/material';
import { Edit as EditIcon, Block as BlockIcon, CheckCircle as CheckIcon, Inventory as InventoryIcon, LocalShipping as ShippingIcon, Security as SecurityIcon } from '@mui/icons-material';
import { useApi } from '../../contexts';
import type { AuthMeResponse, UserTypeName, TabType } from '../../utils/types';
import { DashboardLayout } from '../../layouts/DashboardLayout';

const ACCENT_WARNING_RED = '#EF4444';
const PRIMARY_ACTION_GREEN = '#10B981';

type Role = 'Packer' | 'Procurer' | 'User Manager' | 'Pending' | null;
type Status = 'Pending' | 'Active' | 'Deactivated';

interface User {
  id: string;
  name: string;
  email: string;
  role: Role;
  status: Status;
  office: string;
  officeId?: number | null;
  allRoles?: Role[];
}

const INITIAL_USERS: User[] = [];

interface UMProps {
  availableRoles?: UserTypeName[];
  selectedRole?: UserTypeName;
  onRoleChange?: (role: UserTypeName) => void;
}

export default function UserManagerDashboard(props: UMProps) {
  
  const { apiClient } = useApi();
  const [users, setUsers] = useState<User[]>(INITIAL_USERS);
  const [roleOptions, setRoleOptions] = useState<Array<Exclude<Role, null>>>([]);
  const [tabValue, setTabValue] = useState(0);
  const [offices, setOffices] = useState<Array<{ id: number; name: string }>>([]);
  const [userTypes, setUserTypes] = useState<Array<{ id: number; name: string }>>([]);
  const [selectedUser, setSelectedUser] = useState<User | null>(null);
  const [roleDialogOpen, setRoleDialogOpen] = useState(false);
  const [selectedRoles, setSelectedRoles] = useState<Array<Exclude<Role, null>>>([]);
  const [snackbar, setSnackbar] = useState<{ open: boolean; message: string; severity: 'success' | 'info' | 'error' | 'warning' }>({ open: false, message: '', severity: 'info' });
  const [pendingSelections, setPendingSelections] = useState<Record<string, Array<Exclude<Role, null>>>>({});
  const [currentUser, setCurrentUser] = useState<AuthMeResponse | null>(null);
  const [internalUserType, setInternalUserType] = useState<UserTypeName>('USER_MANAGER');
  const [internalAvailableRoles, setInternalAvailableRoles] = useState<UserTypeName[]>([]);
  const userType = props.selectedRole ?? internalUserType;
  const availableRoles = props.availableRoles ?? internalAvailableRoles;
  const [activeTab, setActiveTab] = useState<TabType>('events');

  const fetchAll = useCallback(async () => {
    if (!apiClient) return;
    try {
      const [usersRes, officesRes, typesRes, meRes] = await Promise.all([
        apiClient.getUsers(),
        apiClient.getAllOffices(),
        apiClient.getUserTypes(),
        apiClient.getMe(),
      ]);

      const roleNameMap: Record<string, Role> = {
        PACKER: 'Packer',
        PROCURER: 'Procurer',
        USER_MANAGER: 'User Manager',
        PENDING: 'Pending',
      };

      const mappedUsers: User[] = usersRes.data.map(u => {
        const rolesRaw = u.roles || [];
        const nonPendingRoles = rolesRaw.filter(r => r !== 'PENDING');
        const isPending = rolesRaw.length === 0 || (rolesRaw.includes('PENDING') && nonPendingRoles.length === 0);
        const primaryRole: Role = nonPendingRoles.length > 0
          ? (roleNameMap[nonPendingRoles[0]] ?? null)
          : 'Pending';
        const allRoles: Role[] = nonPendingRoles.length === 0
          ? ['Pending']
          : nonPendingRoles.map(r => roleNameMap[r]).filter((r): r is Role => !!r);
        const isDeactivated = (u as any).deletedAt !== null;
        const displayName =
        u.firstName && u.lastName
          ? `${u.firstName} ${u.lastName}`
          : u.firstName || u.lastName || u.email || u.microsoftId;
        return {
          id: String(u.id),
          name: displayName,
          email: u.email ? u.email : u.microsoftId,
          role: primaryRole,
          status: isDeactivated ? 'Deactivated' : (isPending ? 'Pending' : 'Active'),
          office: u.office?.name ?? 'Unassigned',
          officeId: u.office?.id ?? null,
          allRoles,
        } as User;
      });

      setUsers(mappedUsers);
      setOffices(officesRes.data);
      setUserTypes(typesRes.data.map(t => ({ id: t.id, name: t.name })));
      const assignable = typesRes.data
        .map(t => roleNameMap[t.name])
        .filter((r): r is Exclude<Role, null> => !!r && r !== 'Pending');
      setRoleOptions(assignable);
      setCurrentUser(meRes);
      const roles = (meRes.userTypes || []).map(r => r.name) as UserTypeName[];
      setInternalAvailableRoles(roles);
      const firstNonPending = roles.find(r => r !== 'PENDING');
      if (!props.selectedRole && firstNonPending) setInternalUserType(firstNonPending);
    } catch (e) {
      console.error('Failed to fetch all data', e);
    }
  }, [apiClient, props.selectedRole]);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  const pendingUsers = users.filter(u => u.status === 'Pending');
  const assignedUsers = users.filter(u => u.status !== 'Pending');

  const handleOfficeAssign = async (user: User, newOfficeIdStr: string) => {
    if (!apiClient) return;
    const newOfficeId = parseInt(newOfficeIdStr, 10);
    try {
      await apiClient.updateUserOffice(user.id, newOfficeId);
      const officeName = offices.find(o => o.id === newOfficeId)?.name ?? 'Unassigned';
      setSnackbar({ open: true, message: `Assigned ${user.name} to ${officeName}`, severity: 'success' });
      await fetchAll();
    } catch (e) {
      console.error('Failed to update user office', e);
      setSnackbar({ open: true, message: 'Failed to assign office', severity: 'error' });
    }
  };

  const handleEditRoleClick = (user: User) => {
    setSelectedUser(user);
    const nonPending = (user.allRoles && user.allRoles.length > 0 ? user.allRoles : (user.role ? [user.role] : []))
      .filter((r): r is Exclude<Role, null> => !!r && r !== 'Pending');
    setSelectedRoles(nonPending);
    setRoleDialogOpen(true);
  };

  const handleRoleSubmit = async () => {
    if (!apiClient) return;
    if (selectedUser) {
      try {
        const toEnum = (r: Exclude<Role, null>): string => r === 'Packer' ? 'PACKER' : r === 'Procurer' ? 'PROCURER' : r === 'User Manager' ? 'USER_MANAGER' : 'PENDING';
        const currentRoles = (selectedUser.allRoles && selectedUser.allRoles.length > 0 ? selectedUser.allRoles : (selectedUser.role ? [selectedUser.role] : []))
          .filter((r): r is Exclude<Role, null> => !!r && r !== 'Pending');
        const currentRoleIds = currentRoles
          .map(r => userTypes.find(t => t.name === toEnum(r))?.id)
          .filter((id): id is number => typeof id === 'number');
        const selectedIds = selectedRoles
          .map(r => userTypes.find(t => t.name === toEnum(r))?.id)
          .filter((id): id is number => typeof id === 'number');
        const addRoleIds = selectedIds.filter(id => !currentRoleIds.includes(id));
        const removeRoleIds = currentRoleIds.filter(id => !selectedIds.includes(id));
        await apiClient.updateUserRoles(selectedUser.id, { addRoleIds, removeRoleIds });

        setSnackbar({ open: true, message: `Updated roles for ${selectedUser.name}`, severity: 'success' });
        await fetchAll();
      } catch (e) {
        console.error('Failed to update user roles', e);
        setSnackbar({ open: true, message: 'Failed to update user roles', severity: 'error' });
      } finally {
        setRoleDialogOpen(false);
        setSelectedUser(null);
      }
    }
  };

  const handlePendingRoleAssign = (userId: string, newRoles: Array<Exclude<Role, null>>) => {
    if (!apiClient) return;
    if (newRoles && newRoles.length > 0) {
      (async () => {
        try {
          const toEnum = (r: Exclude<Role, null>): string => r === 'Packer' ? 'PACKER' : r === 'Procurer' ? 'PROCURER' : 'USER_MANAGER';
          const addRoleIds = newRoles
            .map(r => userTypes.find(t => t.name === toEnum(r))?.id)
            .filter((id): id is number => typeof id === 'number');
          await apiClient.updateUserRoles(userId, { addRoleIds });
          // data will be refreshed by fetchAll below
          setSnackbar({ open: true, message: `Approved and assigned roles to the user.`, severity: 'success' });
          await fetchAll();
        } catch (e) {
          console.error('Failed to approve and assign role', e);
          setSnackbar({ open: true, message: 'Failed to assign role', severity: 'error' });
        }
      })();
    }
  };

  const handlePendingRoleConfirm = (userId: string) => {
    const roles = pendingSelections[userId] || [];
    if (roles.length === 0) return;
    handlePendingRoleAssign(userId, roles);
  };

  const handleToggleStatus = async (user: User) => {
    if (!apiClient) return;
    try {
      if (user.status === 'Active' || user.status === 'Pending') {
        await apiClient.deactivateUser(user.id);
        await fetchAll();
        setSnackbar({ open: true, message: `${user.name} has been deactivated.`, severity: 'warning' });
        // If user deactivated themselves, refresh the page to update their session
        if (currentUser && user.id === currentUser.id.toString()) {
          window.location.reload();
        }
      } else if (user.status === 'Deactivated') {
        await apiClient.reactivateUser(user.id);
        await fetchAll();
        setSnackbar({ open: true, message: `${user.name} has been reactivated.`, severity: 'success' });
      }
    } catch (e) {
      console.error('Failed to toggle user status', e);
      setSnackbar({ open: true, message: 'Failed to update user status', severity: 'error' });
    }
  };

  const getRoleIcon = (role: Role) => {
    switch(role){
      case 'Packer': return <InventoryIcon fontSize="small" />;
      case 'Procurer': return <ShippingIcon fontSize="small" />;
      case 'User Manager': return <SecurityIcon fontSize="small" />;
      default: return undefined;
    }
  };

  return (
    <DashboardLayout
      userType={userType}
      setUserType={(role) => {
        if (props.onRoleChange) props.onRoleChange(role);
        else setInternalUserType(role);
      }}
      activeTab={activeTab}
      setActiveTab={setActiveTab}
      pendingTaskCount={0}
      lowStockCount={0}
      onCreateClick={() => {}}
      availableRoles={availableRoles}
      customNavItems={[
        { label: `Pending Approvals (${pendingUsers.length})`, value: 'pending' },
        { label: 'All Assigned Users', value: 'assigned' },
        { label: 'Office Assignment', value: 'offices' },
      ]}
      customActive={tabValue === 0 ? 'pending' : tabValue === 1 ? 'assigned' : 'offices'}
      onCustomNavClick={(val: any) => setTabValue(val === 'pending' ? 0 : val === 'assigned' ? 1 : 2)}
    >
      <Container sx={{ mt: 0 }}>

        {tabValue === 0 && (
          <Paper sx={{ p: 0, overflow: 'hidden' }}>
            {pendingUsers.length === 0 ? (
              <Box p={4} textAlign="center">
                <CheckIcon color="success" sx={{ fontSize: 50, mb: 1 }} />
                <Typography variant="h6">No pending requests at this time.</Typography>
              </Box>
            ) : (
              <TableContainer>
                <Table>
                  <TableHead sx={{ bgcolor: 'white' }}>
                    <TableRow>
                      <TableCell>Name</TableCell>
                      <TableCell>Email</TableCell>
                      <TableCell>Status</TableCell>
                      <TableCell>Assign Role & Approve</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {pendingUsers.map(user => (
                      <TableRow key={user.id} hover>
                        <TableCell><Stack direction="row" alignItems="center" spacing={2}><Avatar sx={{ bgcolor: ACCENT_WARNING_RED, color: 'white' }}>{user.name[0]}</Avatar>{user.name}</Stack></TableCell>
                        <TableCell>{user.email}</TableCell>
                        <TableCell><Chip label="Pending" size="small" variant="outlined" sx={{ color: ACCENT_WARNING_RED, borderColor: ACCENT_WARNING_RED }} /></TableCell>
                        <TableCell>
                          <Stack direction="row" spacing={1} alignItems="center">
                            <FormControl size="small" sx={{ minWidth: 220 }}>
                              <InputLabel>Select Role(s)</InputLabel>
                              <Select<string[]>
                                multiple
                                value={(pendingSelections[user.id] as unknown as string[]) || []}
                                onChange={e => {
                                  const vals = (e.target.value as string[]) || [];
                                  setPendingSelections(prev => ({ ...prev, [user.id]: vals as Array<Exclude<Role, null>> }));
                                }}
                                disabled={roleOptions.length === 0}
                              >
                                {roleOptions.map(r => (
                                  <MenuItem key={r} value={r as string}>{r}</MenuItem>
                                ))}
                              </Select>
                            </FormControl>
                            <Button variant="contained" size="small" onClick={() => handlePendingRoleConfirm(user.id)} disabled={!pendingSelections[user.id] || pendingSelections[user.id].length === 0} sx={{ bgcolor: PRIMARY_ACTION_GREEN }}>
                              Confirm
                            </Button>
                          </Stack>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            )}
          </Paper>
        )}

        {tabValue === 1 && (
          <Paper sx={{ p: 0, overflow: 'hidden' }}>
            <TableContainer>
              <Table>
                <TableHead sx={{ bgcolor: 'white' }}>
                  <TableRow>
                    <TableCell>Name</TableCell>
                    <TableCell>Role</TableCell>
                    <TableCell>Office</TableCell>
                    <TableCell>Status</TableCell>
                    <TableCell align="right">Actions</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {assignedUsers.map(user => (
                    <TableRow key={user.id} hover>
                      <TableCell>
                        <Stack direction="row" alignItems="center" spacing={2}>
                          <Avatar sx={{ bgcolor: PRIMARY_ACTION_GREEN, color: 'white' }}>{user.name[0]}</Avatar>
                          <Box>{user.name}<br/><Typography variant="caption" color="text.secondary">{user.email}</Typography></Box>
                        </Stack>
                      </TableCell>
                      <TableCell>
                        <Stack direction="row" spacing={1} flexWrap="wrap">
                          {(user.allRoles && user.allRoles.length > 0 ? user.allRoles : [user.role]).filter(Boolean).map((r) => (
                            <Chip key={`${user.id}-${r}`}
                              icon={getRoleIcon(r as Role)}
                              label={r}
                              size="small"
                              variant="outlined"
                              sx={{ color: PRIMARY_ACTION_GREEN, borderColor: PRIMARY_ACTION_GREEN }}
                            />
                          ))}
                        </Stack>
                      </TableCell>
                      <TableCell>{user.office}</TableCell>
                      <TableCell><Chip label={user.status} size="small" variant="filled" sx={user.status === 'Deactivated' ? { bgcolor: ACCENT_WARNING_RED, color: 'white' } : {}} /></TableCell>
                      <TableCell align="right">
                        <IconButton size="small" sx={{ color: PRIMARY_ACTION_GREEN }} onClick={() => handleEditRoleClick(user)} disabled={false}>
                          <EditIcon />
                        </IconButton>
                        <Button size="small" sx={{ ml: 1, textTransform: 'none', color: user.status === 'Active' ? ACCENT_WARNING_RED : PRIMARY_ACTION_GREEN }} variant="outlined" onClick={() => handleToggleStatus(user)} startIcon={user.status === 'Active' ? <BlockIcon /> : <CheckIcon />} disabled={false}>{user.status === 'Active' ? 'Deactivate' : 'Reactivate'}</Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          </Paper>
        )}

        {tabValue === 2 && (
          <Paper sx={{ p: 0, overflow: 'hidden' }}>
            <TableContainer>
              <Table>
                <TableHead sx={{ bgcolor: 'white' }}>
                  <TableRow>
                    <TableCell>Name</TableCell>
                    <TableCell>Email</TableCell>
                    <TableCell>Current Office</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {users.map(user => (
                    <TableRow key={`office-${user.id}`} hover>
                      <TableCell>
                        <Stack direction="row" alignItems="center" spacing={2}>
                          <Avatar sx={{ bgcolor: PRIMARY_ACTION_GREEN, color: 'white' }}>{user.name[0]}</Avatar>
                          <Box>{user.name}</Box>
                        </Stack>
                      </TableCell>
                      <TableCell>{user.email}</TableCell>
                      <TableCell>
                        <FormControl size="small" sx={{ minWidth: 220 }}>
                          <InputLabel>Office</InputLabel>
                          <Select<string>
                            value={user.officeId != null ? String(user.officeId) : ''}
                            label="Office"
                            onChange={(e) => handleOfficeAssign(user, e.target.value)}
                            disabled={offices.length === 0 || user.status === 'Pending'}
                          >
                            <MenuItem value=""><em>Unassigned</em></MenuItem>
                            {offices.map(o => (
                              <MenuItem key={`office-${o.id}`} value={String(o.id)}>{o.name}</MenuItem>
                            ))}
                          </Select>
                        </FormControl>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          </Paper>
        )}
      </Container>

      <Dialog open={roleDialogOpen} onClose={() => setRoleDialogOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle>{selectedUser ? 'Edit User Roles' : 'Assign Roles'}</DialogTitle>
        <DialogContent>
          <FormControl fullWidth>
            <InputLabel>Roles</InputLabel>
            <Select<string[]>
              multiple
              value={(selectedRoles as unknown as string[]) || []}
              onChange={e => {
                const vals = (e.target.value as unknown) as string[];
                setSelectedRoles((vals || []) as Array<Exclude<Role, null>>);
              }}
              disabled={roleOptions.length === 0}
            >
              {roleOptions.map(r => (
                <MenuItem key={`dlg-${r}`} value={r as string}>{r}</MenuItem>
              ))}
            </Select>
          </FormControl>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setRoleDialogOpen(false)}>Cancel</Button>
          <Button onClick={handleRoleSubmit} variant="contained" sx={{ bgcolor: PRIMARY_ACTION_GREEN }}>Save Changes</Button>
        </DialogActions>
      </Dialog>

      <Snackbar open={snackbar.open} autoHideDuration={4000} onClose={() => setSnackbar({ ...snackbar, open: false })} anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}>
        <Alert onClose={() => setSnackbar({ ...snackbar, open: false })} severity={snackbar.severity} sx={{ width: '100%' }} variant="filled">{snackbar.message}</Alert>
      </Snackbar>
    </DashboardLayout>
  );
}
