import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  Box,
  Typography,
  TextField,
  Button,
  IconButton,
  InputAdornment,
  Container,
  Stack,
  CircularProgress,
  Alert,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Paper,
  Divider,
  useTheme,
  useMediaQuery,
  Snackbar,
  Popover,
  Tooltip,
  Menu,
  MenuItem,
  ListItemText,
  Checkbox,
} from '@mui/material';
import {
  Search as SearchIcon,
  QrCodeScanner as ScannerIcon,
  Add as AddIcon,
  Remove as RemoveIcon,
  Check as CheckIcon,
  Close as CloseIcon,
  Clear as ClearIcon,
  CalendarToday as CalendarIcon,
  FilterList as FilterListIcon,
  KeyboardArrowDown as ArrowDownIcon,
} from '@mui/icons-material';

import { useNavigate, useSearchParams } from 'react-router-dom';
import { useApiClient } from '../../contexts/useApi';
import type { Item } from '../../utils/types';
import { BarcodeScanner } from '../../components/BarcodeScanner';

function startOfWeek(d: Date): Date {
  const date = new Date(d);
  const day = date.getDay();
  const diffToMonday = (day + 6) % 7;
  date.setDate(date.getDate() - diffToMonday);
  date.setHours(0, 0, 0, 0);
  return date;
}

function addDays(d: Date, n: number): Date {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
}

function formatLong(date: Date): string {
  const day = date.getDate();
  const month = date.toLocaleString('en-GB', { month: 'long' });
  const year = date.getFullYear().toString();
  return `${day} ${month} ${year}`;
}

function monthLabelFromDate(date: Date): string {
  return date.toLocaleString('en-GB', { month: 'long', year: 'numeric' });
}

function safeISODate(date: Date): string {
  return date.toISOString().split('T')[0];
}

type ItemWithType = Item & { itemType?: { name?: string | null } | null };
type ItemWithCategoryObj = Item & { category?: { name?: string | null } | null };
type ItemWithCategoryName = Item & { categoryName?: string | null };
type ItemWithCategoryString = Item & { category?: string | null };

const getItemCategoryName = (item: Item): string => {
  const typeName = (item as ItemWithType).itemType?.name;
  if (typeName && typeof typeName === 'string') return typeName;

  const a = item as ItemWithCategoryObj;
  const b = item as ItemWithCategoryName;
  const c = item as ItemWithCategoryString;

  const byObj = a.category?.name;
  if (byObj && typeof byObj === 'string') return byObj;

  const byName = b.categoryName;
  if (byName && typeof byName === 'string') return byName;

  const byString = c.category;
  if (byString && typeof byString === 'string') return byString;

  return 'Other';
};

interface StockTakeItemState {
  itemId: number;
  expected: number;
  actualStock: number;
}

const MAX_QTY = 10000;

export const StockTakePage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const taskIdParam = searchParams.get('taskId');
  const linkedTaskId = taskIdParam ? parseInt(taskIdParam, 10) : undefined;

  const apiClient = useApiClient();
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('sm'));
  const mutedText = 'rgba(17, 24, 39, 0.55)';
  const controlBg = 'rgba(17, 24, 39, 0.06)';
  const searchBg = '#f3f4f6';
  const searchText = 'rgba(17, 24, 39, 0.45)';
  const searchRadius = 10;
  const searchRowSideWidth = 384;

  // Data State
  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // UI State
  const [searchTerm, setSearchTerm] = useState('');
  const [actualCounts, setActualCounts] = useState<Record<number, number>>({});
  const [isReviewOpen, setIsReviewOpen] = useState(false);
  const [submitLoading, setSubmitLoading] = useState(false);
  const [showSuccess, setShowSuccess] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [filterAnchor, setFilterAnchor] = useState<HTMLElement | null>(null);
  const [selectedCats, setSelectedCats] = useState<string[]>([]);
  const [qtyNotices, setQtyNotices] = useState<Record<number, string>>({});
  const noticeTimeoutsRef = useRef<Record<number, number>>({});

  // Form State
  const todayStr = new Date().toISOString().split('T')[0];
  const [dateStart, setDateStart] = useState(todayStr);
  const [dateEnd, setDateEnd] = useState(todayStr);
  const [dateError, setDateError] = useState<string | null>(null);
  const [period, setPeriod] = useState<'weekly' | 'monthly'>('weekly');
  const [weekOffset, setWeekOffset] = useState(0);
  const [monthOffset, setMonthOffset] = useState(0);
  const [customStartDate, setCustomStartDate] = useState<Date | null>(null);
  const [datePickerAnchor, setDatePickerAnchor] = useState<null | HTMLElement>(null);

  // ✅ Make the overall page non-scrollable; restore on unmount
  useEffect(() => {
    const prevHtmlOverflow = document.documentElement.style.overflow;
    const prevBodyOverflow = document.body.style.overflow;
    const prevBodyOverscroll = document.body.style.overscrollBehavior;

    document.documentElement.style.overflow = 'hidden';
    document.body.style.overflow = 'hidden';
    document.body.style.overscrollBehavior = 'none';

    return () => {
      document.documentElement.style.overflow = prevHtmlOverflow;
      document.body.style.overflow = prevBodyOverflow;
      document.body.style.overscrollBehavior = prevBodyOverscroll;
    };
  }, []);

  const fetchItems = useCallback(async () => {
    try {
      setLoading(true);
      const data = await apiClient.getItems();
      setItems(data);
      const initialCounts: Record<number, number> = {};
      data.forEach((item) => {
        initialCounts[item.id] = item.stockCount;
      });
      setActualCounts(initialCounts);
    } catch (err) {
      console.error('Failed to load items', err);
      setError('Failed to load inventory items.');
    } finally {
      setLoading(false);
    }
  }, [apiClient]);

  useEffect(() => {
    fetchItems();
  }, [fetchItems]);

  useEffect(() => {
    return () => {
      for (const id of Object.keys(noticeTimeoutsRef.current)) {
        window.clearTimeout(noticeTimeoutsRef.current[Number(id)]);
      }
    };
  }, []);

  const periodModel = React.useMemo(() => {
    const baseDate = customStartDate ? new Date(customStartDate) : new Date();
    if (period === 'monthly') {
      const start = new Date(baseDate.getFullYear(), baseDate.getMonth(), 1);
      start.setMonth(start.getMonth() + monthOffset);
      start.setHours(0, 0, 0, 0);
      const end = new Date(start.getFullYear(), start.getMonth() + 1, 0);
      end.setHours(0, 0, 0, 0);
      return {
        label: monthLabelFromDate(start),
        start,
        end,
      };
    }

    const monday = addDays(startOfWeek(baseDate), weekOffset * 7);
    const friday = addDays(monday, 4);
    return {
      label: `${formatLong(monday)} - ${formatLong(friday)}`,
      start: monday,
      end: friday,
    };
  }, [customStartDate, period, weekOffset, monthOffset]);

  useEffect(() => {
    setDateStart(safeISODate(periodModel.start));
    setDateEnd(safeISODate(periodModel.end));
    setDateError(null);
  }, [periodModel]);

  const showQtyNotice = useCallback((itemId: number, message: string) => {
    setQtyNotices((prev) => ({ ...prev, [itemId]: message }));

    const existing = noticeTimeoutsRef.current[itemId];
    if (existing) window.clearTimeout(existing);

    noticeTimeoutsRef.current[itemId] = window.setTimeout(() => {
      setQtyNotices((prev) => {
        if (!Object.prototype.hasOwnProperty.call(prev, itemId)) return prev;
        const next = { ...prev };
        delete next[itemId];
        return next;
      });
      delete noticeTimeoutsRef.current[itemId];
    }, 1500);
  }, []);

  const updateActualCount = (id: number, delta: number) => {
    setActualCounts((prev) => {
      const current = prev[id] ?? 0;
      let next = Math.max(0, current + delta);
      if (next > MAX_QTY) {
        next = MAX_QTY;
        showQtyNotice(id, `${MAX_QTY} is the max quantity allowed.`);
      }
      return { ...prev, [id]: next };
    });
  };

  const handleInputChange = (id: number, value: string) => {
    if (value === '') {
      setActualCounts((prev) => ({ ...prev, [id]: 0 }));
      return;
    }
    if (/^\d*$/.test(value)) {
      const num = parseInt(value, 10);
      if (!isNaN(num) && num >= 0) {
        if (num > MAX_QTY) {
          setActualCounts((prev) => ({ ...prev, [id]: MAX_QTY }));
          showQtyNotice(id, `${MAX_QTY} is the max quantity allowed.`);
          return;
        }
        const capped = num > MAX_QTY ? MAX_QTY : num;
        setActualCounts((prev) => ({ ...prev, [id]: capped }));
      }
    }
  };

  const handleBarcodeScan = (scannedBarcode: string) => {
    setSearchTerm(scannedBarcode);
    setScannerOpen(false);
  };

  const getDiscrepancies = useCallback(() => {
    return items.filter((item) => {
      const actual = actualCounts[item.id] ?? item.stockCount;
      return actual !== item.stockCount;
    });
  }, [items, actualCounts]);

  const discrepancyCount = getDiscrepancies().length;

  const handleSubmitStockTake = async () => {
    if (!dateStart || !dateEnd) {
      setError('Please select start and end dates');
      return;
    }
    if (dateError) {
      setError(dateError);
      return;
    }

    setSubmitLoading(true);
    try {
      const stockMovements: StockTakeItemState[] = items.map((item) => ({
        itemId: item.id,
        expected: item.stockCount,
        actualStock: actualCounts[item.id] ?? item.stockCount,
      }));

      await apiClient.createStockTake({
        stockTake: {
          dateStart: new Date(dateStart).toISOString(),
          dateEnd: new Date(dateEnd).toISOString(),
          taskId: linkedTaskId,
        },
        stockMovements,
      });

      setIsReviewOpen(false);
      setShowSuccess(true);

      window.dispatchEvent(new CustomEvent('stockMovementCreated'));
      window.dispatchEvent(new CustomEvent('stockTakeCreated'));

      setTimeout(() => {
        navigate('/tasks');
      }, 1500);
    } catch (err: unknown) {
      console.error('Stock take failed:', err);
      const errorMessage = err instanceof Error ? err.message : 'Failed to create stock take';
      setError(errorMessage);
      setIsReviewOpen(false);
    } finally {
      setSubmitLoading(false);
    }
  };

  const categories = useMemo(() => {
    const names = new Set(items.map(getItemCategoryName));
    return Array.from(names).sort((a, b) => a.localeCompare(b));
  }, [items]);

  const filteredBySearch = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return items;
    return items.filter((item) => {
      const nameOk = item.name?.toLowerCase().includes(q);
      const barcodeOk = typeof item.barcode === 'string' && item.barcode.toLowerCase().includes(q);
      return Boolean(nameOk || barcodeOk);
    });
  }, [items, searchTerm]);

  const filteredItems = useMemo(() => {
    if (selectedCats.length === 0) return filteredBySearch;
    const catSet = new Set(selectedCats);
    return filteredBySearch.filter((i) => catSet.has(getItemCategoryName(i)));
  }, [filteredBySearch, selectedCats]);

  const filterOpen = Boolean(filterAnchor);

  const openFilter = (event: React.MouseEvent<HTMLElement>) => {
    setFilterAnchor(event.currentTarget);
  };

  const closeFilter = () => setFilterAnchor(null);

  const clearAllFilters = () => setSelectedCats([]);

  const toggleCategory = (cat: string) => {
    setSelectedCats((prev) => (prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat]));
  };

  const clearSearch = () => setSearchTerm('');

  if (loading)
    return (
      <Box display="flex" justifyContent="center" alignItems="center" minHeight="50vh">
        <CircularProgress />
      </Box>
    );

  return (
    <Container
      maxWidth="lg"
      sx={{
        height: '100vh',
        overflow: 'hidden',
        display: 'flex',
        flexDirection: 'column',
        py: 4,
        pb: 4,
      }}
    >
      <Box sx={{ mb: 2, flex: '0 0 auto' }}>
        <Box sx={{ mb: 1.5, color: mutedText, fontSize: '1rem' }}>
          <Button
            variant="text"
            onClick={() => navigate('/', { state: { tab: 'tasks' } })}
            sx={{
              minWidth: 'auto',
              p: 0,
              textTransform: 'none',
              color: mutedText,
              fontWeight: 500,
              '&:hover': { background: 'transparent', color: 'rgba(17,24,39,0.75)' },
            }}
          >
            My Tasks
          </Button>
          <Box component="span" sx={{ mx: 1.25, color: 'rgba(17, 24, 39, 0.35)' }}>
            /
          </Box>
          <Box component="span" sx={{ color: 'rgba(17,24,39,0.75)', fontWeight: 650 }}>
            Stock Take
          </Box>
        </Box>

        <Typography
          sx={{
            fontSize: '1.6rem',
            fontWeight: 600,
            letterSpacing: '-0.01em',
            color: '#111827',
            lineHeight: 1.05,
          }}
        >
          Stock Take
        </Typography>
        <Typography sx={{ mt: 0.75, fontSize: '0.88rem', color: mutedText }}>
          Count items and submit a stock take.
        </Typography>
        {linkedTaskId && (
          <Typography variant="caption" sx={{ color: 'rgba(17,24,39,0.55)', display: 'block', mt: 0.5 }}>
            Linked to Task #{linkedTaskId}
          </Typography>
        )}
      </Box>

      {error && (
        <Alert severity="error" sx={{ mb: 3, flex: '0 0 auto' }} onClose={() => setError(null)}>
          {error}
        </Alert>
      )}

      <Paper sx={{ py: 2, px: 0, mb: 1.5, borderRadius: 2, boxShadow: 'none', flex: '0 0 auto' }}>
        <Stack
          direction="row"
          spacing={1}
          alignItems="center"
          sx={{
            flexWrap: 'wrap',
            rowGap: 1,
            justifyContent: 'flex-start',
            width: { xs: '100%', sm: `calc(100% - ${searchRowSideWidth}px)` },
          }}
        >
          <IconButton size="small" onClick={(e) => setDatePickerAnchor(e.currentTarget)} sx={{ color: '#6b7280' }} title="Select custom date">
            <CalendarIcon fontSize="small" />
          </IconButton>

          <Stack direction="row" spacing={0.5} alignItems="center" sx={{ justifyContent: 'flex-start' }}>
            <IconButton
              size="small"
              onClick={() => {
                if (period === 'monthly') setMonthOffset((m) => m - 1);
                else setWeekOffset((w) => w - 1);
              }}
              sx={{
                color: '#6b7280',
                '&:hover': { backgroundColor: 'transparent' },
                '&:active': { backgroundColor: 'transparent' },
              }}
            >
              ‹
            </IconButton>
            <Typography sx={{ minWidth: 220, textAlign: 'center', fontWeight: 600, color: '#111827' }}>
              {periodModel.label}
            </Typography>
            <IconButton
              size="small"
              onClick={() => {
                if (period === 'monthly') setMonthOffset((m) => m + 1);
                else setWeekOffset((w) => w + 1);
              }}
              sx={{
                color: '#6b7280',
                '&:hover': { backgroundColor: 'transparent' },
                '&:active': { backgroundColor: 'transparent' },
              }}
            >
              ›
            </IconButton>
          </Stack>

          <Button
            onClick={() => setPeriod(period === 'weekly' ? 'monthly' : 'weekly')}
            sx={{
              height: 44,
              bgcolor: '#000000',
              color: '#ffffff',
              textTransform: 'none',
              fontWeight: 600,
              borderRadius: '12px',
              px: 2.5,
              py: 1,
              minWidth: 180,
              '&:hover': { bgcolor: '#1f2937' },
            }}
          >
            {period === 'weekly' ? 'Weekly Stock Take' : 'Monthly Stock Take'}
          </Button>
        </Stack>
      </Paper>

      <Box sx={{ display: 'flex', gap: 1.5, alignItems: 'center', mb: 3, flex: '0 0 auto' }}>
        <TextField
          fullWidth
          placeholder="Search"
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          size="small"
          InputProps={{
            startAdornment: (
              <InputAdornment position="start">
                <SearchIcon sx={{ color: searchText }} fontSize="small" />
              </InputAdornment>
            ),
            endAdornment: (
              <InputAdornment position="end">
                <Stack direction="row" alignItems="center" sx={{ pr: 0.5 }}>
                  {searchTerm.trim().length > 0 && (
                    <>
                      <IconButton
                        size="small"
                        onClick={clearSearch}
                        disableRipple
                        aria-label="Clear search"
                        sx={{
                          color: searchText,
                          '&:hover': { backgroundColor: 'transparent' },
                          '&:active': { backgroundColor: 'transparent' },
                        }}
                      >
                        <ClearIcon sx={{ fontSize: 20 }} />
                      </IconButton>

                      <Box
                        aria-hidden="true"
                        sx={{
                          width: '1px',
                          height: 22,
                          mx: 1,
                          backgroundColor: 'rgba(17, 24, 39, 0.18)',
                          flexShrink: 0,
                        }}
                      />
                    </>
                  )}

                  <IconButton
                    size="small"
                    onClick={() => setScannerOpen(true)}
                    aria-label="Scan barcode"
                    disableRipple
                    sx={{
                      color: searchText,
                      '&:hover': { backgroundColor: 'transparent' },
                      '&:active': { backgroundColor: 'transparent' },
                    }}
                  >
                    <ScannerIcon sx={{ fontSize: 22 }} />
                  </IconButton>
                </Stack>
              </InputAdornment>
            ),
            sx: {
              height: 44,
              borderRadius: `${searchRadius}px`,
              background: searchBg,
              '& fieldset': { border: 'none' },
              '& input::placeholder': { color: searchText, opacity: 1 },
            },
          }}
          sx={{
            '& .MuiOutlinedInput-root': {
              bgcolor: searchBg,
              borderRadius: `${searchRadius}px`,
            },
            '& .MuiOutlinedInput-notchedOutline': { borderColor: 'transparent' },
            '&:hover .MuiOutlinedInput-notchedOutline': { borderColor: 'transparent' },
          }}
        />

        {isMobile ? (
          <Tooltip title="Filter categories">
            <IconButton
              onClick={openFilter}
              aria-label="Filter categories"
              sx={{
                width: 44,
                height: 44,
                borderRadius: 2.5,
                bgcolor: controlBg,
                color: searchText,
                '&:hover': { bgcolor: controlBg },
              }}
            >
              <FilterListIcon sx={{ fontSize: 22 }} />
            </IconButton>
          </Tooltip>
        ) : (
          <Button
            onClick={openFilter}
            variant="contained"
            disableElevation
            endIcon={
              <ArrowDownIcon
                sx={{
                  transition: 'transform 0.2s',
                  transform: filterOpen ? 'rotate(180deg)' : 'rotate(0deg)',
                  fontSize: 20,
                }}
              />
            }
            sx={{
              height: 44,
              px: 2.5,
              minWidth: 110,
              background: searchBg,
              color: searchText,
              borderRadius: 2.5,
              textTransform: 'none',
              fontWeight: 500,
              '&:hover': { background: searchBg },
              whiteSpace: 'nowrap',
            }}
          >
            Filter by
          </Button>
        )}

        <Button
          variant="contained"
          onClick={() => setIsReviewOpen(true)}
          disabled={!dateStart || !dateEnd || !!dateError}
          sx={{
            bgcolor: '#000000',
            color: '#ffffff',
            textTransform: 'none',
            fontWeight: 600,
            borderRadius: '12px',
            px: 3,
            minWidth: 160,
            height: 44,
            fontSize: '0.85rem',
            boxShadow: 'none',
            whiteSpace: 'nowrap',
            '&:hover': { bgcolor: '#1f2937', boxShadow: 'none' },
            '&.Mui-disabled': { bgcolor: '#111827', color: 'rgba(255,255,255,0.6)' },
          }}
        >
          Submit Stock Take
        </Button>

        <Menu
          anchorEl={filterAnchor}
          open={filterOpen}
          onClose={closeFilter}
          anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
          transformOrigin={{ vertical: 'top', horizontal: 'right' }}
          PaperProps={{
            sx: {
              mt: 1,
              borderRadius: 2,
              border: '1px solid #e5e7eb',
              boxShadow: '0 10px 25px rgba(0, 0, 0, 0.08)',
              minWidth: 240,
              p: 0.5,
            },
          }}
        >
          <Box
            sx={{
              px: 1,
              pt: 0.5,
              pb: 0.75,
              display: 'flex',
              justifyContent: 'space-between',
            }}
          >
            <Typography sx={{ fontSize: 13, color: 'rgba(17, 24, 39, 0.55)', fontWeight: 600 }}>
              Categories
            </Typography>
            <Button
              variant="text"
              onClick={clearAllFilters}
              disabled={selectedCats.length === 0}
              sx={{
                textTransform: 'none',
                p: 0,
                minWidth: 'auto',
                fontSize: 13,
                color: '#111827',
                fontWeight: 500,
                '&:hover': { background: 'transparent' },
                '&.Mui-disabled': { color: 'rgba(17, 24, 39, 0.35)' },
              }}
            >
              Clear All
            </Button>
          </Box>
          <Divider sx={{ mb: 0.5 }} />
          {loading ? (
            <MenuItem disabled>
              <ListItemText primary={<em>Loading categories...</em>} />
            </MenuItem>
          ) : categories.length === 0 ? (
            <MenuItem disabled>
              <ListItemText primary={<em>No categories</em>} />
            </MenuItem>
          ) : (
            categories.map((cat) => {
              const checked = selectedCats.includes(cat);
              return (
                <MenuItem key={cat} onClick={() => toggleCategory(cat)} sx={{ borderRadius: 1 }}>
                  <Checkbox
                    size="small"
                    checked={checked}
                    sx={{
                      p: 0.5,
                      mr: 1,
                      color: '#111827',
                      '&.Mui-checked': { color: '#111827' },
                    }}
                  />
                  <ListItemText primary={cat} />
                </MenuItem>
              );
            })
          )}
        </Menu>
      </Box>

      {/* ✅ Non-scroll page; only the table container scrolls */}
      <Box sx={{ flex: '1 1 auto', minHeight: 0, overflow: 'hidden' }}>
        <TableContainer
          component={Paper}
          sx={{
            borderRadius: 2,
            boxShadow: 'none',
            height: '100%',
            maxHeight: '100%',
            overflowY: 'auto',
            overscrollBehavior: 'contain',
          }}
        >
          <Table
            stickyHeader
            size={isMobile ? 'small' : 'medium'}
            sx={{
              tableLayout: 'fixed',
              width: '100%',
              '& td, & th': { border: 'none' },
            }}
          >
            <TableHead>
              <TableRow sx={{ bgcolor: searchBg }}>
                <TableCell sx={{ fontWeight: 'bold', width: isMobile ? 'auto' : '40%', bgcolor: searchBg }}>Item</TableCell>
                <TableCell align="center" sx={{ fontWeight: 'bold', width: 120, bgcolor: searchBg }}>Expected</TableCell>
                <TableCell align="center" sx={{ fontWeight: 'bold', width: 180, bgcolor: searchBg }}>Actual</TableCell>
                <TableCell align="center" sx={{ fontWeight: 'bold', width: 120, bgcolor: searchBg }}>Diff</TableCell>
              </TableRow>
            </TableHead>

            <TableBody>
              {filteredItems.map((item, idx) => {
                const expected = item.stockCount;
                const actual = actualCounts[item.id] ?? expected;
                const diff = actual - expected;
                const hasDiscrepancy = diff !== 0;
                const isLastRow = idx === filteredItems.length - 1;

                return (
                  <TableRow
                    key={item.id}
                    sx={{
                      bgcolor: hasDiscrepancy ? (diff > 0 ? 'success.50' : 'error.50') : 'transparent',
                      '& td': { borderBottom: isLastRow ? 'none' : '1px solid #e5e7eb' },
                    }}
                  >
                    <TableCell>
                      <Stack direction="row" spacing={1.5} alignItems="center">
                        <Box
                          sx={{
                            width: 40,
                            height: 40,
                            bgcolor: 'grey.200',
                            borderRadius: 1,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            flexShrink: 0,
                          }}
                        >
                          {item.imageUrl ? (
                            <Box
                              component="img"
                              src={item.imageUrl}
                              alt={item.name}
                              sx={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: 1 }}
                            />
                          ) : null}
                        </Box>
                        <Typography variant="body2" fontWeight={500} sx={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {item.name}
                        </Typography>
                      </Stack>
                    </TableCell>

                    <TableCell align="center">
                      <Typography variant="body2" color="text.secondary">
                        {expected}
                      </Typography>
                    </TableCell>

                    <TableCell align="center">
                      <Stack direction="column" alignItems="center" spacing={0.5}>
                        <Stack direction="row" alignItems="center" justifyContent="center" spacing={0.5}>
                          <IconButton
                            size="small"
                            onClick={() => updateActualCount(item.id, -1)}
                            disabled={actual <= 0}
                            sx={{ border: 1, borderColor: 'divider', width: 28, height: 28 }}
                          >
                            <RemoveIcon sx={{ fontSize: 16 }} />
                          </IconButton>

                          <TextField
                            size="small"
                            value={actual}
                            onChange={(e) => handleInputChange(item.id, e.target.value)}
                            inputProps={{ style: { textAlign: 'center', width: 60 }, inputMode: 'numeric' }}
                            sx={{
                              width: 80,
                              '& .MuiOutlinedInput-root': {
                                '& fieldset': { borderColor: 'rgba(17, 24, 39, 0.23)' },
                                '&:hover fieldset': { borderColor: 'rgba(17, 24, 39, 0.23)' },
                                '&.Mui-focused fieldset': { borderColor: 'rgba(17, 24, 39, 0.23)' },
                              },
                            }}
                          />

                          <IconButton
                            size="small"
                            onClick={() => updateActualCount(item.id, 1)}
                            sx={{
                              border: 1,
                              borderColor: 'divider',
                              bgcolor: '#000000',
                              color: 'white',
                              width: 28,
                              height: 28,
                              '&:hover': { bgcolor: '#1f2937' },
                            }}
                          >
                            <AddIcon sx={{ fontSize: 16 }} />
                          </IconButton>
                        </Stack>

                        {qtyNotices[item.id] && (
                          <Typography sx={{ fontSize: 12, fontWeight: 600, color: theme.palette.error.main }}>
                            {qtyNotices[item.id]}
                          </Typography>
                        )}
                      </Stack>
                    </TableCell>

                    <TableCell align="center">
                      <Typography
                        variant="body2"
                        fontWeight={600}
                        color={diff === 0 ? 'text.secondary' : diff > 0 ? 'success.main' : 'error.main'}
                        sx={{ display: 'inline-block', minWidth: 48, textAlign: 'center' }}
                      >
                        {diff === 0 ? '-' : diff > 0 ? `+${diff}` : diff}
                      </Typography>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </TableContainer>
      </Box>

      <Dialog open={isReviewOpen} onClose={() => setIsReviewOpen(false)} maxWidth="md" fullWidth scroll="paper">
        <DialogTitle sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <Typography variant="h6" fontWeight="bold">
            Stock Take Summary
          </Typography>
          <IconButton onClick={() => setIsReviewOpen(false)} size="small">
            <CloseIcon />
          </IconButton>
        </DialogTitle>

        <DialogContent dividers>
          <Stack spacing={2} sx={{ mb: 3 }}>
            <Box>
              <Typography variant="body2" color="text.secondary">
                Period: {dateStart} to {dateEnd}
              </Typography>
              <Typography variant="body2" color="text.secondary">
                Total Items: {items.length}
              </Typography>
              <Typography variant="body2" fontWeight={600} sx={{ color: '#111827' }}>
                Items with Discrepancies: {discrepancyCount}
              </Typography>
            </Box>
          </Stack>

          <Divider sx={{ mb: 2 }}>Discrepancies</Divider>

          {discrepancyCount === 0 ? (
            <Alert severity="success">No discrepancies found. All items match expected counts.</Alert>
          ) : (
            <TableContainer component={Paper} variant="outlined" sx={{ maxHeight: '300px', overflowY: 'auto' }}>
              <Table size="small" stickyHeader>
                <TableHead>
                  <TableRow>
                    <TableCell sx={{ fontWeight: 'bold', bgcolor: 'background.paper' }}>Item</TableCell>
                    <TableCell align="center" sx={{ fontWeight: 'bold', bgcolor: 'background.paper' }}>
                      Expected
                    </TableCell>
                    <TableCell align="center" sx={{ fontWeight: 'bold', bgcolor: 'background.paper' }}>
                      Actual
                    </TableCell>
                    <TableCell align="center" sx={{ fontWeight: 'bold', bgcolor: 'background.paper' }}>
                      Difference
                    </TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {getDiscrepancies().map((item) => {
                    const expected = item.stockCount;
                    const actual = actualCounts[item.id] ?? expected;
                    const diff = actual - expected;

                    return (
                      <TableRow key={item.id}>
                        <TableCell>{item.name}</TableCell>
                        <TableCell align="center" sx={{ color: 'text.secondary' }}>
                          {expected}
                        </TableCell>
                        <TableCell align="center">{actual}</TableCell>
                        <TableCell
                          align="center"
                          sx={{
                            color: diff > 0 ? 'success.main' : 'error.main',
                            fontWeight: 'bold',
                          }}
                        >
                          {diff > 0 ? `+${diff}` : diff}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </TableContainer>
          )}
        </DialogContent>

        <DialogActions
          sx={{
            p: 2,
            justifyContent: 'space-between',
            flexDirection: isMobile ? 'column-reverse' : 'row',
            gap: 2,
          }}
        >
          <Button onClick={() => setIsReviewOpen(false)} color="inherit" variant="outlined" fullWidth={isMobile}>
            Cancel
          </Button>

          <Button
            variant="contained"
            onClick={handleSubmitStockTake}
            disabled={submitLoading}
            endIcon={submitLoading ? <CircularProgress size={20} color="inherit" /> : <CheckIcon />}
            fullWidth={isMobile}
            sx={{
              bgcolor: '#000000',
              color: '#ffffff',
              textTransform: 'none',
              '&:hover': { bgcolor: '#1f2937' },
              '&.Mui-disabled': { bgcolor: '#111827', color: 'rgba(255,255,255,0.6)' },
            }}
          >
            Confirm Stock Take
          </Button>
        </DialogActions>
      </Dialog>

      <Popover
        open={Boolean(datePickerAnchor)}
        anchorEl={datePickerAnchor}
        onClose={() => setDatePickerAnchor(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
        transformOrigin={{ vertical: 'top', horizontal: 'center' }}
      >
        <Box sx={{ p: 2, minWidth: 280 }}>
          <Typography variant="subtitle2" sx={{ mb: 2, fontWeight: 600, textAlign: 'center' }}>
            {new Date(customStartDate || new Date()).toLocaleString('en-GB', { month: 'long', year: 'numeric' })}
          </Typography>

          {period === 'weekly' ? (
            <>
              <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 0.5, mb: 2 }}>
                {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((day) => (
                  <Box key={day} sx={{ textAlign: 'center', py: 1, fontSize: '12px', fontWeight: 600, color: '#6b7280' }}>
                    {day}
                  </Box>
                ))}
                {(() => {
                  const today = new Date();
                  const displayDate = customStartDate || today;
                  const year = displayDate.getFullYear();
                  const month = displayDate.getMonth();
                  const firstDay = new Date(year, month, 1).getDay();
                  const daysInMonth = new Date(year, month + 1, 0).getDate();
                  const days: React.ReactNode[] = [];

                  for (let i = 0; i < firstDay; i++) {
                    days.push(<Box key={`empty-${i}`} />);
                  }

                  for (let day = 1; day <= daysInMonth; day++) {
                    const date = new Date(year, month, day);
                    const isToday = date.toDateString() === today.toDateString();
                    const isSelected = customStartDate ? date.toDateString() === customStartDate.toDateString() : isToday;

                    days.push(
                      <Box
                        key={day}
                        onClick={() => {
                          setCustomStartDate(date);
                          setWeekOffset(0);
                          setMonthOffset(0);
                          setDatePickerAnchor(null);
                        }}
                        sx={{
                          textAlign: 'center',
                          py: 1,
                          cursor: 'pointer',
                          borderRadius: '4px',
                          bgcolor: isSelected ? '#000000' : 'transparent',
                          color: isSelected ? '#ffffff' : '#111827',
                          '&:hover': { bgcolor: isSelected ? '#1f2937' : '#e5e7eb' },
                          fontSize: '14px',
                        }}
                      >
                        {day}
                      </Box>
                    );
                  }

                  return days;
                })()}
              </Box>
            </>
          ) : (
            <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 1, mb: 2 }}>
              {['January','February','March','April','May','June','July','August','September','October','November','December'].map(
                (monthName, index) => {
                  const displayDate = customStartDate || new Date();
                  const year = displayDate.getFullYear();
                  const today = new Date();
                  const isCurrentMonth = today.getMonth() === index && today.getFullYear() === year;
                  const isSelected = customStartDate
                    ? customStartDate.getMonth() === index && customStartDate.getFullYear() === year
                    : isCurrentMonth;

                  return (
                    <Box
                      key={monthName}
                      onClick={() => {
                        const newDate = new Date(year, index, 1);
                        setCustomStartDate(newDate);
                        setWeekOffset(0);
                        setMonthOffset(0);
                        setDatePickerAnchor(null);
                      }}
                      sx={{
                        textAlign: 'center',
                        py: 1.5,
                        cursor: 'pointer',
                        borderRadius: '4px',
                        bgcolor: isSelected ? '#000000' : 'transparent',
                        color: isSelected ? '#ffffff' : '#111827',
                        '&:hover': { bgcolor: isSelected ? '#1f2937' : '#e5e7eb' },
                        fontSize: '14px',
                        fontWeight: 500,
                      }}
                    >
                      {monthName.substring(0, 3)}
                    </Box>
                  );
                }
              )}
            </Box>
          )}
        </Box>
      </Popover>

      <Snackbar open={showSuccess} autoHideDuration={2000} onClose={() => setShowSuccess(false)}>
        <Alert severity="success">Stock Take Completed Successfully!</Alert>
      </Snackbar>

      <BarcodeScanner
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onScan={handleBarcodeScan}
        title="Scan Item Barcode"
      />
    </Container>
  );
};
