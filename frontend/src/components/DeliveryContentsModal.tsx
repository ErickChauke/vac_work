import { useState, useEffect, useCallback } from 'react';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  TextField,
  Autocomplete,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Paper,
  IconButton,
  Typography,
  Box,
  Alert,
  useTheme,
  useMediaQuery,
} from '@mui/material';
import DeleteIcon from '@mui/icons-material/Delete';
import CloseIcon from '@mui/icons-material/Close';
import { useApiClient } from '../contexts/useApi';
import type { Item } from '../utils/types';

interface DeliveryContentsModalProps {
  open: boolean;
  onClose: () => void;
  taskName: string;
  draftItems: { itemId: number; plannedQuantity: number; itemName?: string; itemTypeName?: string; stockCount?: number }[];
  onDraftChange: (items: { itemId: number; plannedQuantity: number; itemName?: string; itemTypeName?: string; stockCount?: number }[]) => void;
}

export default function DeliveryContentsModal({
  open,
  onClose,
  taskName,
  draftItems,
  onDraftChange,
}: DeliveryContentsModalProps) {
  const apiClient = useApiClient();

  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('sm'));

  const [items, setItems] = useState<Item[]>([]);
  const [selectedItem, setSelectedItem] = useState<Item | null>(null);
  const [plannedQuantity, setPlannedQuantity] = useState<number | ''>(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  
  // Track which table field is being edited
  const [editingItemId, setEditingItemId] = useState<number | null>(null);
  const [editingValue, setEditingValue] = useState<number | ''>('');

  // Maximum allowed quantity
  const MAX_QUANTITY = 10000;

  // Load available items for selection
  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      // Load all items for selection
      const allItems = await apiClient.getItems();
      setItems(allItems);
    } catch (err) {
      setError('Failed to load data');
      console.error('Error loading delivery contents:', err);
    } finally {
      setLoading(false);
    }
  }, [apiClient]);

  useEffect(() => {
    if (open) {
      loadData();
    }
  }, [open, loadData]);

  const handleAddItem = async () => {
    if (!selectedItem || plannedQuantity === '' || (typeof plannedQuantity === 'number' && plannedQuantity <= 0)) {
      setError('Please select an item and enter a valid quantity');
      return;
    }

    if (typeof plannedQuantity === 'number' && plannedQuantity > MAX_QUANTITY) {
      setError(`Planned quantity cannot exceed ${MAX_QUANTITY.toLocaleString()}`);
      return;
    }

    // Check if item already exists
    const exists = draftItems.some(dc => dc.itemId === selectedItem.id);
    if (exists) {
      setError('This item is already in the delivery');
      return;
    }

    // Add to local state only (no database)
    setError(null);
    onDraftChange?.([
      ...draftItems,
      {
        itemId: selectedItem.id,
        plannedQuantity: plannedQuantity as number,
        itemName: selectedItem.name,
        itemTypeName: selectedItem.itemType?.name,
        stockCount: selectedItem.stockCount,
      },
    ]);
    setSelectedItem(null);
    setPlannedQuantity(1);
  };

  const handleDeleteItem = (id: number) => {
    // Remove from local state only (no database)
    onDraftChange(draftItems.filter(item => item.itemId !== id));
  };

  const handleUpdateDraftPlanned = (itemId: number, value: number | '') => {
    if (!onDraftChange) return;
    
    // Empty string means user cleared field - don't update
    if (value === '') {
      setError(null);
      return;
    }
    
    // Validate max quantity
    if (value > MAX_QUANTITY) {
      setError(`Planned quantity cannot exceed ${MAX_QUANTITY.toLocaleString()}`);
      return;
    }
    
    // Clear error and update draftItems
    setError(null);
    const qty = Math.max(1, value);
    onDraftChange(
      draftItems.map((item) =>
        item.itemId === itemId ? { ...item, plannedQuantity: qty } : item
      )
    );
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      maxWidth="md"
      fullWidth
      fullScreen={isMobile}
    >
      <DialogTitle sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <Box>
          <Typography variant="h6" sx={{ fontWeight: 'bold', mb: 0.5 }}>
            Delivery Items
          </Typography>
          <Typography variant="caption" display="block" color="textSecondary">
            {taskName}
          </Typography>
        </Box>
        {isMobile && (
          <IconButton onClick={onClose} edge="end">
            <CloseIcon />
          </IconButton>
        )}
      </DialogTitle>

      <DialogContent dividers>
        {error && (
          <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError(null)}>
            {error}
          </Alert>
        )}

        <Box sx={{ mb: 3, mt: 1 }}>
          <Typography variant="subtitle2" gutterBottom color="primary" fontWeight="bold">
            ADD ITEM TO DELIVERY
          </Typography>
          <Box sx={{ display: 'flex', gap: 2, alignItems: 'flex-start' }}>
            <Autocomplete
              value={selectedItem}
              onChange={(_, newValue) => setSelectedItem(newValue)}
              options={items}
              getOptionLabel={(item) => `${item.name} (Stock: ${item.stockCount})`}
              renderInput={(params) => (
                <TextField {...params} label="Select Item" variant="outlined" />
              )}
              sx={{ flex: 1 }}
              disabled={loading}
            />
            <TextField
              label="Planned Quantity"
              type="number"
              value={plannedQuantity}
              onChange={(e) => {
                const inputValue = e.target.value;
                // Allow empty field for editing
                if (inputValue === '') {
                  setPlannedQuantity('');
                  setError(null);
                } else {
                  const value = parseInt(inputValue);
                  if (isNaN(value)) {
                    setPlannedQuantity('');
                    setError(null);
                  } else {
                    setPlannedQuantity(value);
                    if (value > MAX_QUANTITY) {
                      setError(`Maximum quantity is ${MAX_QUANTITY.toLocaleString()}`);
                    } else if (value < 1) {
                      setError('Quantity must be at least 1');
                    } else {
                      setError(null);
                    }
                  }
                }
              }}
              onBlur={() => {
                // Enforce minimum of 1 when user leaves the field
                if (plannedQuantity === '' || plannedQuantity < 1) {
                  setPlannedQuantity(1);
                  setError(null);
                }
              }}
              inputProps={{ min: 1, max: MAX_QUANTITY }}
              sx={{ width: 150 }}
              disabled={loading}
            />
            <Button
              variant="contained"
              onClick={handleAddItem}
              disabled={loading || !selectedItem || !!error}
              sx={{ height: 56 }}
            >
              Add
            </Button>
          </Box>
        </Box>

        {/* Delivery Contents Table */}
        <Typography variant="subtitle1" gutterBottom>
          Items in Delivery ({draftItems.length})
        </Typography>
        <TableContainer component={Paper}>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Item Name</TableCell>
                <TableCell>Type</TableCell>
                <TableCell align="right">Planned Quantity</TableCell>
                <TableCell align="right">Current Stock</TableCell>
                <TableCell align="center">Actions</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {draftItems.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} align="center">
                    <Typography variant="body2" color="textSecondary">
                      No items added yet. Add items above to specify delivery contents.
                    </Typography>
                  </TableCell>
                </TableRow>
              ) : (
                draftItems.map((item) => (
                    <TableRow key={item.itemId}>
                      <TableCell>{item.itemName}</TableCell>
                      <TableCell>{item.itemTypeName}</TableCell>
                      <TableCell align="right" sx={{ width: 140 }}>
                        <TextField
                          type="number"
                          value={editingItemId === item.itemId ? editingValue : item.plannedQuantity}
                          onFocus={() => {
                            setEditingItemId(item.itemId);
                            setEditingValue(item.plannedQuantity);
                          }}
                          onChange={(e) => {
                            const inputValue = e.target.value;
                            if (inputValue === '') {
                              setEditingValue('');
                              setError(null);
                            } else {
                              const value = parseInt(inputValue);
                              if (!isNaN(value)) {
                                setEditingValue(value);
                                // Validate max quantity
                                if (value > MAX_QUANTITY) {
                                  setError(`Planned quantity cannot exceed ${MAX_QUANTITY.toLocaleString()}`);
                                } else {
                                  setError(null);
                                }
                              }
                            }
                          }}
                          onBlur={() => {
                            if (editingValue === '' || editingValue === null) {
                              // Empty - just revert to stored value
                              setEditingItemId(null);
                              setEditingValue('');
                            } else {
                              // Valid number - update if changed
                              if (editingValue !== item.plannedQuantity) {
                                handleUpdateDraftPlanned(item.itemId, editingValue);
                              }
                              setEditingItemId(null);
                              setEditingValue('');
                            }
                          }}
                          inputProps={{ max: MAX_QUANTITY }}
                          size="small"
                          fullWidth
                        />
                      </TableCell>
                      <TableCell align="right">{item.stockCount}</TableCell>
                      <TableCell align="center">
                        <IconButton
                          size="small"
                          onClick={() => handleDeleteItem(item.itemId)}
                          disabled={loading}
                          color="error"
                        >
                          <DeleteIcon fontSize="small" />
                        </IconButton>
                      </TableCell>
                    </TableRow>
                  ))
              )}
            </TableBody>
          </Table>
        </TableContainer>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={loading}>
          Close
        </Button>
      </DialogActions>
    </Dialog>
  );
}