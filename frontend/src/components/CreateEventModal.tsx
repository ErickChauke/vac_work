import React, { useState, useCallback, useMemo, useEffect } from 'react';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  TextField,
  Select,
  MenuItem,
  FormControl,
  InputLabel,
  Stack,
  IconButton,
  useMediaQuery,
  useTheme,
  Tooltip,
  Box,
} from '@mui/material';
import type { SelectChangeEvent } from '@mui/material';
import {
  Close,
  ChevronRight,
  Settings as SettingsIcon
} from '@mui/icons-material';
import type {
  Task,
  Item,
  AuthMeResponse,
  TaskPriorityName,
  Supplier
} from '../utils/types';

import { useApiClient } from '../contexts/useApi';
import { SupplierModal } from "./SupplierModal";
import DeliveryContentsModal from "./DeliveryContentsModal";

export type NewItemInput = Pick<
  Item,
  'name' | 'stockCount' | 'lowStockThreshold'
>;

interface CreateEventModalProps {
  open: boolean;
  onClose: () => void;
  onSave: (event: Task) => void;
  currentUser: AuthMeResponse;
}

interface EventFormState {
  taskType: string;
  date: string;
  endDate?: string;
  recurring: string;
  priority: TaskPriorityName;   
  name: string;
  description: string;
  supplierId?: number | null;
}

const INITIAL_EVENT_STATE: EventFormState = {
  taskType: 'DELIVERY',
  date: new Date().toISOString().split('T')[0],
  endDate: '',
  recurring: 'none',
  priority: 'NORMAL',           
  name: '',
  description: '',
  supplierId: null
};


export const CreateEventModal: React.FC<CreateEventModalProps> = ({
  open,
  onClose,
  onSave,
  currentUser,
}) => {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('sm'));
  const apiClient = useApiClient(); //NEW
  const [formData, setFormData] = useState<EventFormState>(
    INITIAL_EVENT_STATE,
  );

  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [loadingSuppliers, setLoadingSuppliers] = useState(false);
  const [suppliersError, setSuppliersError] = useState<string | null>(null);
  const [supplierModalOpen, setSupplierModalOpen] = useState(false);

  const [deliveryContentsModalOpen, setDeliveryContentsModalOpen] = useState(false);
  const [draftDeliveryItems, setDraftDeliveryItems] = useState<
      { itemId: number; plannedQuantity: number; itemName?: string; itemTypeName?: string; stockCount?: number }[]
    >([]);

  const todayStr = useMemo(
    () => new Date().toISOString().split('T')[0],
    [],
  );

  useEffect(() => {
    if (!open || formData.taskType !== 'DELIVERY') {
      // Clear selection when leaving DELIVERY task type
      setFormData(prev => ({ ...prev, supplierId: null }));
      return;
    }

    let active = true;
    const loadSuppliers = async () => {
      setLoadingSuppliers(true);
      setSuppliersError(null);
      try {
        const list = await apiClient.getSuppliers();
        if (active) setSuppliers(list);
      } catch {
        if (active) setSuppliersError('Failed to load suppliers');
      } finally {
        if (active) setLoadingSuppliers(false);
      }
    };

    loadSuppliers();
    return () => { active = false; };
  }, [open, formData.taskType, apiClient]); 

  const nextDay = useCallback((isoDate: string | null) => {
  if (!isoDate) return todayStr;
  const d = new Date(isoDate);
  d.setDate(d.getDate() + 1);
  return d.toISOString().split('T')[0];
  }, [todayStr]);

  const handleTextChange = (
    event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
  ) => {
    const { name, value } = event.target;
    setFormData(previous => ({ ...previous, [name]: value }));
  };

  const handleSelectChange = (event: SelectChangeEvent) => {
    const { name, value } = event.target;
    setFormData(previous => ({ ...previous, [name as string]: value }));
  };

  const handleClose = useCallback(() => {
    setFormData(INITIAL_EVENT_STATE);
    setSupplierModalOpen(false);
    setSuppliersError(null);
    setDraftDeliveryItems([]); // Clear draft delivery items
    onClose();
  }, [onClose]);

    const handleSubmit = useCallback(async () => {
    const startIso = new Date(formData.date).toISOString();

    let endRecurringDate: string | null = null;
    if (formData.recurring !== 'none' && formData.endDate) {
      endRecurringDate = new Date(formData.endDate).toISOString();
    }

    const typeLabelMap: Record<string, string> = {
      'DELIVERY': 'Delivery',
      'RETURN_ITEMS': 'Return Items',
      'USE_ITEMS': 'Use Items',
      'STOCK_TAKING': 'Stock Taking'
    };

    const finalName = formData.name.trim() || typeLabelMap[formData.taskType] || 'New Task';
    const description = formData.description.trim() || 'No description provided';
    const priorityName: TaskPriorityName = formData.priority;

    // CREATE TASK VIA API
    try {
      const response = await apiClient.createTask({
        name: finalName,
        description,
        priority: priorityName,
        startDate: startIso,
        endDate: endRecurringDate || undefined,
        rrule: formData.recurring && formData.recurring !== 'none'
          ? `FREQ=${formData.recurring.toUpperCase()}`
          : undefined,
        supplierId: formData.taskType === 'DELIVERY' ? (formData.supplierId ?? null) : null,
        type: formData.taskType, // Send task type to backend
      });

      // If DELIVERY task with draft items, create delivery contents
      if (formData.taskType === 'DELIVERY' && draftDeliveryItems.length > 0) {
        await Promise.all(
          draftDeliveryItems.map(item =>
            apiClient.createDeliveryContent({
              taskId: response.id,
              itemId: item.itemId,
              plannedQuantity: item.plannedQuantity,
            })
          )
        );
      }

      onSave(response);
      handleClose(); // Close modal after everything is saved
    } catch (err) {
      console.error('Error creating task:', err);
    }
  }, [formData, onSave, apiClient, draftDeliveryItems, handleClose]);

  const getTitle = () => {
    switch (formData.taskType) {
      case 'DELIVERY': return 'New Delivery';
      case 'RETURN_ITEMS': return 'Return Items';
      case 'USE_ITEMS': return 'Use Items';
      case 'STOCK_TAKING': return 'Stock Taking';
      default: return 'New Task';
    }
  };

  return (
    <Dialog
      open={open}
      onClose={handleClose}
      fullScreen={isMobile}
      maxWidth="sm"
      fullWidth
    >
      <DialogTitle
        sx={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
        }}
      >
        {getTitle()}
        <IconButton onClick={handleClose} aria-label="close">
          <Close />
        </IconButton>
      </DialogTitle>

      <DialogContent>
        <Stack spacing={3} sx={{ mt: 1 }}>
          
          {/* 1. Priority and Task Type */}
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
            <FormControl fullWidth>
              <InputLabel>Priority</InputLabel>
              <Select
                label="Priority"
                name="priority"
                value={formData.priority}
                onChange={handleSelectChange}
                size={isMobile ? 'small' : 'medium'}
              >
                <MenuItem value="NORMAL">Normal</MenuItem>
                <MenuItem value="URGENT">Urgent</MenuItem>
              </Select>
            </FormControl>

            <FormControl fullWidth>
              <InputLabel>Task Type</InputLabel>
              <Select
                label="Task Type"
                name="taskType"
                value={formData.taskType}
                onChange={handleSelectChange}
                size={isMobile ? 'small' : 'medium'}
              >
                <MenuItem value="DELIVERY">Delivery</MenuItem>
                <MenuItem value="RETURN_ITEMS">Return Items</MenuItem>
                <MenuItem value="USE_ITEMS">Use Items</MenuItem>
                <MenuItem value="STOCK_TAKING">Stock Taking</MenuItem>
              </Select>
            </FormControl>
          </Stack>

          {/* 2. Name */}
          <TextField
            label="Name / Title"
            name="name"
            fullWidth
            placeholder={formData.name ? '' : '(Optional) Defaults to task type'}
            value={formData.name}
            onChange={handleTextChange}
            size={isMobile ? 'small' : 'medium'}
          />

          {/* 3. Date and Frequency */}
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
            <TextField
              label="Date"
              name="date"
              type="date"
              fullWidth
              value={formData.date}
              onChange={handleTextChange}
              InputLabelProps={{ shrink: true }}
              inputProps={{
                min: todayStr,
              }}
              size={isMobile ? 'small' : 'medium'}
            />
            <FormControl fullWidth>
              <InputLabel>Frequency</InputLabel>
              <Select
                label="Frequency"
                name="recurring"
                value={formData.recurring}
                onChange={handleSelectChange}
                size={isMobile ? 'small' : 'medium'}
              >
                <MenuItem value="none">One-time</MenuItem>
                <MenuItem value="daily">Daily</MenuItem>
                <MenuItem value="weekly">Weekly</MenuItem>
                <MenuItem value="monthly">Monthly</MenuItem>
              </Select>
            </FormControl>
          </Stack>

          {formData.recurring !== 'none' && (
            <TextField
              label="End Date (Stop Recurring)"
              name="endDate"
              type="date"
              fullWidth
              value={formData.endDate}
              onChange={handleTextChange}
              InputLabelProps={{ shrink: true }}
              required={formData.recurring !== 'none'}
              inputProps={{
                min: nextDay(formData.date),
              }}
              size={isMobile ? 'small' : 'medium'}
            />
          )}

          {/* 4. Description */}
          <TextField
            label="Description"
            name="description"
            multiline
            rows={isMobile ? 2 : 3}
            fullWidth
            value={formData.description}
            onChange={handleTextChange}
            size={isMobile ? 'small' : 'medium'}
          />

          {/* 5. Supplier Selection (DELIVERY only) */}
          {formData.taskType === 'DELIVERY' && (
            <>
              <Box sx={{ display: 'flex', gap: 1, alignItems: 'flex-start' }}>
                <FormControl fullWidth disabled={loadingSuppliers}>
                  <InputLabel>Supplier</InputLabel>
                  <Select
                    label="Supplier"
                    name="supplierId"
                    value={formData.supplierId ?? ''}
                    onChange={(e) =>
                      setFormData(prev => ({
                        ...prev,
                        supplierId: typeof e.target.value === 'number' ? e.target.value : null,
                      }))
                    }
                    size={isMobile ? 'small' : 'medium'}
                  >
                    <MenuItem value="">
                      {loadingSuppliers ? 'Loading...' : 'No supplier'}
                    </MenuItem>
                    {suppliers.map(s => (
                      <MenuItem key={s.id} value={s.id}>
                        {s.name}
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>
                <Tooltip title="Manage suppliers">
                  <IconButton
                    onClick={() => setSupplierModalOpen(true)}
                    sx={{ mt: isMobile ? 0.5 : 1 }}
                    size={isMobile ? 'small' : 'medium'}
                  >
                    <SettingsIcon />
                  </IconButton>
                </Tooltip>
              </Box>
              {suppliersError && (
                <span style={{ color: '#d32f2f', fontSize: '0.85rem' }}>
                  {suppliersError}
                </span>
              )}
              {formData.taskType === 'DELIVERY' && (
                <Button
                  variant="outlined"
                  fullWidth
                  onClick={() => setDeliveryContentsModalOpen(true)}
                  sx={{ mt: 2 }}
                  size={isMobile ? 'medium' : 'large'}
                >
                  Manage Delivery Items ({draftDeliveryItems.length})
                </Button>
              )}
            </>
          )}

        </Stack>
      </DialogContent>
      <DialogActions sx={{ p: { xs: 2, sm: 3 } }}>
        <Button
          variant="contained"
          fullWidth
          size={isMobile ? 'medium' : 'large'}
          onClick={handleSubmit}
          endIcon={<ChevronRight />}
        >
          Create Task
        </Button>
      </DialogActions>

      {/* Supplier Management Modal */}
      <SupplierModal
        open={supplierModalOpen}
        onClose={() => {
          setSupplierModalOpen(false);
          // Refresh suppliers list
          (async () => {
            try {
              const list = await apiClient.getSuppliers();
              setSuppliers(list);
            } catch {
              setSuppliersError('Failed to refresh suppliers');
            }
          })();
        }}
        currentUser={currentUser}
      />

      {/* Delivery Contents Modal - ADD THIS ↓ 
      {createdTaskId && (
        <DeliveryContentsModal
          open={deliveryContentsModalOpen}
          onClose={() => {
            setDeliveryContentsModalOpen(false);
            handleClose();  // Close CreateEventModal after managing items
          }}
          taskId={createdTaskId}
          taskName={formData.name}
        />
      )}
      END ↑ */}
      {/* Delivery Contents Modal */}
      <DeliveryContentsModal
        open={deliveryContentsModalOpen}
        onClose={() => setDeliveryContentsModalOpen(false)}
        taskName={formData.name || 'New Delivery'}
        draftItems={draftDeliveryItems}
        onDraftChange={setDraftDeliveryItems}
      />
    </Dialog>
  );
};