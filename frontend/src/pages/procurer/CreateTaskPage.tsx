import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLocation } from 'react-router-dom';

import {
  Box,
  Container,
  Paper,
  Stack,
  Typography,
  TextField,
  Select,
  MenuItem,
  FormControl,
  InputLabel,
  Button,
  IconButton,
  Snackbar,
  Alert,
  Stepper,
  Step,
  StepLabel,
  Card,
  CardActionArea,
  InputAdornment,
  CircularProgress,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import type { SelectChangeEvent } from '@mui/material';
import {
  ArrowBack,
  Delete as DeleteIcon,
  LocalShipping as LocalShippingIcon,
  Inventory2 as InventoryIcon,
  Replay as ReplayIcon,
  FactCheck as FactCheckIcon,
  Search as SearchIcon,
  ShoppingCart as ShoppingCartIcon,
  Add as AddIcon,
  Remove as RemoveIcon,
  QrCodeScanner as QrCodeScannerIcon,
} from '@mui/icons-material';
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider';
import { AdapterDayjs } from '@mui/x-date-pickers/AdapterDayjs';
import { DatePicker } from '@mui/x-date-pickers/DatePicker';
import 'dayjs/locale/en-gb';
import dayjs, { Dayjs } from 'dayjs';

import { useApi } from '../../contexts';
import type { TaskPriorityName, Item } from '../../utils/types';
import { BarcodeScanner } from '../../components/BarcodeScanner';

// Helper interface for what is expected from LowStockView
interface PreselectedItem extends Item {
  suggestedQty?: number;
}
interface EventFormState {
  taskType: string;
  date: string;
  endDate?: string;
  recurring: string;
  priority: TaskPriorityName;
  name: string;
  description: string;
}

/*const location = useLocation();

const isFromLowStock = location.state?.source === "LOW_STOCK";
const lowStockItems = location.state?.items ?? [];*/

const INITIAL_EVENT_STATE: EventFormState = {
  taskType: '',
  date: new Date().toISOString().split('T')[0],
  endDate: '',
  recurring: 'none',
  priority: 'NORMAL',
  name: '',
  description: '',
};

const MAX_QUANTITY = 10000;

const TASK_TYPES = [
  {
    value: 'DELIVERY',
    label: 'Delivery',
    description: 'Schedule a delivery from a supplier',
    icon: LocalShippingIcon,
  },
  {
    value: 'RETURN_ITEMS',
    label: 'Return Items',
    description: 'Return items to supplier or storage',
    icon: ReplayIcon,
  },
  {
    value: 'USE_ITEMS',
    label: 'Use Items',
    description: 'Log items used from inventory',
    icon: InventoryIcon,
  },
  {
    value: 'STOCK_TAKING',
    label: 'Stock Taking',
    description: 'Perform inventory count',
    icon: FactCheckIcon,
  },
];

const STEPS_DELIVERY = ['Task Details', 'Choose Items'];
const STEPS_OTHER = ['Task Details'];

interface DraftDeliveryItem {
  itemId: number;
  plannedQuantity: number;
  itemName?: string;
  itemTypeName?: string;
  stockCount?: number;
}

export const CreateTaskPage: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { apiClient } = useApi();
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('sm'));

  const todayStr = useMemo(() => new Date().toISOString().split('T')[0], []);

  // Stepper state
  const [activeStep, setActiveStep] = useState(0);

  const [formData, setFormData] = useState<EventFormState>(INITIAL_EVENT_STATE);

  const [items, setItems] = useState<Item[]>([]);
  const [loadingItems, setLoadingItems] = useState(false);
  const [itemSearchTerm, setItemSearchTerm] = useState('');
  const [draftDeliveryItems, setDraftDeliveryItems] = useState<DraftDeliveryItem[]>([]);
  const [scannerOpen, setScannerOpen] = useState(false);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const loadItems = useCallback(async () => {
    if (!apiClient) return;
    try {
      setLoadingItems(true);
      const allItems = await apiClient.getItems();
      setItems(allItems);
    } catch (err) {
      console.error('Error loading items:', err);
      setError('Failed to load items');
    } finally {
      setLoadingItems(false);
    }
  }, [apiClient]);

  // Load items on mount, regardless of how we arrived here
  useEffect(() => {
    void loadItems();
  }, [loadItems]);

 useEffect(() => {
    if (location.state?.taskType === 'DELIVERY') {
      setFormData(prev => ({
        ...prev,
        taskType: 'DELIVERY',
        name: prev.name || 'Schedule Delivery',
      }));

      if (location.state?.preselectedItems && Array.isArray(location.state.preselectedItems)) {
        const incoming = location.state.preselectedItems as PreselectedItem[];
        
        const mappedItems: DraftDeliveryItem[] = incoming.map(item => ({
          itemId: item.id,
          plannedQuantity: item.suggestedQty || 1,
          itemName: item.name,
          // Handle potential variation in how category/type is stored in Item type
          itemTypeName: (item as any).category || item.itemType?.name || '',
          stockCount: item.stockCount
        }));
        setDraftDeliveryItems(mappedItems);
        
        // Optional: Skip to step 1 (Review Items) if items are already selected
        /*if (mappedItems.length > 0) {
            setActiveStep(1); 
        }
      } else {
        setActiveStep(0);*/
      }
    }
  }, [location.state]);

  const handleTextChange = (
    event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
  ) => {
    const { name, value } = event.target;
    setFormData(previous => ({ ...previous, [name]: value }));
  };
  
  const handleDateChange = (name: string) => (newValue: Dayjs | null) => {
    const dateStr = newValue ? newValue.format('YYYY-MM-DD') : '';
    setFormData(previous => ({ ...previous, [name]: dateStr }));
  };

  const handleSelectChange = (event: SelectChangeEvent) => {
    const { name, value } = event.target;
    setFormData(previous => ({ ...previous, [name as string]: value }));
  };

  const nextDay = useCallback(
    (isoDate: string | null) => {
      if (!isoDate) return todayStr;
      const d = new Date(isoDate);
      d.setDate(d.getDate() + 1);
      return d.toISOString().split('T')[0];
    },
    [todayStr],
  );

  // Cart-style handlers for item selection
  const handleAddToCart = (item: Item) => {
    const exists = draftDeliveryItems.some(dc => dc.itemId === item.id);
    if (exists) {
      // If already in cart, increment quantity
      handleUpdateQuantity(item.id, 1);
      return;
    }

    setDraftDeliveryItems(prev => [
      ...prev,
      {
        itemId: item.id,
        plannedQuantity: 1,
        itemName: item.name,
        itemTypeName: item.itemType?.name,
        stockCount: item.stockCount,
      },
    ]);
  };

  const handleUpdateQuantity = (itemId: number, delta: number) => {
    setDraftDeliveryItems(prev =>
      prev.map(item => {
        if (item.itemId !== itemId) return item;
        const newQty = Math.max(1, Math.min(MAX_QUANTITY, item.plannedQuantity + delta));
        return { ...item, plannedQuantity: newQty };
      }),
    );
  };

  const handleSetQuantity = (itemId: number, value: number) => {
    if (value < 1 || value > MAX_QUANTITY) return;
    setDraftDeliveryItems(prev =>
      prev.map(item =>
        item.itemId === itemId ? { ...item, plannedQuantity: value } : item,
      ),
    );
  };

  const handleRemoveFromCart = (itemId: number) => {
    setDraftDeliveryItems(prev => prev.filter(item => item.itemId !== itemId));
  };

  // Check if an item is in the cart
  const isInCart = (itemId: number) => draftDeliveryItems.some(dc => dc.itemId === itemId);
  const getCartQuantity = (itemId: number) => {
    const item = draftDeliveryItems.find(dc => dc.itemId === itemId);
    return item?.plannedQuantity ?? 0;
  };

  // Filtered items for search (by name, type, or barcode)
  const filteredItems = useMemo(() => {
    if (!itemSearchTerm.trim()) return items;
    const q = itemSearchTerm.toLowerCase();
    return items.filter(
      item =>
        item.name.toLowerCase().includes(q) ||
        item.itemType?.name?.toLowerCase().includes(q) ||
        item.barcode?.toLowerCase().includes(q),
    );
  }, [items, itemSearchTerm]);

  // Stepper navigation
  const currentSteps = formData.taskType === 'DELIVERY' ? STEPS_DELIVERY : STEPS_OTHER;
  const isLastStep = activeStep === currentSteps.length - 1;

  const handleNext = () => {
    if (!formData.taskType) {
      setError('Please select a task type');
      return;
    }
    setError(null);
    setActiveStep(prev => Math.min(prev + 1, currentSteps.length - 1));
  };

  const handleBack = () => {
    setError(null);
    setActiveStep(prev => Math.max(prev - 1, 0));
  };

  // Check if Next button should be disabled
  const isNextDisabled = () => {
    if (!formData.taskType) return true;
    return false;
  };

  const handleSubmit = async () => {
    if (!apiClient) return;

    // Validate delivery tasks
    if (formData.taskType === 'DELIVERY' && draftDeliveryItems.length === 0) {
      setError('Please add at least one item to the delivery');
      return;
    }

    const startIso = new Date(formData.date).toISOString();

    let endRecurringDate: string | null = null;
    if (formData.recurring !== 'none' && formData.endDate) {
      endRecurringDate = new Date(formData.endDate).toISOString();
    }

    const typeLabelMap: Record<string, string> = {
      DELIVERY: 'Delivery',
      RETURN_ITEMS: 'Return Items',
      USE_ITEMS: 'Use Items',
      STOCK_TAKING: 'Stock Taking',
    };

    const finalName = formData.name.trim() || typeLabelMap[formData.taskType] || 'New Task';
    const description = formData.description.trim() || 'No description provided';

    try {
      setIsSubmitting(true);
      setError(null);

      // 1. Create the Task
      const createdTask = await apiClient.createTask({
        name: finalName,
        description,
        priority: formData.priority,
        startDate: startIso,
        endDate: endRecurringDate || undefined,
        rrule: formData.recurring && formData.recurring !== 'none' ? `FREQ=${formData.recurring.toUpperCase()}` : undefined,
        supplierId: null, 
        type: formData.taskType, 
      });

      // 2. Add Delivery Content
      if (formData.taskType === 'DELIVERY' && draftDeliveryItems.length > 0) {
        await Promise.all(
          draftDeliveryItems.map(item =>
            apiClient.createDeliveryContent({
              taskId: createdTask.id,
              itemId: item.itemId,
              plannedQuantity: item.plannedQuantity,
            }),
          ),
        );
      }

      setSuccess('Task created successfully');

      setTimeout(() => {
        const orderedItemsForView = draftDeliveryItems.map(d => ({
            id: d.itemId,
            name: d.itemName || 'Unknown Item',
            category: d.itemTypeName || '',
            supplier: '', // Supplier might be missing in draft, but that's okay for the view
            orderedQty: d.plannedQuantity,
            orderDate: new Date().toISOString().slice(0, 10),
            //taskId: createdTask.id,
        }));

        const returnPath = (location.state as any)?.returnPath || '/';

        navigate(returnPath, { 
            replace: true, // Replaces current history entry so "Back" works naturally
            state: { 
                orderedItems: orderedItemsForView 
            } 
        });
      }, 600);
    } catch (err) {
      console.error('Error creating task:', err);
      setError('Failed to create task. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Render Step 1: Task Type Selection
  const renderTaskTypeStep = () => (
    <Box>
      <Typography variant="h6" fontWeight={600} mb={1}>
        What type of task do you want to create?
      </Typography>
      <Typography variant="body2" color="text.secondary" mb={3}>
        Select the type of task you need to schedule
      </Typography>

      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: {
            xs: 'repeat(2, 1fr)',
            sm: 'repeat(4, 1fr)',
          },
          gap: 2,
        }}
      >
        {TASK_TYPES.map((taskType) => {
          const Icon = taskType.icon;
          const isSelected = formData.taskType === taskType.value;

          return (
            <Card
              key={taskType.value}
              variant="outlined"
              sx={{
                borderRadius: 3,
                boxShadow: 'none',
                borderColor: isSelected ? 'primary.main' : 'divider',
                borderWidth: isSelected ? 2 : 1,
                bgcolor: isSelected ? 'primary.50' : 'background.paper',
                transition: 'all 0.2s',
              }}
            >
              <CardActionArea
                onClick={() => setFormData(prev => ({ ...prev, taskType: taskType.value }))}
                sx={{ height: '100%' }}
              >
                <Box
                  sx={{
                    p: 2,
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: 1.5,
                    minHeight: 140,
                    justifyContent: 'center',
                  }}
                >
                  <Box
                    sx={{
                      width: 48,
                      height: 48,
                      borderRadius: '50%',
                      bgcolor: isSelected ? 'primary.main' : 'action.hover',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Icon
                      sx={{
                        fontSize: 24,
                        color: isSelected ? 'primary.contrastText' : 'action.active',
                      }}
                    />
                  </Box>
                  <Box sx={{ textAlign: 'center' }}>
                    <Typography
                      variant="subtitle2"
                      fontWeight={600}
                      color={isSelected ? 'primary.main' : 'text.primary'}
                    >
                      {taskType.label}
                    </Typography>
                    <Typography
                      variant="caption"
                      color="text.secondary"
                      sx={{ display: { xs: 'none', sm: 'block' } }}
                    >
                      {taskType.description}
                    </Typography>
                  </Box>
                </Box>
              </CardActionArea>
            </Card>
          );
        })}
      </Box>
    </Box>
  );

  // Render Step 2: Task Details
  const renderTaskDetailsStep = () => (
    <Box>
      <Typography variant="h6" fontWeight={600} mb={1}>
        Task Details
      </Typography>
      <Typography variant="body2" color="text.secondary" mb={3}>
        Provide information about your task
      </Typography>

      <Stack spacing={3}>
        <TextField
          label="Name / Title"
          name="name"
          fullWidth
          placeholder="(Optional) Defaults to task type"
          value={formData.name}
          onChange={handleTextChange}
          size="small"
          helperText={`${formData.name.length}/100`}
          slotProps={{
            htmlInput: { maxLength: 100 },
            formHelperText: {
              sx: { color: formData.name.length >= 90 ? 'error.main' : 'text.secondary' }
            }
          }}
        />

        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
          <DatePicker
            label="Date"
            value={dayjs(formData.date)}
            onChange={handleDateChange('date')}
            minDate={dayjs(todayStr)}
            format="DD/MM/YYYY"
            slotProps={{
              textField: {
                fullWidth: true,
                size: 'small',
                name: 'date',
              },
            }}
          />
          <FormControl fullWidth>
            <InputLabel>Frequency</InputLabel>
            <Select
              label="Frequency"
              name="recurring"
              value={formData.recurring}
              onChange={handleSelectChange}
              size="small"
            >
              <MenuItem value="none">One-time</MenuItem>
              <MenuItem value="daily">Daily</MenuItem>
              <MenuItem value="weekly">Weekly</MenuItem>
              <MenuItem value="monthly">Monthly</MenuItem>
            </Select>
          </FormControl>
        </Stack>

        {formData.recurring !== 'none' && (
          <DatePicker
            label="End Date (Stop Recurring)"
            value={formData.endDate ? dayjs(formData.endDate) : null}
            onChange={handleDateChange('endDate')}
            minDate={dayjs(nextDay(formData.date))}
            format="DD/MM/YYYY"
            slotProps={{
              textField: {
                fullWidth: true,
                size: 'small',
                required: true,
                name: 'endDate',
              },
            }}
          />
        )}

        <FormControl fullWidth>
          <InputLabel>Priority</InputLabel>
          <Select
            label="Priority"
            name="priority"
            value={formData.priority}
            onChange={handleSelectChange}
            size="small"
          >
            <MenuItem value="NORMAL">Normal</MenuItem>
            <MenuItem value="URGENT">Urgent</MenuItem>
          </Select>
        </FormControl>

        <TextField
          label="Description"
          name="description"
          multiline
          rows={3}
          fullWidth
          placeholder="Add any notes or details about this task"
          value={formData.description}
          onChange={handleTextChange}
          size="small"
          helperText={`${formData.description.length}/250`}
          slotProps={{
            htmlInput: { maxLength: 250 },
            formHelperText: {
              sx: { color: formData.description.length >= 230 ? 'error.main' : 'text.secondary' }
            }
          }}
        />
      </Stack>
    </Box>
  );

  // Render Step 2: Item Selection (Cart-style) - Only for Delivery
  const renderItemsStep = () => (
    <Box>
      <Typography variant="h6" fontWeight={600} mb={1}>
        Choose Items
      </Typography>
      <Typography variant="body2" color="text.secondary" mb={3}>
        Select items to include in this delivery
      </Typography>

      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', md: '1fr 350px' },
          gap: 3,
          alignItems: 'start',
          minWidth: 0,
          overflow: 'hidden',
        }}
      >
        {/* Left: Item Grid */}
        <Box sx={{ minWidth: 0, overflow: 'hidden', order: { xs: 2, md: 1 } }}>
          <TextField
            placeholder="Search items or categories..."
            value={itemSearchTerm}
            onChange={(e) => setItemSearchTerm(e.target.value)}
            fullWidth
            size="small"
            sx={{ mb: 2 }}
            slotProps={{
              input: {
                startAdornment: (
                  <InputAdornment position="start">
                    <SearchIcon fontSize="small" />
                  </InputAdornment>
                ),
                endAdornment: (
                  <InputAdornment position="end">
                    <IconButton
                      onClick={() => setScannerOpen(true)}
                      size="small"
                      aria-label="Scan barcode"
                    >
                      <QrCodeScannerIcon fontSize="small" />
                    </IconButton>
                  </InputAdornment>
                ),
              },
            }}
          />

          {loadingItems ? (
            <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}>
              <CircularProgress />
            </Box>
          ) : filteredItems.length === 0 ? (
            <Alert severity="info">
              {itemSearchTerm ? 'No items match your search.' : 'No items available.'}
            </Alert>
          ) : (
            <Box
              sx={{
                display: 'grid',
                gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)' },
                gap: 2,
                maxHeight: { md: 'calc(100vh - 400px)' },
                overflowY: 'auto',
                overflowX: 'hidden',
                pr: { md: 1 },
                minWidth: 0,
              }}
            >
              {filteredItems.map((item) => {
                const inCart = isInCart(item.id);
                const cartQty = getCartQuantity(item.id);

                return (
                  <Card
                    key={item.id}
                    variant="outlined"
                    sx={{
                      borderRadius: 2,
                      borderColor: inCart ? 'primary.main' : 'divider',
                      borderWidth: inCart ? 2 : 1,
                      transition: 'all 0.2s',
                      minWidth: 0,
                      maxWidth: '100%',
                      overflow: 'hidden',
                    }}
                  >
                    <CardActionArea
                      onClick={() => inCart ? handleRemoveFromCart(item.id) : handleAddToCart(item)}
                    >
                      <Box sx={{ p: 2, overflow: 'hidden' }}>
                        <Box
                          sx={{
                            width: 40,
                            height: 40,
                            borderRadius: 2,
                            bgcolor: inCart ? 'primary.light' : 'action.hover',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            mb: 1.5,
                          }}
                        >
                          <InventoryIcon
                            sx={{
                              fontSize: 20,
                              color: inCart ? 'primary.main' : 'action.active',
                            }}
                          />
                        </Box>
                        <Typography fontWeight={600} noWrap title={item.name}>
                          {item.name}
                        </Typography>
                        <Typography variant="caption" color="text.secondary" display="block" noWrap>
                          {item.itemType?.name || 'Uncategorized'}
                        </Typography>
                        <Typography
                          variant="body2"
                          sx={{
                            mt: 0.5,
                            color: (item.stockCount ?? 0) > 10 ? 'text.primary' : 'error.main',
                          }}
                        >
                          Available: <strong>{item.stockCount ?? 0}</strong>{' '}units
                        </Typography>
                        {inCart && (
                          <Typography
                            variant="caption"
                            color="primary.main"
                            fontWeight={600}
                            sx={{ mt: 1, display: 'block' }}
                          >
                            In cart: {cartQty}
                          </Typography>
                        )}
                      </Box>
                    </CardActionArea>
                  </Card>
                );
              })}
            </Box>
          )}
        </Box>

        {/* Right: Cart Panel */}
        <Paper
          variant="outlined"
          sx={{
            borderRadius: 2,
            position: { md: 'sticky' },
            top: { md: 16 },
            minWidth: 0,
            overflow: 'hidden',
            order: { xs: 1, md: 2 },
          }}
        >
          <Box sx={{ p: 2, borderBottom: 1, borderColor: 'divider' }}>
            <Stack direction="row" alignItems="center" spacing={1}>
              <ShoppingCartIcon color="primary" />
              <Typography fontWeight={600}>
                Delivery Items ({draftDeliveryItems.length})
              </Typography>
            </Stack>
          </Box>

          {draftDeliveryItems.length === 0 ? (
            <Box
              sx={{
                p: 4,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                color: 'text.secondary',
              }}
            >
              <ShoppingCartIcon sx={{ fontSize: 48, opacity: 0.3, mb: 1 }} />
              <Typography variant="body2" color="text.secondary">
                Your cart is empty.
              </Typography>
              <Typography variant="caption" color="text.secondary">
                Select items to add them here.
              </Typography>
            </Box>
          ) : (
            <Box sx={{ maxHeight: 400, overflowY: 'auto', overflowX: 'hidden' }}>
              {draftDeliveryItems.map((item) => (
                <Box
                  key={item.itemId}
                  sx={{
                    p: 2,
                    borderBottom: 1,
                    borderColor: 'divider',
                    '&:last-child': { borderBottom: 0 },
                    overflow: 'hidden',
                  }}
                >
                  <Stack direction="row" justifyContent="space-between" alignItems="start">
                    <Box sx={{ flex: 1, mr: 1, minWidth: 0, maxWidth: 'calc(100% - 40px)' }}>
                      <Typography fontWeight={500} noWrap title={item.itemName}>
                        {item.itemName}
                      </Typography>
                      <Typography variant="caption" color="text.secondary" noWrap display="block">
                        {item.itemTypeName || 'Uncategorized'}
                      </Typography>
                    </Box>
                    <IconButton
                      size="small"
                      onClick={() => handleRemoveFromCart(item.itemId)}
                      sx={{ color: 'error.main' }}
                    >
                      <DeleteIcon fontSize="small" />
                    </IconButton>
                  </Stack>

                  <Stack direction="row" alignItems="center" spacing={1} mt={1.5}>
                    <IconButton
                      size="small"
                      onClick={() => handleUpdateQuantity(item.itemId, -1)}
                      disabled={item.plannedQuantity <= 1}
                    >
                      <RemoveIcon fontSize="small" />
                    </IconButton>
                    <TextField
                      type="number"
                      size="small"
                      value={item.plannedQuantity}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        if (!Number.isNaN(val) && val >= 1 && val <= MAX_QUANTITY) {
                          handleSetQuantity(item.itemId, val);
                        }
                      }}
                      slotProps={{
                        htmlInput: { min: 1, max: MAX_QUANTITY, style: { textAlign: 'center' } },
                      }}
                      sx={{ width: 80 }}
                    />
                    <IconButton
                      size="small"
                      onClick={() => handleUpdateQuantity(item.itemId, 1)}
                      disabled={item.plannedQuantity >= MAX_QUANTITY}
                    >
                      <AddIcon fontSize="small" />
                    </IconButton>
                  </Stack>
                </Box>
              ))}
            </Box>
          )}
        </Paper>
      </Box>

      {/* Barcode Scanner */}
      <BarcodeScanner
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onScan={(barcode) => {
          setItemSearchTerm(barcode);
          setScannerOpen(false);
        }}
        title="Scan Item Barcode"
      />
    </Box>
  );

  // Render current step content
  const renderStepContent = () => {
    if (activeStep === 0) {
      return (
        <Stack spacing={4}>
          {renderTaskTypeStep()}
          {formData.taskType && renderTaskDetailsStep()}
        </Stack>
      );
    }
    if (activeStep === 1 && formData.taskType === 'DELIVERY') {
      return renderItemsStep();
    }
    return null;
  };

  return (
    
    <LocalizationProvider dateAdapter={AdapterDayjs} adapterLocale="en-gb">
      <Container maxWidth="lg" sx={{ py: 4 }}>
        <Stack direction="row" alignItems="center" spacing={2} mb={3}>
          <IconButton onClick={() => navigate(-1)} aria-label="Back">
            <ArrowBack />
          </IconButton>
          <Typography variant="h5" fontWeight={700}>
            Create Task
          </Typography>
        </Stack>

        {/* Stepper - only show for delivery tasks with multiple steps */}
        {formData.taskType === 'DELIVERY' && (
          <Stepper
            activeStep={activeStep}
            orientation={isMobile ? 'vertical' : 'horizontal'}
            sx={{ mb: 4 }}
          >
            {currentSteps.map((label, index) => (
              <Step key={label} completed={index < activeStep}>
                <StepLabel>{label}</StepLabel>
              </Step>
            ))}
          </Stepper>
        )}

        {/* Step Content */}
        <Paper sx={{ p: 3, mb: 3 }} elevation={1}>
          {renderStepContent()}

          {error && (
            <Alert severity="error" onClose={() => setError(null)} sx={{ mt: 3 }}>
              {error}
            </Alert>
          )}
        </Paper>

        {/* Navigation Buttons */}
        <Stack direction="row" spacing={2} justifyContent="space-between">
          <Button
            variant="outlined"
            onClick={activeStep === 0 ? () => navigate(-1) : handleBack}
            disabled={isSubmitting}
          >
            {activeStep === 0 ? 'Cancel' : 'Back'}
          </Button>

          {isLastStep ? (
            <Button
              variant="contained"
              onClick={handleSubmit}
              disabled={
                isSubmitting ||
                !formData.taskType ||
                (formData.taskType === 'DELIVERY' && draftDeliveryItems.length === 0)
              }
              startIcon={isSubmitting ? <CircularProgress size={20} color="inherit" /> : undefined}
            >
              {isSubmitting ? 'Creating...' : 'Create Task'}
            </Button>
          ) : (
            <Button
              variant="contained"
              onClick={handleNext}
              disabled={isNextDisabled()}
            >
              Next
            </Button>
          )}
        </Stack>

        <Snackbar
          open={!!success}
          autoHideDuration={3000}
         // onClose={() => setSuccess(null)}
         // anchorOrigin={{ vertical: 'top', horizontal: 'center' }}
        >
          <Alert severity="success" onClose={() => setSuccess(null)} sx={{ width: '100%' }}>
            {success}
          </Alert>
        </Snackbar>

      </Container>
    </LocalizationProvider>
  );
};

export default CreateTaskPage;
