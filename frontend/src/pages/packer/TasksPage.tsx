import React, { useState, useMemo, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Box, Typography, Card, CardContent, Stack, TextField, Button,
  IconButton, Container, Alert, Snackbar, CircularProgress, Chip,
  Paper, Grid as Grid,
  Dialog, DialogTitle, DialogContent,
  DialogActions, Divider, Autocomplete
} from '@mui/material';
import {
  ArrowBack as ArrowBackIcon, CheckCircle as CheckCircleIcon,
  Warning as WarningIcon, Edit as EditIcon, LocalShipping as DeliveryIcon,
  ThumbUp as ThumbUpIcon, ThumbDown as ThumbDownIcon, Add as AddIcon,
  QrCodeScanner as QrCodeScannerIcon, Delete as DeleteIcon
} from '@mui/icons-material';

import { useApi } from "../../contexts";
import type { Task } from "../../utils/types";
import { BarcodeScanner } from "../../components/BarcodeScanner";

// --- THEME ---
const THEME = {
  primary: '#00796b', 
  error: '#d32f2f',
  background: '#f4f6f8', 
  headerBg: '#0d1b2e', 
  headerText: '#ffffff',
};

// --- Local UI Types ---
interface TaskItem {
  id: string; 
  name: string;
  sku: string;
  expected: number;
  actual: string; 
  isConfirmed: boolean;
  isDenying: boolean;
  isNew?: boolean;
  itemId?: number; // Actual item ID from inventory (for unexpected items)
}

export const TasksPage: React.FC = () => {
  const navigate = useNavigate();
  const { taskId } = useParams<{ taskId: string }>(); 
  const { apiClient } = useApi(); 

  // State
  const [task, setTask] = useState<Task | null>(null);
  const [items, setItems] = useState<TaskItem[]>([]);
  const [isLoadingData, setIsLoadingData] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Dialog State
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [isScannerOpen, setIsScannerOpen] = useState(false);
  const [newItemData, setNewItemData] = useState<{ item: { id: number; name: string; barcode?: string } | null; qty: string }>({ item: null, qty: '' });
  const [officeItems, setOfficeItems] = useState<{ id: number; name: string; barcode?: string }[]>([]);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Fetch Real Task & Real Items
  useEffect(() => {
    const loadTaskAndItems = async () => {
      if (!taskId || !apiClient) return;
      
      try {
        setIsLoadingData(true);

        const allTasks = await apiClient.getTasks(); 
        const found = allTasks.find((t: any) => t.id === Number(taskId));
        
        if (found) {
          setTask(found);

          const realItems = await apiClient.getDeliveryContents(Number(taskId));

          const formattedItems = realItems.map((item: any) => ({
            id: item.id.toString(),
            name: item.item ? item.item.name : 'Unknown Item',
            sku: item.item ? item.item.sku : 'N/A',
            expected: item.plannedQuantity,
            actual: '',
            isConfirmed: false,
            isDenying: false,
            itemId: item.item ? item.item.id : undefined // Store item ID for filtering
          }));

          setItems(formattedItems);

          const allOfficeItems = await apiClient.getItems();
          setOfficeItems(allOfficeItems.map((i: any) => ({ id: i.id, name: i.name, barcode: i.barcode })));
        } else {
          setError("Task not found.");
        }
      } catch (err) {
        console.error("Error loading task data:", err);
        setError("Failed to load task details. Please check your connection.");
      } finally {
        setIsLoadingData(false);
      }
    };

    loadTaskAndItems();
  }, [taskId, apiClient]);

  // Handlers 
  const handleBack = () => navigate(-1); 

  const handleInputChange = (itemId: string, value: string) => {
    setItems((prev) =>
      prev.map((item) => (item.id === itemId ? { ...item, actual: value } : item))
    );
  };

  const handleQuickConfirm = (itemId: string) => {
    setItems((prev) =>
        prev.map((item) => {
            if (item.id !== itemId) return item;
          return { ...item, actual: item.expected.toString(), isConfirmed: true, isDenying: false };
        })
    );
  };

  const handleDenyClick = (itemId: string) => {
    setItems((prev) =>
        prev.map((item) => (item.id === itemId ? { ...item, isDenying: true, isConfirmed: false, actual: '' } : item))
    );
  };

  const handleSubmitMismatch = (itemId: string) => {
    setItems((prev) =>
        prev.map((item) => {
            if (item.id !== itemId) return item;
          if (item.actual === '') return item; 
            return { ...item, isConfirmed: true };
        })
    );
  };

  const handleEditRow = (itemId: string) => {
    setItems((prev) =>
      prev.map((item) => (item.id === itemId ? { ...item, isConfirmed: false, isDenying: false, actual: '' } : item))
    );
  };

  const handleRemoveUnexpectedItem = (itemId: string) => {
    setItems((prev) => prev.filter((item) => item.id !== itemId));
  };

  const handleBarcodeScan = (barcode: string) => {
    setIsScannerOpen(false);
    // Find matching item from the filtered available items only
    const matchingItem = availableOfficeItems.find(item => item.barcode === barcode);
    if (matchingItem) {
      setNewItemData({ ...newItemData, item: matchingItem });
    } else {
      // Check if the item exists but is already on the task
      const existingButFiltered = officeItems.find(item => item.barcode === barcode);
      if (existingButFiltered) {
        setToastMessage(`Item "${existingButFiltered.name}" is already on this task`);
      } else {
        setToastMessage(`No item found with barcode: ${barcode}`);
      }
    }
  };

  const handleAddNewItem = async () => {
    if (!newItemData.item || !newItemData.qty) return;

    const newItem: TaskItem = {
      id: `new-${Date.now()}`,
      name: newItemData.item.name,
      sku: 'UNEXPECTED', 
      expected: 0,
      actual: newItemData.qty,
      isConfirmed: true,
      isDenying: false,
      isNew: true,
      itemId: newItemData.item.id // Store the actual item ID
    };

    setItems(prev => [...prev, newItem]);
    setIsAddOpen(false);
    setNewItemData({ item: null, qty: '' });
  };

  const handleFinishTask = async () => {
    if (!task || !apiClient) return;

    try {
      setIsSubmitting(true);
      const confirmedItems = items.filter(i => i.isConfirmed);

      // Step 1: Update existing delivery contents (non-new items)
      // The backend's updateDeliveryContent will automatically create stock movements
      // when status is set to 'PACKED' via updateDeliveryContentWithStockMovement
      await Promise.all(confirmedItems.map(async (item) => {
        if (item.isNew) return;

        return apiClient.updateDeliveryContent(Number(item.id), {
          packedQuantity: Number(item.actual),
          status: 'PACKED'
        });
      }));

      // Step 2: Create delivery contents for unexpected items
      // These will also automatically create stock movements when marked as PACKED
      const unexpectedItems = confirmedItems.filter(i => i.isNew && i.itemId);
      await Promise.all(unexpectedItems.map(async (item) => {
        const created = await apiClient.createDeliveryContent({
          taskId: task.id,
          itemId: item.itemId!,
          plannedQuantity: 0 // Unexpected, so planned was 0
        });

        // Update the created delivery content with packed quantity
        // This will automatically create the stock movement
        return apiClient.updateDeliveryContent(created.id, {
          packedQuantity: Number(item.actual),
          status: 'PACKED'
        });
      }));

      // Dispatch custom event to notify other components about stock movements
      console.log("✅ Task completed, dispatching stockMovementCreated event");
      window.dispatchEvent(new CustomEvent("stockMovementCreated"));

      setTimeout(() => {
        setIsSubmitting(false);
        navigate(-1); 
      }, 800);

    } catch (err) {
      console.error("Error submitting task:", err);
      setIsSubmitting(false);
      const errorMessage = err instanceof Error ? err.message : 'Failed to sync updates. Please try again.';
      setError(errorMessage);
    }
  };
  const allConfirmed = useMemo(() => items.length > 0 && items.every((i) => i.isConfirmed), [items]);
  const pendingCount = items.filter((i) => !i.isConfirmed).length;

  // Filter out items already on the task (both expected and unexpected)
  const availableOfficeItems = useMemo(() => {
    // Build a set of item IDs already present on the task
    const existingItemIds = new Set<number>();

    items.forEach((item) => {
      // Add any item that has an itemId (both expected and unexpected items)
      if (item.itemId) {
        existingItemIds.add(item.itemId);
      }
    });

    // Filter office items to exclude those already on the task
    return officeItems.filter(officeItem => !existingItemIds.has(officeItem.id));
  }, [items, officeItems]);

  if (isLoadingData) {
    return (
      <Box sx={{ minHeight: '100vh', display: 'flex', justifyContent: 'center', alignItems: 'center', bgcolor: THEME.background }}>
        <CircularProgress sx={{ color: THEME.primary }} />
      </Box>
    );
  }

  if (error || !task) {
    return (
      <Box sx={{ p: 4 }}>
        <Alert severity="error">{error || "Task not found"}</Alert>
        <Button onClick={handleBack} sx={{ mt: 2 }}>Go Back</Button>
      </Box>
    );
  }

  return (
    <Box sx={{ minHeight: '100vh', bgcolor: THEME.background, pb: 12 }}>
      
      <Snackbar open={!!error} autoHideDuration={6000} onClose={() => setError(null)} anchorOrigin={{ vertical: 'top', horizontal: 'center' }}>
        <Alert severity="error" onClose={() => setError(null)} sx={{ width: '100%' }}>{error}</Alert>
      </Snackbar>

      <Snackbar open={!!toastMessage} autoHideDuration={3000} onClose={() => setToastMessage(null)} anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}>
        <Alert severity="warning" onClose={() => setToastMessage(null)} sx={{ width: '100%' }}>{toastMessage}</Alert>
      </Snackbar>

      {/* HEADER */}
      <Paper elevation={2} sx={{ py: 2, px: 3, bgcolor: THEME.headerBg, color: THEME.headerText, borderRadius: 0, display: 'flex', alignItems: 'center', position: 'sticky', top: 0, zIndex: 100 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', width: '100%' }}>
            <IconButton onClick={handleBack} sx={{ mr: 2, color: 'inherit' }}>
                <ArrowBackIcon />
            </IconButton>
            <Box>
                <Box display="flex" alignItems="center" gap={1}>
                    <DeliveryIcon sx={{ color: 'inherit' }} />
                    <Typography variant="h6" sx={{ fontWeight: 700, color: 'inherit' }}>
                        {task.name}
                    </Typography>
                </Box>
                <Typography variant="caption" sx={{ opacity: 0.8 }}>
                    Task ID: #{task.id} | {task.description}
                </Typography>
            </Box>
        </Box>
      </Paper>

      {/* CONTENT GRID */}
      <Container maxWidth="xl" sx={{ mt: 4 }}>
        <Grid container spacing={3}>
            {items.map((item) => {
              const actualNum = parseInt(item.actual || '0', 10);
              const isDiscrepancy = item.isConfirmed && actualNum !== item.expected;
              
              return (
                <Grid size={{ xs: 12, sm: 6, md: 4, lg: 3 }} key={item.id}>
                  <Card elevation={0} sx={{ height: '100%', borderRadius: 3, border: '1px solid #e0e0e0', bgcolor: item.isConfirmed ? (isDiscrepancy ? '#fff4e5' : '#effaf9') : 'white', display: 'flex', flexDirection: 'column' }}>
                      <CardContent sx={{ p: 2, flexGrow: 1, display: 'flex', flexDirection: 'column' }}>
                        
                      {/* Item Header */}
                        <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 2 }}>
                          <Box sx={{ overflow: 'hidden' }}>
                          <Typography variant="subtitle1" fontWeight={700} noWrap title={item.name}>{item.name}</Typography>
                          <Stack direction="row" spacing={1} mt={0.5}>

                            {/* --- FIXED SECTION START --- */}
                            {/* If item is NOT new, show normal SKU. */}
                            {!item.isNew && (
                              <Chip label={item.sku} size="small" sx={{ bgcolor: '#f5f5f5', borderRadius: 1, fontSize: '0.7rem', fontWeight: 600 }} />
                            )}

                            {/* If item IS new, show ONLY the Warning chip, with cleaner font settings to avoid layering effect */}
                            {item.isNew && (
                              <Chip
                                label="UNEXPECTED"
                                size="small"
                                color="warning"
                                sx={{
                                  fontSize: '0.65rem',
                                  fontWeight: 700,     
                                  letterSpacing: '0.5px'
                                }}
                              />
                            )}
                            {/* --- FIXED SECTION END --- */}

                          </Stack>
                        </Box>
                        {item.isConfirmed && !isDiscrepancy && <CheckCircleIcon sx={{ color: THEME.primary, fontSize: 28 }} />}
                          {item.isConfirmed && isDiscrepancy && <WarningIcon sx={{ color: 'orange', fontSize: 28 }} />}
                        </Box>

                      {/* Quantities */}
                        <Box sx={{ mb: 2 }}>
                            <Typography variant="caption" color="text.secondary" fontWeight={700}>EXPECTED</Typography>
                            <Typography variant="h5" fontWeight={600} color="text.primary">{item.expected}</Typography>
                        </Box>

                      {/* Confirm/Deny Buttons */}
                        {!item.isConfirmed && !item.isDenying && (
                        <Stack direction="column" spacing={1} sx={{ mt: 'auto' }}>
                          <Stack direction="row" spacing={1}>
                            <Button fullWidth variant="contained" color="primary" startIcon={<ThumbUpIcon />} onClick={() => handleQuickConfirm(item.id)} sx={{ bgcolor: THEME.primary, textTransform: 'none', borderRadius: 2 }}>Confirm</Button>
                            {!item.isNew && (
                              <Button fullWidth variant="outlined" color="error" startIcon={<ThumbDownIcon />} onClick={() => handleDenyClick(item.id)} sx={{ textTransform: 'none', borderRadius: 2 }}>Deny</Button>
                            )}
                          </Stack>
                          {item.isNew && (
                            <Button fullWidth size="small" onClick={() => handleRemoveUnexpectedItem(item.id)} startIcon={<DeleteIcon />} color="error" variant="outlined" sx={{ textTransform: 'none' }}>Remove</Button>
                          )}
                            </Stack>
                        )}

                      {/* Deny Input Mode */}
                        {!item.isConfirmed && item.isDenying && (
                            <Box sx={{ mt: 'auto' }}>
                                <Typography variant="caption" color="error" fontWeight={700}>ENTER ACTUAL AMOUNT</Typography>
                          <TextField fullWidth autoFocus type="number" placeholder="0" value={item.actual} onChange={(e) => handleInputChange(item.id, e.target.value)} size="small" sx={{ mt: 0.5, mb: 1.5, bgcolor: 'white' }} />
                                <Stack direction="row" spacing={1}>
                            <Button fullWidth size="small" onClick={() => handleEditRow(item.id)} sx={{ color: 'text.secondary' }}>Cancel</Button>
                            <Button fullWidth variant="contained" onClick={() => handleSubmitMismatch(item.id)} disabled={item.actual === ''} sx={{ bgcolor: THEME.error, color: 'white' }}>Submit</Button>
                                </Stack>
                            </Box>
                        )}

                      {/* Confirmed State */}
                        {item.isConfirmed && (
                            <Box sx={{ mt: 'auto' }}>
                                <Box sx={{ p: 1, bgcolor: 'rgba(255,255,255,0.6)', borderRadius: 2, mb: 1, border: '1px dashed #ccc' }}>
                                    <Typography variant="body2" sx={{ display: 'flex', justifyContent: 'space-between' }}>
                              <span>Received:</span> <strong>{item.actual}</strong>
                                    </Typography>
                                </Box>
                          <Stack direction="row" spacing={1}>
                            <Button fullWidth size="small" onClick={() => handleEditRow(item.id)} startIcon={<EditIcon />} sx={{ color: 'text.secondary', textTransform: 'none' }}>Change</Button>
                            {item.isNew && (
                              <Button size="small" onClick={() => handleRemoveUnexpectedItem(item.id)} startIcon={<DeleteIcon />} color="error" sx={{ textTransform: 'none', minWidth: 'auto' }}>Remove</Button>
                            )}
                          </Stack>
                            </Box>
                      )}
                      </CardContent>
                    </Card>
                </Grid>
              );
            })}

          {/* Add Item Button */}
          <Grid size={{ xs: 12, sm: 6, md: 4, lg: 3 }}>
            <Button
              fullWidth
              variant="outlined"
              onClick={() => setIsAddOpen(true)}
              sx={{
                height: '100%', minHeight: 250,
                borderStyle: 'dashed', borderWidth: 2,
                display: 'flex', flexDirection: 'column', gap: 1,
                color: 'text.secondary',
                '&:hover': { borderWidth: 2, bgcolor: '#f5f5f5' }
              }}
            >
              <AddIcon sx={{ fontSize: 40, mb: 1 }} />
              <Typography fontWeight={600}>Add Unexpected Item</Typography>
            </Button>
          </Grid>
        </Grid>
      </Container>

      {/* Add Item Dialog */}
      <Dialog open={isAddOpen} onClose={() => setIsAddOpen(false)} fullWidth maxWidth="sm">
        <DialogTitle sx={{ pb: 1 }}>Add Unexpected Item</DialogTitle>
        <DialogContent>
          <Box sx={{ mt: 1 }}>
            <Box
              onClick={() => setIsScannerOpen(true)}
              sx={{
                bgcolor: '#f5f5f5',
                borderRadius: 2,
                py: 3,
                mb: 3,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                color: 'text.secondary',
                cursor: 'pointer',
                transition: 'all 0.2s ease',
                '&:hover': {
                  bgcolor: '#e8e8e8',
                  transform: 'scale(1.02)'
                }
              }}
            >
              <QrCodeScannerIcon sx={{ fontSize: 48, color: THEME.primary, mb: 1 }} />
              <Typography variant="caption" fontWeight={600}>SCAN BARCODE</Typography>
              <Typography variant="caption" color="text.disabled">Click to open scanner</Typography>
            </Box>
            <Divider sx={{ mb: 3 }}><Typography variant="caption" color="text.secondary">OR SELECT FROM INVENTORY</Typography></Divider>
            <Stack spacing={2}>
              <Autocomplete
                options={availableOfficeItems}
                getOptionLabel={(option) => option.name}
                value={newItemData.item}
                onChange={(_, newValue) => setNewItemData({ ...newItemData, item: newValue })}
                renderInput={(params) => <TextField {...params} label="Select Item" fullWidth />}
                isOptionEqualToValue={(option, value) => option.id === value.id}
              />
              <TextField
                label="Quantity Received"
                type="number"
                fullWidth
                value={newItemData.qty}
                onChange={(e) => setNewItemData({ ...newItemData, qty: e.target.value })}
              />
            </Stack>
          </Box>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 3 }}>
          <Button onClick={() => setIsAddOpen(false)}>Cancel</Button>
          <Button
            variant="contained"
            onClick={handleAddNewItem}
            disabled={!newItemData.item || !newItemData.qty}
            sx={{ bgcolor: THEME.primary }}
          >
            Add Item
          </Button>
        </DialogActions>
      </Dialog>

      {/* Barcode Scanner */}
      <BarcodeScanner
        open={isScannerOpen}
        onClose={() => setIsScannerOpen(false)}
        onScan={handleBarcodeScan}
        title="Scan Item Barcode"
      />

      {/* Footer */}
      <Box sx={{ position: 'fixed', bottom: 0, left: 0, right: 0, bgcolor: 'white', borderTop: '1px solid #eaeaea', p: 2, zIndex: 10 }}>
        <Container maxWidth="xl">
          <Button
            fullWidth variant="contained" size="large"
            disabled={!allConfirmed || isSubmitting}
            onClick={handleFinishTask}
            sx={{ py: 1.5, fontSize: '1rem', fontWeight: 700, borderRadius: 3, bgcolor: THEME.primary, textTransform: 'none' }}
          >
            {isSubmitting ? <CircularProgress size={24} color="inherit" /> : (allConfirmed ? 'Finish Delivery Task' : `Complete ${pendingCount} more items to finish`)}
          </Button>
        </Container>
      </Box>
    </Box>
  );
};