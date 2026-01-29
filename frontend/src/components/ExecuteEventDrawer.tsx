import React, { useState, useEffect } from 'react';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Drawer,
  Box,
  Typography,
  Button,
  TextField,
  Stack,
  IconButton,
  Card,
  CardContent,
  Chip,
  Paper,
  useMediaQuery,
  useTheme,
  Alert, // Import Alert
} from '@mui/material';

import {
  ArrowBack,
  Add,
  Remove,
  Delete,
  CheckCircle, // Import CheckCircle for the success message
} from '@mui/icons-material';
import type {
  Task,
  Item,
  StockMovement,
  AuthMeResponse,
  MovementTypeName,
  ItemType,
  ItemTypeAttribute,
} from '../utils/types';

import type { DeliveryContent } from "../utils/types";

export type NewItemInput = Pick<
  Item,
  'name' | 'stockCount' | 'lowStockThreshold'
>;

type ExecuteDrawerMode =
  | 'TASK'
  | 'LOG_DELIVERY'
  | 'USE_ITEMS'
  | 'RETURN_ITEMS';

interface ExecuteEventDrawerProps {
  event: Task | null;
  inventory: Item[];
  open: boolean;
  onClose: () => void;
  onComplete: (id: number, log: StockMovement[]) => void;
  onReceiveItem: (id: number, quantity: number) => void;
  onConsumeItem: (id: number, quantity: number) => void;
  onCreateItem: (item: {
    name: string;
    itemTypeName: string;
    lowStockThreshold: number;
    initialStockCount: number;
    itemAttributes?: Array<{ itemTypeAttributeName: string; value: string }>;
    perishable: boolean;
  }) => void;
  mode?: ExecuteDrawerMode;
  onDeleteTask?: (taskId: number) => void;
  onUpdateTask?: (taskId: number, updates: { name?: string; description?: string }) => void;
  onUpdateStockMovement?: (movementId: number, updates: { quantity?: number; notes?: string; movementTypeName?: string }) => void;
  onDeleteStockMovement?: (movementId: number) => void;
  itemTypes: ItemType[];
  onLoadAttributes: (itemTypeId: number) => Promise<ItemTypeAttribute[]>;
  currentUser: AuthMeResponse;
  apiClient?: any;
}

export const ExecuteEventDrawer: React.FC<ExecuteEventDrawerProps> = ({
  event,
  inventory,
  open,
  onClose,
  onComplete,
  onReceiveItem,
  onConsumeItem,
  mode = 'TASK',
  onDeleteTask,
  onUpdateTask,
  onUpdateStockMovement,
  onDeleteStockMovement,
  apiClient,
}) => {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));

  const headerTitle =
    mode === 'LOG_DELIVERY'
      ? 'Log Delivery'
      : mode === 'USE_ITEMS'
      ? 'Use Items'
      : mode === 'RETURN_ITEMS'
      ? 'Return Items'
      : event?.name ?? 'Task';

  // State for tracking added/removed items (Changes Summary)
  const [stagedChanges, setStagedChanges] = useState<
    Record<number, { quantity: number; type: 'add' | 'remove' }>
    >({});

  // Check completion: Look for movements OR stock take records
  const isCompletedTask = 
    (event?.stockMovements && event.stockMovements.length > 0) ||
    ((event as any)?.stockTakes && (event as any).stockTakes.length > 0) ||
    (event as any)?.isCompleted === true;

  const [isEditingName, setIsEditingName] = useState(false);
  const [isEditingDescription, setIsEditingDescription] = useState(false);

  const [currentEventId, setCurrentEventId] = useState<number | null>(event?.id ?? null);

  const [editedName, setEditedName] = useState(event?.name ?? '');
  const [editedDescription, setEditedDescription] = useState(event?.description ?? '');

  const [deliveryContents, setDeliveryContents] = useState<DeliveryContent[]>([]);
  const [packedQuantities, setPackedQuantities] = useState<Record<number, number>>({});

  if (open && event && event.id !== currentEventId) {
    setCurrentEventId(event.id);
    setEditedName(event.name ?? '');
    setEditedDescription(event.description ?? '');
    // Clear staged changes when opening a new event
    if (stagedChanges && Object.keys(stagedChanges).length !== 0) {
      setStagedChanges({});
    }
  }

  const [editingMovementId, setEditingMovementId] = useState<number | null>(null);
  const [editingMovementQuantity, setEditingMovementQuantity] = useState<number>(1);
  const [editingMovementNotes, setEditingMovementNotes] = useState<string>('');
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  // Load delivery contents if this is a DELIVERY task
  useEffect(() => {
    if (open && event && apiClient) {
      const isDeliveryTask = event.type?.name === 'DELIVERY';
      if (isDeliveryTask) {
        (async () => {
          try {
            const contents = await apiClient.getDeliveryContents(event.id);
            setDeliveryContents(contents);

            const initialQuantities: Record<number, number> = {};
            contents.forEach((dc: DeliveryContent) => {
              initialQuantities[dc.id] = dc.packedQuantity ?? dc.plannedQuantity;
            });
            setPackedQuantities(initialQuantities);
          } catch (err) {
            console.error('Error loading delivery contents:', err);
          }
        })();
      }
    }
  }, [open, event, apiClient]);

  const handleCommit = () => {
    if (!event) return;
    const changes = Object.entries(stagedChanges);

    if (changes.length === 0) {
      onClose();
      return;
    }

    const transactions: StockMovement[] = [];
    const nowIso = new Date().toISOString();

    changes.forEach(([itemIdStr, change]) => {
      const itemId = parseInt(itemIdStr);
      const item = inventory.find(i => i.id === itemId);

      if (!item) return;

      const hasExistingMovements = item.stockMovements && item.stockMovements.length > 0;
      const movementTypeName: MovementTypeName =
        change.type === 'add'
          ? (hasExistingMovements ? 'REPLENISHMENT' : 'NEW_ITEM')
          : 'WITHDRAWAL';

      const tx: StockMovement = {
        id: Date.now() + itemId,
        itemId: itemId,
        movementTypeId: 0,
        quantity: change.quantity,
        notes: null,
        userId: 0,
        officeId: item.officeId,
        taskId: event?.id ?? null,
        createdAt: nowIso,
        createdBy: 0,
        replacedById: null,
        deletedAt: null,
        deletedBy: null,
        item: {
          id: item.id,
          name: item.name,
          stockCount: item.stockCount,
        },
        movementType: {
          id: 0,
          name: movementTypeName,
        },
      };

      transactions.push(tx);

      if (change.type === 'add') {
        onReceiveItem(itemId, change.quantity);
      } else {
        onConsumeItem(itemId, change.quantity);
      }
    });

    onComplete(event.id, transactions);
    setStagedChanges({});
    setCurrentEventId(null);
    onClose();
  };

  const handleDeleteTask = () => {
    if (!event || !onDeleteTask) return;
    setShowDeleteConfirm(true);
  };

  const handleConfirmDelete = () => {
    if (!event || !onDeleteTask) return;
    onDeleteTask(event.id);
    setStagedChanges({});
    setCurrentEventId(null);
    setShowDeleteConfirm(false);
    onClose();
  };

  const handleCancelDelete = () => {
    setShowDeleteConfirm(false);
  };

  const handleSaveName = () => {
    if (!event || !onUpdateTask) return;
    if (editedName.trim() && editedName !== event.name) {
      onUpdateTask(event.id, { name: editedName.trim() });
    }
    setIsEditingName(false);
  };

  const handleSaveDescription = () => {
    if (!event || !onUpdateTask) return;
    if (editedDescription !== event.description) {
      onUpdateTask(event.id, { description: editedDescription.trim() || undefined });
    }
    setIsEditingDescription(false);
  };

  const handleEditExistingMovement = (movement: StockMovement) => {
    setEditingMovementId(movement.id);
    setEditingMovementQuantity(movement.quantity);
    setEditingMovementNotes(movement.notes || '');
  };

  const handleSaveMovementEdit = () => {
    if (!editingMovementId || !onUpdateStockMovement) return;

    const originalMovement = event?.stockMovements?.find(m => m.id === editingMovementId) as StockMovement | undefined;
    if (!originalMovement) return;

    if (editingMovementQuantity !== originalMovement.quantity ||
        editingMovementNotes !== (originalMovement.notes || '')) {
      onUpdateStockMovement(editingMovementId, {
        quantity: editingMovementQuantity,
        notes: editingMovementNotes || undefined,
      });
    }

    setEditingMovementId(null);
    setEditingMovementQuantity(1);
    setEditingMovementNotes('');
  };

  const handleCancelMovementEdit = () => {
    setEditingMovementId(null);
    setEditingMovementQuantity(1);
    setEditingMovementNotes('');
  };

  const handleDeleteExistingMovement = (movementId: number) => {
    if (!onDeleteStockMovement) return;

    const movement = event?.stockMovements?.find(m => m.id === movementId) as StockMovement | undefined;
    if (!movement) return;

    if (window.confirm(`Are you sure you want to delete this stock movement for "${movement.item?.name}"?`)) {
      onDeleteStockMovement(movementId);
    }
  };

  return (
    <Drawer
      anchor={isMobile ? 'bottom' : 'right'}
      open={open}
      onClose={onClose}
    >
      <Box
        sx={{
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          bgcolor: 'background.default',
        }}
      >
        <Box sx={{ p: 3, bgcolor: 'secondary.main', color: 'white' }}>
          <Stack direction="row" alignItems="center" spacing={1} mb={2}>
            <IconButton
              onClick={onClose}
              sx={{ color: 'white' }}
            >
              <ArrowBack />
            </IconButton>
            <Box flex={1}>
              {isEditingName && event ? (
                <TextField
                  fullWidth
                  size="small"
                  value={editedName}
                  onChange={(e) => setEditedName(e.target.value)}
                  onBlur={handleSaveName}
                  onKeyPress={(e) => {
                    if (e.key === 'Enter') {
                      handleSaveName();
                    }
                  }}
                  autoFocus
                  sx={{
                    bgcolor: 'rgba(255,255,255,0.1)',
                    borderRadius: 1,
                    input: { color: 'white', fontSize: '1.25rem', fontWeight: 500 },
                  }}
                />
              ) : (
                <Typography
                  variant="h6"
                  onClick={() => event && onUpdateTask && setIsEditingName(true)}
                  sx={{ cursor: onUpdateTask && event ? 'pointer' : 'default' }}
                >
                  {headerTitle}
                </Typography>
              )}
              {event?.startDate && (
                <Typography variant="caption" sx={{ opacity: 0.7 }}>
                  {new Date(event.startDate).toLocaleDateString('en-GB')}
                </Typography>
              )}
              {event?.description && !isEditingDescription && (
                <Typography
                  variant="body2"
                  sx={{ opacity: 0.85, mt: 0.5, cursor: onUpdateTask ? 'pointer' : 'default' }}
                  onClick={() => onUpdateTask && setIsEditingDescription(true)}
                >
                  {event.description}
                </Typography>
              )}
              {isEditingDescription && event && (
                <TextField
                  fullWidth
                  size="small"
                  multiline
                  value={editedDescription}
                  onChange={(e) => setEditedDescription(e.target.value)}
                  onBlur={handleSaveDescription}
                  autoFocus
                  sx={{
                    mt: 0.5,
                    bgcolor: 'rgba(255,255,255,0.1)',
                    borderRadius: 1,
                    '& textarea': { color: 'white', fontSize: '0.875rem' },
                  }}
                />
              )}
            </Box>
            {event && onDeleteTask && (
              <IconButton
                onClick={handleDeleteTask}
                sx={{ color: 'white' }}
                title="Delete Task"
              >
                <Delete />
              </IconButton>
            )}
          </Stack>
        </Box>

        <Box sx={{ flex: 1, overflowY: 'auto', p: 2 }}>
          {event && event.type?.name === 'DELIVERY' && deliveryContents.length > 0 && (
            <Box sx={{ mb: 3 }}>
              {/* ... Delivery Content Logic (Unchanged) ... */}
              <Typography variant="h6" gutterBottom>
                Delivery Items to Pack
              </Typography>
              <Paper sx={{ p: 2 }}>
                {deliveryContents.map((dc) => {
                  const currentPackedQty = packedQuantities[dc.id] ?? dc.packedQuantity ?? dc.plannedQuantity;
                  const hasDiscrepancy = dc.status === 'PACKED' && currentPackedQty !== dc.plannedQuantity;
                  
                  return (
                  <Card key={dc.id} sx={{ mb: 2, border: hasDiscrepancy ? '2px solid #ff9800' : 'none' }}>
                    <CardContent>
                      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <Box>
                          <Typography variant="subtitle1">{dc.item?.name}</Typography>
                          <Typography variant="body2" color="textSecondary">
                            Type: {dc.item?.itemType?.name}
                          </Typography>
                          <Typography variant="body2" color="textSecondary">
                            Stock Available: {dc.item?.stockCount}
                          </Typography>
                          {hasDiscrepancy && (
                            <Typography variant="caption" color="warning.main" fontWeight="bold">
                              ⚠️ Discrepancy: Planned {dc.plannedQuantity}, Packed {currentPackedQty}
                            </Typography>
                          )}
                        </Box>
                        <Box sx={{ display: 'flex', gap: 2, alignItems: 'center' }}>
                          <Box>
                            <Typography variant="caption" display="block">
                              Planned: {dc.plannedQuantity}
                            </Typography>
                            <Chip
                              label={dc.status}
                              color={dc.status === 'PACKED' ? 'success' : 'default'}
                              size="small"
                            />
                          </Box>
                          <TextField
                            label="Packed"
                            type="number"
                            size="small"
                            value={currentPackedQty}
                            onChange={(e) => {
                              const val = parseInt(e.target.value) || 0;
                              setPackedQuantities(prev => ({ ...prev, [dc.id]: val }));
                            }}
                            inputProps={{ min: 0 }}
                            sx={{ width: 100 }}
                            disabled={dc.status === 'PACKED'}
                            />
                        </Box>
                      </Box>
                    </CardContent>
                  </Card>
                  );
                })}
              </Paper>
            </Box>
          )}

          {isCompletedTask && (
            <Box sx={{ mb: 3 }}>
              <Typography variant="subtitle2" fontWeight={600} sx={{ mb: 1.5 }}>
                Existing Stock Movements
              </Typography>

              {/* [FIX] Show Alert if no movements exist for a completed Stock Take */}
              {(!event?.stockMovements || event.stockMovements.length === 0) && 
               event?.type?.name === 'STOCK_TAKING' ? (
                <Alert icon={<CheckCircle fontSize="inherit" />} severity="success">
                  No discrepancies found. Stock take was perfect.
                </Alert>
              ) : (
                <Stack spacing={2}>
                  {(event?.stockMovements as StockMovement[])
                    ?.filter(m => !(m as StockMovement).deletedAt)
                    .map(movement => {
                      const isEditing = editingMovementId === movement.id;
                      const isAdd =
                        movement.movementType?.name === 'REPLENISHMENT' ||
                        movement.movementType?.name === 'RETURN' ||
                        movement.movementType?.name === 'NEW_ITEM';

                      return (
                        <Card
                          key={movement.id}
                          sx={{
                            borderLeft: 4,
                            borderColor: isAdd ? 'success.main' : 'warning.main',
                            bgcolor: isEditing ? 'action.hover' : 'background.paper',
                          }}
                        >
                          <CardContent sx={{ p: 2, '&:last-child': { pb: 2 } }}>
                            <Stack direction="row" justifyContent="space-between" alignItems="flex-start">
                              <Box flex={1}>
                                <Typography variant="subtitle1">
                                  {movement.item?.name || 'Unknown Item'}
                                </Typography>
                                <Stack direction="row" spacing={1} alignItems="center" sx={{ mt: 0.5 }}>
                                  <Chip
                                    label={`${isAdd ? '+' : '-'}${movement.quantity}`}
                                    color={isAdd ? 'success' : 'warning'}
                                    size="small"
                                  />
                                  <Typography variant="caption" color="text.secondary">
                                    {new Date(movement.createdAt).toLocaleDateString('en-GB')}
                                  </Typography>
                                </Stack>
                                {movement.notes && !isEditing && (
                                  <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
                                    {movement.notes}
                                  </Typography>
                                )}
                              </Box>
                              {!isEditing && onUpdateStockMovement && onDeleteStockMovement && (
                                <Stack direction="row" spacing={0.5}>
                                  <IconButton
                                    size="small"
                                    onClick={() => handleEditExistingMovement(movement as StockMovement)}
                                    sx={{ color: 'primary.main' }}
                                    title="Edit movement"
                                  >
                                    <Add fontSize="small" />
                                  </IconButton>
                                  <IconButton
                                    size="small"
                                    onClick={() => handleDeleteExistingMovement(movement.id)}
                                    sx={{ color: 'error.main' }}
                                    title="Delete movement"
                                  >
                                    <Delete fontSize="small" />
                                  </IconButton>
                                </Stack>
                              )}
                            </Stack>

                            {isEditing && (
                              <Box sx={{ mt: 2, pt: 2, borderTop: 1, borderColor: 'divider' }}>
                                <Stack spacing={2}>
                                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                                    <Typography variant="body2" sx={{ minWidth: 80 }}>
                                      Quantity:
                                    </Typography>
                                    <Box sx={{ display: 'flex', alignItems: 'center', border: 1, borderColor: 'divider', borderRadius: 1 }}>
                                      <IconButton size="small" onClick={() => setEditingMovementQuantity(Math.max(1, editingMovementQuantity - 1))}>
                                        <Remove fontSize="small" />
                                      </IconButton>
                                      <Typography sx={{ width: 40, textAlign: 'center' }}>
                                        {editingMovementQuantity}
                                      </Typography>
                                      <IconButton size="small" onClick={() => setEditingMovementQuantity(editingMovementQuantity + 1)}>
                                        <Add fontSize="small" />
                                      </IconButton>
                                    </Box>
                                  </Box>
                                  <TextField
                                    size="small"
                                    label="Notes"
                                    multiline
                                    rows={2}
                                    value={editingMovementNotes}
                                    onChange={(e) => setEditingMovementNotes(e.target.value)}
                                    fullWidth
                                  />
                                  <Stack direction="row" spacing={1}>
                                    <Button variant="contained" size="small" onClick={handleSaveMovementEdit}>Save</Button>
                                    <Button variant="outlined" size="small" onClick={handleCancelMovementEdit}>Cancel</Button>
                                  </Stack>
                                </Stack>
                              </Box>
                            )}
                          </CardContent>
                        </Card>
                      );
                    })}
                </Stack>
              )}
              <Box sx={{ my: 3, borderTop: 1, borderColor: 'divider' }} />
            </Box>
          )}

        </Box>

        {/* ... Rest of file (Changes Summary / Delete Confirm) remains same ... */}
        <Box
          sx={{
            p: 3,
            borderTop: 1,
            borderColor: 'divider',
            bgcolor: 'background.paper',
          }}
        >
          <Stack spacing={2}>
            {Object.keys(stagedChanges).length > 0 ? (
              <Box sx={{ bgcolor: 'action.hover', p: 2, borderRadius: 1 }}>
                <Typography variant="subtitle2" gutterBottom>
                  Changes Summary:
                </Typography>
                {Object.entries(stagedChanges).map(([id, change]) => {
                  const item = inventory.find((i) => i.id === parseInt(id));
                  if (!item) return null;
                  return (
                    <Stack
                      key={id}
                      direction="row"
                      justifyContent="space-between"
                      alignItems="center"
                    >
                      <Typography variant="body2">{item.name}</Typography>
                      <Typography
                        variant="body2"
                        color={
                          change.type === 'add'
                            ? 'success.main'
                            : 'error.main'
                        }
                        fontWeight="bold"
                      >
                        {change.type === 'add' ? '+' : '-'}
                        {change.quantity}
                      </Typography>
                    </Stack>
                  );
                })}
              </Box>
            ) : (
              <Typography variant="body2" color="text.secondary" align="center">
                No new changes staged.
              </Typography>
            )}

            <Button
              fullWidth
              variant="contained"
              size="large"
              onClick={handleCommit}
              disabled={Object.keys(stagedChanges).length === 0 && !onUpdateTask}
            >
              {mode === 'LOG_DELIVERY'
                ? 'Complete Delivery Log'
                : mode === 'RETURN_ITEMS'
                  ? 'Process Returns'
                  : 'Save Changes'}
            </Button>
          </Stack>
        </Box>
      </Box>

      <Dialog open={showDeleteConfirm} onClose={handleCancelDelete}>
        <DialogTitle>Delete Task?</DialogTitle>
        <DialogContent>
          <Typography>
            Are you sure you want to delete this task? This action cannot be
            undone.
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={handleCancelDelete}>Cancel</Button>
          <Button onClick={handleConfirmDelete} color="error" variant="contained">
            Delete
          </Button>
        </DialogActions>
      </Dialog>
    </Drawer>
  );
};