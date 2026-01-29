import { useCallback, useEffect, useState } from 'react';
import { Container, Paper, Button, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Chip, IconButton, Dialog, DialogTitle, DialogContent, DialogActions, FormControl, InputLabel, Select, MenuItem, Stack, Box, Snackbar, Alert, Avatar, Typography, Skeleton } from '@mui/material';
import { Edit as EditIcon, Block as BlockIcon, CheckCircle as CheckIcon, Inventory as InventoryIcon, LocalShipping as ShippingIcon, Security as SecurityIcon } from '@mui/icons-material';
import { useApi } from '../../contexts';
import { Checkbox, ListItemText } from '@mui/material';

const ACCENT_WARNING_RED = '#EF4444';
const PRIMARY_ACTION_GREEN = '#10B981';

type Role = "Packer" | "Procurer" | "User Manager" | "Pending" | null;
type Status = "Pending" | "Active" | "Deactivated";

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

interface UserManagerContentProps {
  activeTab: "pending" | "assigned" ;
}

export default function UserManagerContent({
  activeTab,
}: UserManagerContentProps) {
  const { apiClient } = useApi();
  const [users, setUsers] = useState<User[]>(INITIAL_USERS);
  const [roleOptions, setRoleOptions] = useState<Array<Exclude<Role, null>>>(
    []
  );
  const [offices, setOffices] = useState<Array<{ id: number; name: string }>>(
    []
  );
  const [userTypes, setUserTypes] = useState<
    Array<{ id: number; name: string }>
  >([]);
  const [selectedUser, setSelectedUser] = useState<User | null>(null);
  const [roleDialogOpen, setRoleDialogOpen] = useState(false);

  const [selectedRoles, setSelectedRoles] = useState<Array<Exclude<Role, null>>>([]);
  const [snackbar, setSnackbar] = useState<{
    open: boolean;
    message: string;
    severity: "success" | "info" | "error" | "warning";
  }>({ open: false, message: "", severity: "info" });
  const [pendingSelections, setPendingSelections] = useState<
    Record<string, Array<Exclude<Role, null>>>
  >({});
  const [isLoading, setIsLoading] = useState(true);

  const fetchAll = useCallback(async (showLoading = true) => {
    if (!apiClient) return;
    if (showLoading) setIsLoading(true);
    try {
      const [usersRes, officesRes, typesRes] = await Promise.all([
        apiClient.getUsers(),
        apiClient.getAllOffices(),
        apiClient.getUserTypes(),
      ]);

      const roleNameMap: Record<string, Role> = {
        PACKER: "Packer",
        PROCURER: "Procurer",
        USER_MANAGER: "User Manager",
        PENDING: "Pending",
      };

      const mappedUsers: User[] = usersRes.data.map((u) => {
        const rolesRaw = u.roles || [];
        const nonPendingRoles = rolesRaw.filter((r) => r !== "PENDING");
        const isPending =
          rolesRaw.length === 0 ||
          (rolesRaw.includes("PENDING") && nonPendingRoles.length === 0);
        const isDeactivated = u.deletedAt !== null;
        const primaryRole: Role =
          nonPendingRoles.length > 0
            ? roleNameMap[nonPendingRoles[0]] ?? null
            : "Pending";
        const allRoles: Role[] =
          nonPendingRoles.length === 0
            ? ["Pending"]
            : nonPendingRoles
                .map((r) => roleNameMap[r])
                .filter((r): r is Role => !!r);
        const displayName =
          u.firstName && u.lastName
            ? `${u.firstName} ${u.lastName}`
            : u.firstName || u.lastName || u.email || u.microsoftId;
        return {
          id: String(u.id),
          name: displayName,
          email: u.email || u.microsoftId,
          role: primaryRole,
          status: isDeactivated ? 'Deactivated' : (isPending ? 'Pending' : 'Active'),
          office: u.office?.name ?? 'Unassigned',
          officeId: u.office?.id ?? null,
          allRoles,
        } as User;
      });

      setUsers(mappedUsers);
      setOffices(officesRes.data);
      setUserTypes(typesRes.data.map((t) => ({ id: t.id, name: t.name })));
      const assignable = typesRes.data
        .map((t) => roleNameMap[t.name])
        .filter((r): r is Exclude<Role, null> => !!r && r !== "Pending");
      setRoleOptions(assignable);
    } catch (e) {
      console.error("Failed to fetch all data", e);
    } finally {
      setIsLoading(false);
    }
  }, [apiClient]);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  const pendingUsers = users.filter((u) => u.status === "Pending");
  const assignedUsers = users.filter((u) => u.status !== "Pending");

  const handleOfficeAssign = async (user: User, newOfficeIdStr: string) => {
    if (!apiClient) return;
    const newOfficeId = parseInt(newOfficeIdStr, 10);
    try {
      await apiClient.updateUserOffice(user.id, newOfficeId);
      const officeName =
        offices.find((o) => o.id === newOfficeId)?.name ?? "Unassigned";
      setSnackbar({
        open: true,
        message: `Assigned ${user.name} to ${officeName}`,
        severity: "success",
      });
      await fetchAll(false);
    } catch (e) {
      console.error("Failed to update user office", e);
      setSnackbar({
        open: true,
        message: "Failed to assign office",
        severity: "error",
      });
    }
  };

  const handleEditRoleClick = (user: User) => {
    setSelectedUser(user);
    const nonPending = (
      user.allRoles && user.allRoles.length > 0
        ? user.allRoles
        : user.role
        ? [user.role]
        : []
    ).filter((r): r is Exclude<Role, null> => !!r && r !== "Pending");
    setSelectedRoles(nonPending);
    setRoleDialogOpen(true);
  };

  const handleRoleSubmit = async () => {
    if (!apiClient) return;
    if (selectedUser) {
      try {
        const toEnum = (r: Exclude<Role, null>): string =>
          r === "Packer"
            ? "PACKER"
            : r === "Procurer"
            ? "PROCURER"
            : r === "User Manager"
            ? "USER_MANAGER"
            : "PENDING";
        const currentRoles = (
          selectedUser.allRoles && selectedUser.allRoles.length > 0
            ? selectedUser.allRoles
            : selectedUser.role
            ? [selectedUser.role]
            : []
        ).filter((r): r is Exclude<Role, null> => !!r && r !== "Pending");
        const currentRoleIds = currentRoles
          .map((r) => userTypes.find((t) => t.name === toEnum(r))?.id)
          .filter((id): id is number => typeof id === "number");
        const selectedIds = selectedRoles
          .map((r) => userTypes.find((t) => t.name === toEnum(r))?.id)
          .filter((id): id is number => typeof id === "number");
        const addRoleIds = selectedIds.filter(
          (id) => !currentRoleIds.includes(id)
        );
        const removeRoleIds = currentRoleIds.filter(
          (id) => !selectedIds.includes(id)
        );
        await apiClient.updateUserRoles(selectedUser.id, {
          addRoleIds,
          removeRoleIds,
        });
        setRoleDialogOpen(false);
        setSnackbar({
          open: true,
          message: `Updated roles for ${selectedUser.name}`,
          severity: "success",
        });
        await fetchAll(false);
      } catch (e) {
        console.error("Failed to update user roles", e);
        setSnackbar({
          open: true,
          message: "Failed to update roles",
          severity: "error",
        });
      }
    }
  };

  const handlePendingRoleAssign = async (
    userId: string,
    roles: Array<Exclude<Role, null>>
  ) => {
    if (!apiClient) return;
    if (roles.length === 0) return;
    try {
      const toEnum = (r: Exclude<Role, null>): string =>
        r === "Packer"
          ? "PACKER"
          : r === "Procurer"
          ? "PROCURER"
          : r === "User Manager"
          ? "USER_MANAGER"
          : "PENDING";
      const addRoleIds = roles
        .map((r) => userTypes.find((t) => t.name === toEnum(r))?.id)
        .filter((id): id is number => typeof id === "number");
      await apiClient.updateUserRoles(userId, { addRoleIds });
      setSnackbar({
        open: true,
        message: `Approved user with role(s): ${roles.join(", ")}`,
        severity: "success",
      });
      await fetchAll(false);
    } catch (e) {
      console.error("Failed to assign pending user roles", e);
      setSnackbar({
        open: true,
        message: "Failed to approve user",
        severity: "error",
      });
    }
  };

  const handlePendingRoleConfirm = (userId: string) => {
    const roles = pendingSelections[userId];
    if (roles && roles.length > 0) {
      handlePendingRoleAssign(userId, roles);
    }
  };

  const handleToggleStatus = async (user: User) => {
    if (!apiClient) return;
    try {
      if (user.status === 'Active' || user.status === 'Pending') {
        await apiClient.deactivateUser(user.id);
        await fetchAll(false);
        setSnackbar({ open: true, message: `${user.name} has been deactivated.`, severity: 'warning' });
      } else if (user.status === 'Deactivated') {
        await apiClient.reactivateUser(user.id);
        await fetchAll(false);
        setSnackbar({ open: true, message: `${user.name} has been reactivated.`, severity: 'success' });
      }
    } catch (error) {
      console.error('Failed to toggle status', error);
      setSnackbar({ open: true, message: 'Status toggle failed', severity: 'error' });
    }
  };

  const getRoleIcon = (role: Role) => {
    switch (role) {
      case "Packer":
        return <InventoryIcon fontSize="small" />;
      case "Procurer":
        return <ShippingIcon fontSize="small" />;
      case "User Manager":
        return <SecurityIcon fontSize="small" />;
      default:
        return undefined;
    }
  };

  return (
    <>
      <Container sx={{ mt: 0 }}>
        {activeTab === "pending" && (
  <Paper sx={{ p: 0, overflow: "hidden" }}>
    {isLoading ? (
      <TableContainer>
        <Table>
          <TableHead sx={{ bgcolor: "white" }}>
            <TableRow>
              <TableCell>Name</TableCell>
              <TableCell>Email</TableCell>
              <TableCell>Status</TableCell>
              <TableCell>Role(s)</TableCell>
              <TableCell>Office</TableCell>
              <TableCell>Actions</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {[...Array(3)].map((_, index) => (
              <TableRow key={`pending-skeleton-${index}`}>
                <TableCell>
                  <Stack direction="row" alignItems="center" spacing={2}>
                    <Skeleton variant="circular" width={40} height={40} />
                    <Skeleton variant="text" width={120} />
                  </Stack>
                </TableCell>
                <TableCell>
                  <Skeleton variant="text" width={180} />
                </TableCell>
                <TableCell>
                  <Skeleton variant="rounded" width={60} height={24} />
                </TableCell>
                <TableCell>
                  <Skeleton variant="rounded" width={150} height={40} />
                </TableCell>
                <TableCell>
                  <Skeleton variant="rounded" width={150} height={40} />
                </TableCell>
                <TableCell>
                  <Skeleton variant="rounded" width={80} height={32} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
    ) : pendingUsers.length === 0 ? (
      <Box p={4} textAlign="center">
        <CheckIcon color="success" sx={{ fontSize: 50, mb: 1 }} />
        <Typography variant="h6">No pending requests at this time.</Typography>
      </Box>
    ) : (
      <TableContainer>
        <Table>
          <TableHead sx={{ bgcolor: "white" }}>
            <TableRow>
              <TableCell>Name</TableCell>
              <TableCell>Email</TableCell>
              <TableCell>Status</TableCell>
              <TableCell>Role(s)</TableCell>
              <TableCell>Office</TableCell>
              <TableCell>Actions</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {pendingUsers.map((user) => (
              <TableRow key={user.id} hover>
                <TableCell>
                  <Stack direction="row" alignItems="center" spacing={2}>
                    <Avatar sx={{ bgcolor: ACCENT_WARNING_RED, color: "white" }}>
                      {user.name[0]}
                    </Avatar>
                    {user.name}
                  </Stack>
                </TableCell>
                <TableCell>{user.email}</TableCell>
                <TableCell>
                  <Chip
                    label="Pending"
                    size="small"
                    variant="outlined"
                    sx={{ color: ACCENT_WARNING_RED, borderColor: ACCENT_WARNING_RED }}
                  />
                </TableCell>
                {/* Role Selector */}
                <TableCell>
                  <FormControl size="small" sx={{ minWidth: 150 }}>
                    <InputLabel id = "pending-role-label">Role(s)</InputLabel>
                    <Select<string[]>
                      labelId="pending-role-label" 
                      label="Role(s)"
                      multiple
                      value={(pendingSelections[user.id] as string[]) || []}
                      onChange={(e) => {
                        const vals = e.target.value as string[];
                        setPendingSelections((prev) => ({
                          ...prev,
                          [user.id]: vals as Array<Exclude<Role, null>>,
                        }));
                      }}
                      renderValue={(selected) => selected.join(", ")}
                    >
                      {roleOptions.map((r) => (
                        <MenuItem key={r} value={r}>
                          <Checkbox
                            checked={pendingSelections[user.id]?.includes(r) ?? false}
                          />
                          <ListItemText primary={r} />
                        </MenuItem>
                      ))}
                    </Select>
                  </FormControl>
                </TableCell>
                {/* Office Selector */}
                <TableCell>
                  <FormControl size="small" sx={{ minWidth: 150 }}>
                    <InputLabel id="pending-office-label">Office</InputLabel>
                    <Select
                      labelId="pending-office-label"
                      label="Office"
                      value={user.officeId != null ? String(user.officeId) : ""}
                      onChange={(e) => handleOfficeAssign(user, e.target.value)}
                      disabled={offices.length === 0}
                    >
                      <MenuItem value="">
                        <em>Unassigned</em>
                      </MenuItem>
                      {offices.map((o) => (
                        <MenuItem key={o.id} value={String(o.id)}>
                          {o.name}
                        </MenuItem>
                      ))}
                    </Select>
                  </FormControl>
                </TableCell>
                <TableCell>
                  {(() => {
                  const hasRoles = pendingSelections[user.id] && pendingSelections[user.id].length > 0;
                  const hasOffice = user.officeId !== null && user.officeId !== undefined;
                  const isReady = hasRoles && hasOffice;

                  return(
                  <Button
                    variant="contained"
                    size="small"
                    onClick={() => handlePendingRoleConfirm(user.id)}
                    disabled={!isReady}
                    sx={{ 
                      bgcolor: isReady ? PRIMARY_ACTION_GREEN : 'grey.300',
                      '&.Mui-disabled': {
                      bgcolor: 'grey.200',
                      color: 'grey.500'
                    },
                  '&:hover': {
                    bgcolor: isReady ? '#059669' : 'grey.400',
                  }
                }}
                >
                    Confirm
                  </Button>
              );
              })()}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
    )}
  </Paper>
)}


        {activeTab === "assigned" && (
          <Paper sx={{ p: 0, overflow: "hidden" }}>
            <TableContainer>
              <Table>
                <TableHead sx={{ bgcolor: "white" }}>
                  <TableRow>
                    <TableCell>Name</TableCell>
                    <TableCell>Role</TableCell>
                    <TableCell>Office</TableCell>
                    <TableCell>Status</TableCell>
                    <TableCell align="right">Actions</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {isLoading ? (
                    [...Array(5)].map((_, index) => (
                      <TableRow key={`skeleton-${index}`}>
                        <TableCell>
                          <Stack direction="row" alignItems="center" spacing={2}>
                            <Skeleton variant="circular" width={40} height={40} />
                            <Box>
                              <Skeleton variant="text" width={120} height={24} />
                              <Skeleton variant="text" width={160} height={16} />
                            </Box>
                          </Stack>
                        </TableCell>
                        <TableCell>
                          <Skeleton variant="rounded" width={80} height={28} />
                        </TableCell>
                        <TableCell>
                          <Skeleton variant="text" width={100} />
                        </TableCell>
                        <TableCell>
                          <Skeleton variant="rounded" width={60} height={24} />
                        </TableCell>
                        <TableCell align="right">
                          <Stack direction="row" spacing={1} justifyContent="flex-end">
                            <Skeleton variant="circular" width={32} height={32} />
                            <Skeleton variant="rounded" width={100} height={32} />
                          </Stack>
                        </TableCell>
                      </TableRow>
                    ))
                  ) : assignedUsers.map((user) => (
                    <TableRow key={user.id} hover>
                      <TableCell>
                        <Stack direction="row" alignItems="center" spacing={2}>
                          <Avatar
                            sx={{
                              bgcolor: PRIMARY_ACTION_GREEN,
                              color: "white",
                            }}
                          >
                            {user.name[0]}
                          </Avatar>
                          <Box>
                            {user.name}
                            <br />
                            <Typography
                              variant="caption"
                              color="text.secondary"
                            >
                              {user.email}
                            </Typography>
                          </Box>
                        </Stack>
                      </TableCell>
                      <TableCell>
                        <Stack
                          direction="row"
                          spacing={0.5}
                          alignItems="flex-start"
                        >
                          {(user.allRoles && user.allRoles.length > 0
                            ? user.allRoles
                            : [user.role]
                          )
                            .filter(Boolean)
                            .map((r) => (
                              <Chip
                                key={`${user.id}-${r}`}
                                icon={getRoleIcon(r as Role)}
                                label={r}
                                size="small"
                                variant="outlined"
                                sx={{
                                  color: PRIMARY_ACTION_GREEN,
                                  borderColor: PRIMARY_ACTION_GREEN,
                                  height: 28,
                                }}
                              />
                            ))}
                        </Stack>
                      </TableCell>
                      <TableCell>{user.office}</TableCell>
                      <TableCell>
                        <Chip
                          label={user.status}
                          size="small"
                          variant="filled"
                          sx={
                            user.status === "Deactivated"
                              ? { bgcolor: ACCENT_WARNING_RED, color: "white" }
                              : {}
                          }
                        />
                      </TableCell>
                      <TableCell align="right">
                        <IconButton
                          size="small"
                          sx={{ color: PRIMARY_ACTION_GREEN }}
                          onClick={() => handleEditRoleClick(user)}
                          disabled={false}
                        >
                          <EditIcon />
                        </IconButton>
                        <Button
                          size="small"
                          sx={{
                            ml: 1,
                            textTransform: "none",
                            color:
                              user.status === "Active"
                                ? ACCENT_WARNING_RED
                                : PRIMARY_ACTION_GREEN,
                          }}
                          variant="outlined"
                          onClick={() => handleToggleStatus(user)}
                          startIcon={
                            user.status === "Active" ? (
                              <BlockIcon />
                            ) : (
                              <CheckIcon />
                            )
                          }
                          disabled={false}
                        >
                          {user.status === "Active"
                            ? "Deactivate"
                            : "Reactivate"}
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          </Paper>
        )}
      </Container>

      <Dialog
        open={roleDialogOpen}
        onClose={() => setRoleDialogOpen(false)}
        maxWidth="xs"
        fullWidth
      >
        <DialogTitle>
          {selectedUser ? "Edit User Roles" : "Assign Roles"}
        </DialogTitle>
        <DialogContent>
          <FormControl fullWidth sx={{ mt: 1 }}>
            <InputLabel id="edit-roles-label">Roles</InputLabel>
            <Select<string[]>
              labelId="edit-roles-label"
              label="Roles"
              multiple
              value={(selectedRoles as unknown as string[]) || []}
              onChange={e => {
                const vals = (e.target.value as unknown) as string[];
                setSelectedRoles(vals as Array<Exclude<Role, null>>);
              }}
              renderValue={(selected) => selected.join(', ')}
              MenuProps={{
                disableAutoFocusItem: true,
              }}
              disabled={roleOptions.length === 0}
            >
              {roleOptions.map(r => (
                <MenuItem key={`dlg-${r}`} value={r}>
                <Checkbox checked={selectedRoles.includes(r)} />
                <ListItemText primary={r} />
                </MenuItem>
              ))}
            </Select>
          </FormControl>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setRoleDialogOpen(false)}>Cancel</Button>
          <Button
            onClick={handleRoleSubmit}
            variant="contained"
            sx={{ bgcolor: PRIMARY_ACTION_GREEN }}
          >
            Save Changes
          </Button>
        </DialogActions>
      </Dialog>

      <Snackbar
        open={snackbar.open}
        autoHideDuration={4000}
        onClose={() => setSnackbar({ ...snackbar, open: false })}
        anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
      >
        <Alert
          onClose={() => setSnackbar({ ...snackbar, open: false })}
          severity={snackbar.severity}
          sx={{ width: "100%" }}
          variant="filled"
        >
          {snackbar.message}
        </Alert>
      </Snackbar>
    </>
  );
}
