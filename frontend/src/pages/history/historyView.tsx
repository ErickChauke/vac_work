import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { useApi } from '../../contexts/useApi';
import {
  Box,
  Button,
  TextField,
  IconButton,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Paper,
  Collapse,
  Stack,
  Typography,
  InputAdornment,
  Chip,
  Alert,
  Popover,
  Checkbox,
  FormControlLabel,
  Divider
} from '@mui/material';
import QrIcon from '@mui/icons-material/QrCodeScanner';
import SearchIcon from '@mui/icons-material/Search';
import ClearIcon from '@mui/icons-material/Clear';
import DownloadIcon from '@mui/icons-material/Download';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import ExpandLessIcon from '@mui/icons-material/ExpandLess';
import CalendarIcon from '@mui/icons-material/CalendarToday';
import ChevronLeftIcon from '@mui/icons-material/ChevronLeft';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { BarcodeScanner } from '../../components/BarcodeScanner';

// --- Types ---
interface HistoryDetail {
  user: string;
  action: 'Added' | 'Removed' | string;
  qty: number;
  reason: string;
  timestamp: string;
}

interface HistoryItem {
  item: string;
  category?: string; // Optional category field
  vendor?: string;
  start: number;
  mon?: number | string | null;
  tue?: number | string | null;
  wed?: number | string | null;
  thu?: number | string | null;
  fri?: number | string | null;
  monClosing?: number;
  tueClosing?: number;
  wedClosing?: number;
  thuClosing?: number;
  friClosing?: number;
  expected: number;
  actual: number;
  details?: HistoryDetail[];
}

declare global {
  interface Window {
    SMS_DATA?: {
      history?: HistoryItem[];
    };
  }
}

// --- Helpers ---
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
  const month = date.toLocaleString('en-GB', { month: 'short' });
  const year = date.getFullYear().toString();
  return `${day} ${month} ${year}`;
}

function monthLabelFromDate(date: Date): string {
  return date.toLocaleString('en-GB', { month: 'long', year: 'numeric' });
}

function safeISODate(date: Date): string {
  return date.toISOString().split('T')[0];
}

// Helper to guess category if missing from API
function assignCategory(itemName: string): string {
  const lower = itemName.toLowerCase();
  if (lower.match(/(tea|coffee|water|juice|drink|soda|coke|pepsi|beverage|liquid)/)) return 'Beverage';
  if (lower.match(/(chocolate|candy|sweet|bar|sugar|gum|lollipop)/)) return 'Candy & Chocolate';
  if (lower.match(/(rice|flour|oil|pasta|bean|canned|sauce|soup|noodle)/)) return 'Food Supply';
  if (lower.match(/(sandwich|apple|fruit|veg|bread|milk|egg|meat|chicken|yogurt|cheese)/)) return 'Perishable Food';
  return 'Snack'; // Default fallback ensures visibility
}

function generatePDF(data: HistoryItem[], weekLabel: string) {
  const doc = new jsPDF('landscape');

  doc.setFontSize(11);
  doc.setTextColor(0, 0, 0);
  doc.setFont('helvetica', 'bold');

  // PDF CHANGE: Only showing the Period, removed the Filters text on the right
  doc.text(`Period: ${weekLabel}`, 14, 15);

  const headers = [
    [
      'Item',
      'Category',
      'Opening',
      'Mon',
      'Tue',
      'Wed',
      'Thu',
      'Fri',
      'Expected',
      'Closing',
    ],
  ];

  const rows = data.map((r) => [
    r.item,
    r.category || '-',
    r.start,
    String(r.mon ?? '-'),
    String(r.tue ?? '-'),
    String(r.wed ?? '-'),
    String(r.thu ?? '-'),
    String(r.fri ?? '-'),
    r.expected,
    r.actual,
  ]);

  autoTable(doc, {
    head: headers,
    body: rows,
    startY: 22,
    tableWidth: 'auto',
    styles: {
      fontSize: 8,
      cellPadding: 2,
      halign: 'center',
      valign: 'middle',
      textColor: [0, 0, 0],
      lineColor: [0, 0, 0],
      lineWidth: 0.3,
      overflow: 'linebreak',
    },
    headStyles: {
      fillColor: [159, 141, 139],
      fontStyle: 'bold',
      halign: 'center',
      textColor: [0, 0, 0],
      minCellHeight: 10,
    },
    columnStyles: {
      0: { cellWidth: 'auto', halign: 'left', minCellWidth: 30 },
      1: { cellWidth: 'auto', halign: 'left', minCellWidth: 25 },
    },
    margin: { left: 14, right: 14 },
  });

  return doc;
}

interface RowState {
  [key: string]: {
    expanded: boolean;
    showingCount: number;
  };
}

const CATEGORY_LIST = ['Beverage', 'Candy & Chocolate', 'Food Supply', 'Perishable Food', 'Snack'];

export const HistoryView: React.FC = () => {
  const { apiClient } = useApi();
  const [data, setData] = useState<HistoryItem[]>([]);

  // Filter States
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
  const [filterAnchor, setFilterAnchor] = useState<null | HTMLElement>(null);

  // Time Period States
  const [period] = useState<'weekly' | 'monthly'>('weekly');
  const [weekOffset, setWeekOffset] = useState(0);
  const [monthOffset, setMonthOffset] = useState(0);
  const [customStartDate, setCustomStartDate] = useState<Date | null>(null);
  const [datePickerAnchor, setDatePickerAnchor] = useState<null | HTMLElement>(null);

  // UI States
  const [rowStates, setRowStates] = useState<RowState>({});
  const [scannerOpen, setScannerOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isInitialLoading, setIsInitialLoading] = useState(true);
  const [, setIsUpdating] = useState(false);

  // Calendar Calculation Helper
  const getCalendarDays = (baseDate: Date) => {
    const year = baseDate.getFullYear();
    const month = baseDate.getMonth();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const startDay = new Date(year, month, 1).getDay(); // 0 is Sunday
    return { daysInMonth, startDay, year, month };
  };

  const fetchHistoryData = useCallback(async (isInitial: boolean = false) => {
    if (!apiClient) return;

    try {
      setError(null);
      if (isInitial) {
        setIsInitialLoading(true);
      } else {
        setIsUpdating(true);
      }

      const rawData = await apiClient.getHistory();

      const enrichedData = rawData.map(item => ({
        ...item,
        category: assignCategory(item.item)
      }));

      setData(enrichedData);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load history data');
    } finally {
      if (isInitial) {
        setIsInitialLoading(false);
      } else {
        setIsUpdating(false);
      }
    }
  }, [apiClient]);

  useEffect(() => {
    fetchHistoryData(true);
  }, [fetchHistoryData]);

  useEffect(() => {
    const handleVisibilityChange = () => {
      if (!document.hidden) fetchHistoryData(false);
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, [fetchHistoryData]);

  const viewModel = useMemo(() => {
    const baseDate = customStartDate || new Date();

    // 1. Filter by Search
    let filtered = data;
    if (searchTerm.trim()) {
      const searchLower = searchTerm.toLowerCase();
      filtered = filtered.filter((r) =>
        r.item.toLowerCase().includes(searchLower)
      );
    }

    // 2. Filter by Category
    if (selectedCategories.length > 0) {
      filtered = filtered.filter(item => 
        item.category && selectedCategories.includes(item.category)
      );
    }

    // 3. Process Balance Logic
    const processed = filtered.map((item) => {
      const closingBalance = item.actual;
      const hasDiscrepancy = closingBalance !== item.expected;
      return {
        ...item,
        displayClosingBalance: closingBalance,
        hasDiscrepancy,
        discrepancy: closingBalance - item.expected,
      };
    });

    let label: string;
    let periodLabel: string;
    let fileAnchor: Date;

    if (period === 'monthly') {
      const firstOfTargetMonth = new Date(
        baseDate.getFullYear(),
        baseDate.getMonth() + monthOffset,
        1
      );
      firstOfTargetMonth.setHours(0, 0, 0, 0);
      label = monthLabelFromDate(firstOfTargetMonth);
      periodLabel = 'Monthly Overview';
      fileAnchor = firstOfTargetMonth;
    } else {
      const monday = addDays(startOfWeek(baseDate), weekOffset * 7);
      const friday = addDays(monday, 4);
      label = `${formatLong(monday)} - ${formatLong(friday)}`;
      periodLabel = 'Weekly Overview';
      fileAnchor = monday;
    }

    return { filtered: processed, label, periodLabel, fileAnchor, baseDate };
  }, [data, searchTerm, selectedCategories, period, weekOffset, monthOffset, customStartDate]);

  const handleToggleCategory = (category: string) => {
    setSelectedCategories(prev => {
      if (prev.includes(category)) return prev.filter(c => c !== category);
      return [...prev, category];
    });
  };

  const handleClearCategories = () => {
    setSelectedCategories([]);
  };

  const handleToggleDetails = useCallback((itemName: string) => {
    setRowStates((prev) => {
      const state = prev[itemName] || { expanded: false, showingCount: 3 };
      return {
        ...prev,
        [itemName]: {
          ...state,
          expanded: !state.expanded,
          showingCount: !state.expanded ? 3 : state.showingCount,
        },
      };
    });
  }, []);

  const handleShowMore = useCallback((itemName: string, total: number) => {
    setRowStates((prev) => {
      const state = prev[itemName] || { expanded: true, showingCount: 3 };
      const isShowingAll = state.showingCount === total;
      return {
        ...prev,
        [itemName]: {
          ...state,
          showingCount: isShowingAll ? 3 : total,
        },
      };
    });
  }, []);

  const handleDownload = useCallback(() => {
    const pdf = generatePDF(
      viewModel.filtered,
      viewModel.label
    );
    pdf.save(`history_${period}_${safeISODate(viewModel.fileAnchor)}.pdf`);
  }, [viewModel, period]);

  const handleBarcodeScan = (barcode: string) => {
    setSearchTerm(barcode);
    setScannerOpen(false);
  };

  const renderDeltaValue = (value: number | string | null | undefined): React.ReactNode => {
    if (value === '-' || value === null || value === undefined) return '-';
    const n = Number(value);
    if (!Number.isFinite(n)) return '-';
    if (n > 0) return <Chip label={`↑ ${n}`} size="small" sx={{ color: '#047857', fontWeight: 600, border: 'none', bgcolor: 'transparent' }} />;
    if (n < 0) return <Chip label={`↓ ${Math.abs(n)}`} size="small" sx={{ color: '#dc2626', fontWeight: 600, border: 'none', bgcolor: 'transparent' }} />;
    return <Chip label="0" size="small" sx={{ bgcolor: 'transparent', border: 'none' }} />;
  };

  // Prepare calendar data
  const { daysInMonth, startDay, year, month } = getCalendarDays(viewModel.baseDate);

  const handleDayClick = (day: number) => {
    const newDate = new Date(year, month, day);
    setCustomStartDate(newDate);
    setDatePickerAnchor(null);
  };

  return (
    <Box sx={{
      height: '100vh', display: 'flex', flexDirection: 'column', bgcolor: '#ffffff', overflow: 'hidden'
    }}>
      <style>{`
        @keyframes dots {
          0%, 20% { content: "."; }
          40% { content: ".."; }
          60% { content: "..."; }
          80%, 100% { content: ""; }
        }
        span[style*="animation: dots"] {
          animation: dots 1.5s steps(4, end) infinite;
        }
      `}</style>

      {/* Page Content Container */}
      <Box sx={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, px: { xs: 2, md: 4 }, py: 3, overflow: 'hidden' }}>

        {/* Header Title */}
        <Box sx={{ mb: 3, flexShrink: 0 }}>
          <Typography variant="h4" sx={{ fontWeight: 700, mb: 1, color: '#111827', fontSize: { xs: '1.5rem', md: '2.125rem' } }}>
            History
          </Typography>
          <Typography variant="body2" sx={{ color: '#9ca3af' }}>
            Review stock movement history
          </Typography>
        </Box>

        {/* Error Alert */}
        {error && (
          <Alert severity="error" onClose={() => setError(null)} sx={{ mb: 2, flexShrink: 0 }}>
            {error}
          </Alert>
        )}

        {/* CONTROLS: Weekly Calendar & Download - CENTERED */}
        <Stack
          direction="row" 
          alignItems="center" 
          justifyContent="center" 
          spacing={{ xs: 1, md: 2 }}
          sx={{ 
            mb: 2, 
            width: '100%',
            flexWrap: 'nowrap',
            flexShrink: 0 
          }}
        >
          {/* Calendar Controls Group */}
          <Box sx={{ display: 'flex', alignItems: 'center' }}>
            <IconButton
              size="small"
              onClick={(e) => setDatePickerAnchor(e.currentTarget)}
              sx={{ color: '#6b7280', p: { xs: 0.5, md: 1 } }}
              title="Select custom date"
            >
              <CalendarIcon fontSize="small" />
            </IconButton>
            <IconButton
              size="small"
              onClick={() => {
                if (period === 'monthly') setMonthOffset(m => m - 1);
                else setWeekOffset(w => w - 1);
              }}
              sx={{ color: '#6b7280', p: { xs: 0.5, md: 1 } }}
            >
              <ChevronLeftIcon fontSize="small" />
            </IconButton>

            <Typography
              sx={{
                minWidth: { xs: 'auto', md: 250 },
                textAlign: 'center', 
                fontWeight: 600, 
                color: '#111827',
                fontSize: { xs: '0.8rem', md: '1rem' },
                mx: { xs: 1, md: 0 }
              }}
            >
              {viewModel.label}
            </Typography>

            <IconButton
              size="small"
              onClick={() => {
                if (period === 'monthly') setMonthOffset(m => m + 1);
                else setWeekOffset(w => w + 1);
              }}
              sx={{ color: '#6b7280', p: { xs: 0.5, md: 1 } }}
            >
              <ChevronRightIcon fontSize="small" />
            </IconButton>
          </Box>

          {/* Download Button */}
          <Button
            variant="text"
            size="small"
            startIcon={<DownloadIcon />}
            onClick={handleDownload}
            sx={{
              color: '#111827',
              borderRadius: '8px', 
              minWidth: 'auto', 
              px: { xs: 1, md: 2 }
            }}
          >
            <Box component="span" sx={{ display: { xs: 'none', sm: 'inline' } }}>Download</Box>
          </Button>
        </Stack>

        {/* CONTROLS: Search and Filter */}
        <Stack
          direction="row"
          spacing={1}
          sx={{ mb: 3, flexShrink: 0, width: '100%' }}
          alignItems="center"
        >
          {/* Search */}
          <TextField
            placeholder="Search"
            size="small"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            InputProps={{
              startAdornment: (
                <InputAdornment position="start">
                  <SearchIcon sx={{ color: '#9ca3af' }} fontSize="small" />
                </InputAdornment>
              ),
              endAdornment: (
                <InputAdornment position="end">
                  <Stack direction="row" alignItems="center" sx={{ pr: 0.5 }}>
                    {searchTerm && (
                      <IconButton
                        size="small"
                        onClick={() => setSearchTerm('')}
                        edge="end"
                        sx={{ color: '#9ca3af' }}
                      >
                        <ClearIcon fontSize="small" />
                      </IconButton>
                    )}
                    <IconButton
                      size="small"
                      onClick={() => setScannerOpen(true)}
                      title="Scan barcode"
                      sx={{ color: '#9ca3af', '&:hover': { color: '#6b7280' } }}
                    >
                      <QrIcon sx={{ fontSize: 20 }} />
                    </IconButton>
                  </Stack>
                </InputAdornment>
              ),
            }}
            sx={{
              flex: 1,
              minWidth: 0, 
                '& .MuiOutlinedInput-root': {
                  bgcolor: '#f3f4f6',
                  borderRadius: '12px',
                '& fieldset': { border: 'none' },
                '&:hover fieldset': { border: 'none' },
              },
            }}
          />

          {/* Filter By Button */}
          <Box>
            <Button
              onClick={(e) => setFilterAnchor(e.currentTarget)}
              endIcon={filterAnchor ? <ExpandLessIcon /> : <ExpandMoreIcon />}
              sx={{
                bgcolor: '#f3f4f6',
                    color: '#6b7280',
                    textTransform: 'none',
                    fontWeight: 500,
                    borderRadius: '12px',
                    whiteSpace: 'nowrap',
                    height: '40px',
                    px: 2,
                '&:hover': { bgcolor: '#e5e7eb' },
              }}
            >
              Filter by
            </Button>

            {/* Filter Popover */}
            <Popover
              open={!!filterAnchor}
              anchorEl={filterAnchor}
              onClose={() => setFilterAnchor(null)}
              anchorOrigin={{
                vertical: 'bottom',
                horizontal: 'right',
              }}
              transformOrigin={{
                vertical: 'top',
                horizontal: 'right',
              }}
              PaperProps={{
                sx: {
                  width: 250,
                  p: 0,
                  mt: 1,
                  borderRadius: 2,
                  boxShadow: '0px 4px 12px rgba(0,0,0,0.1)',
                  border: '1px solid #e5e7eb'
                }
              }}
            >
              <Box sx={{ p: 2 }}>
                <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1 }}>
                  <Typography variant="subtitle2" sx={{ fontWeight: 600, color: '#9ca3af' }}>
                    Categories
                  </Typography>
                  <Typography
                    variant="caption"
                    onClick={handleClearCategories}
                    sx={{
                      cursor: 'pointer',
                      color: '#9ca3af',
                      '&:hover': { color: '#6b7280' }
                    }}
                  >
                    Clear All
                  </Typography>
                </Stack>
                <Divider sx={{ my: 1 }} />
                <Stack spacing={0.5}>
                  {CATEGORY_LIST.map((cat) => (
                    <FormControlLabel
                      key={cat}
                      control={
                        <Checkbox
                          checked={selectedCategories.includes(cat)}
                          onChange={() => handleToggleCategory(cat)}
                          size="small"
                          sx={{
                            color: '#d1d5db',
                            '&.Mui-checked': { color: '#111827' },
                          }}
                        />
                      }
                      label={
                        <Typography variant="body2" sx={{ color: '#111827' }}>
                          {cat}
                        </Typography>
                      }
                      sx={{ ml: 0 }}
                    />
                  ))}
                </Stack>
              </Box>
            </Popover>
          </Box>
        </Stack>

        {/* Table Container */}
        <Box sx={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', mb: 0 }}>
          <Paper sx={{
            overflowY: 'auto',
            overflowX: 'auto',
            borderRadius: 1,
            bgcolor: '#ffffff',
            boxShadow: 'none',
            flex: 1,
            minHeight: 0,
            scrollBehavior: 'smooth',
            scrollbarWidth: 'thin',
            scrollbarColor: '#d1d5db transparent',
            '&::-webkit-scrollbar': {
              width: '6px',
            },
            '&::-webkit-scrollbar-track': {
              background: 'transparent',
            },
            '&::-webkit-scrollbar-thumb': {
              background: '#d1d5db',
              borderRadius: '3px',
              '&:hover': {
                background: '#9ca3af',
              }
            }
          }}>
        <Table sx={{ '& td, & th': { border: 'none' } }} stickyHeader>
          <TableHead>
            <TableRow sx={{ bgcolor: '#f9fafb' }}>
              <TableCell sx={{ fontWeight: 700, color: '#374151', fontSize: '13px', bgcolor: '#f9fafb', position: 'sticky', top: 0, zIndex: 1 }}>Item</TableCell>
              <TableCell align="center" sx={{ fontWeight: 700, color: '#374151', fontSize: '13px', bgcolor: '#f9fafb', position: 'sticky', top: 0, zIndex: 1 }}>Opening Balance</TableCell>
              <TableCell align="center" sx={{ fontWeight: 700, color: '#374151', fontSize: '13px', bgcolor: '#f9fafb', position: 'sticky', top: 0, zIndex: 1 }}>Mon</TableCell>
              <TableCell align="center" sx={{ fontWeight: 700, color: '#374151', fontSize: '13px', bgcolor: '#f9fafb', position: 'sticky', top: 0, zIndex: 1 }}>Tue</TableCell>
              <TableCell align="center" sx={{ fontWeight: 700, color: '#374151', fontSize: '13px', bgcolor: '#f9fafb', position: 'sticky', top: 0, zIndex: 1 }}>Wed</TableCell>
              <TableCell align="center" sx={{ fontWeight: 700, color: '#374151', fontSize: '13px', bgcolor: '#f9fafb', position: 'sticky', top: 0, zIndex: 1 }}>Thur</TableCell>
              <TableCell align="center" sx={{ fontWeight: 700, color: '#374151', fontSize: '13px', bgcolor: '#f9fafb', position: 'sticky', top: 0, zIndex: 1 }}>Fri</TableCell>
              <TableCell align="center" sx={{ fontWeight: 700, color: '#374151', fontSize: '13px', bgcolor: '#f9fafb', position: 'sticky', top: 0, zIndex: 1 }}>Expected Balance</TableCell>
              <TableCell align="center" sx={{ fontWeight: 700, color: '#374151', fontSize: '13px', bgcolor: '#f9fafb', position: 'sticky', top: 0, zIndex: 1 }}>Closing Balance</TableCell>
              <TableCell sx={{ bgcolor: '#f9fafb', position: 'sticky', top: 0, zIndex: 1 }} />
            </TableRow>
          </TableHead>
          <TableBody>
                {isInitialLoading ? (
                  <TableRow>
                    <TableCell colSpan={10} sx={{ textAlign: 'center', py: 4, color: '#9ca3af' }}>
                      <Typography sx={{ fontSize: '15px', fontWeight: 500 }}>
                        Loading<span style={{ animation: 'dots 1.5s steps(4, end) infinite' }}>...</span>
                      </Typography>
                    </TableCell>
                  </TableRow>
                ) : viewModel.filtered.length === 0 ? (
              <TableRow>
                      <TableCell colSpan={10} sx={{ textAlign: 'center', py: 4, color: '#9ca3af' }}>
                  No items found
                </TableCell>
              </TableRow>
            ) : (
              viewModel.filtered.map((item, idx) => {
                const rowState = rowStates[item.item] || { expanded: false, showingCount: 3 };
                const details = item.details || [];
                const visibleDetails = details.slice(0, rowState.showingCount);

                return (
                  <React.Fragment key={idx}>
                    <TableRow
                      sx={{
                        bgcolor: '#ffffff',
                        '&:hover': { bgcolor: '#f9fafb' },
                        cursor: 'pointer',
                      }}
                      onClick={() => handleToggleDetails(item.item)}
                    >
                      <TableCell sx={{ color: '#111827', py: 2 }}>
                        <Typography sx={{ fontWeight: 600, fontSize: '15px' }}>{item.item}</Typography>
                        {item.category && (
                          <Typography variant="caption" sx={{ color: '#9ca3af', display: 'block', fontSize: '11px' }}>{item.category}</Typography>
                        )}
                        <Typography variant="caption" sx={{ color: '#9ca3af', fontSize: '12px', textDecoration: 'underline', cursor: 'pointer' }}>
                          See more details
                        </Typography>
                      </TableCell>
                      <TableCell align="center" sx={{ color: '#2563eb', fontWeight: 700, py: 2, fontSize: '15px' }}>
                        {item.start}
                      </TableCell>
                      <TableCell align="center" sx={{ py: 2 }}>{renderDeltaValue(item.mon)}</TableCell>
                      <TableCell align="center" sx={{ py: 2 }}>{renderDeltaValue(item.tue)}</TableCell>
                      <TableCell align="center" sx={{ py: 2 }}>{renderDeltaValue(item.wed)}</TableCell>
                      <TableCell align="center" sx={{ py: 2 }}>{renderDeltaValue(item.thu)}</TableCell>
                      <TableCell align="center" sx={{ py: 2 }}>{renderDeltaValue(item.fri)}</TableCell>
                      <TableCell align="center" sx={{ color: '#374151', fontWeight: 600, py: 2, fontSize: '15px' }}>
                        {item.displayClosingBalance}
                      </TableCell>
                      <TableCell
                        align="center"
                        sx={{
                          fontWeight: 700,
                          color: item.hasDiscrepancy ? '#f59e0b' : '#2563eb',
                          py: 2,
                          fontSize: '15px',
                        }}
                      >
                        {item.expected}
                      </TableCell>
                    </TableRow>

                    <TableRow>
                      <TableCell colSpan={10} sx={{ padding: 0 }}>
                        <Collapse in={rowState.expanded} timeout="auto" unmountOnExit>
                          <Box sx={{ p: 2, bgcolor: '#ffffff' }}>
                            <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 2, color: '#111827' }}>
                              Activity Details
                            </Typography>
                            <Stack spacing={1}>
                              {visibleDetails.map((detail, idx) => (
                                <Box
                                  key={idx}
                                  sx={{
                                    p: 1.5,
                                    bgcolor: '#ffffff',
                                    border: 'none',
                                    borderRadius: 1,
                                  }}
                                >
                                  <Stack direction="row" spacing={1} sx={{ mb: 0.5 }} alignItems="center">
                                    <Typography variant="body2" sx={{ fontWeight: 600, color: '#111827' }}>
                                      {detail.user}
                                    </Typography>
                                    <Chip
                                      label={`${detail.action} ${Math.abs(detail.qty)}`}
                                      size="small"
                                      color={detail.action === 'Added' ? 'success' : 'error'}
                                      variant="outlined"
                                      sx={{ height: '20px', fontSize: '12px' }}
                                    />
                                  </Stack>
                                  <Typography variant="caption" sx={{ color: '#6b7280', display: 'block' }}>
                                    {detail.reason}
                                  </Typography>
                                  <Typography variant="caption" sx={{ display: 'block', color: '#d1d5db' }}>
                                    {detail.timestamp}
                                  </Typography>
                                </Box>
                              ))}
                            </Stack>

                            {details.length > 3 && (
                              <Button
                                size="small"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleShowMore(item.item, details.length);
                                }}
                                sx={{ mt: 2, color: '#479da5', fontWeight: 600 }}
                              >
                                {rowState.showingCount === 3
                                  ? `Show More (${details.length - 3} more)`
                                  : 'Show Less'}
                              </Button>
                            )}
                          </Box>
                        </Collapse>
                      </TableCell>
                    </TableRow>
                  </React.Fragment>
                );
              })
            )}
          </TableBody>
        </Table>
          </Paper>
        </Box>
      </Box>

      {/* Footer Legend */}
      <Stack
        direction="row"
        spacing={3}
        sx={{ 
          mt: 0, 
          flexWrap: 'nowrap',
          overflowX: 'auto',
          alignItems: 'center', 
          borderTop: '1px solid #e5e7eb', 
          px: { xs: 2, md: 4 },
          py: 2, 
          bgcolor: '#ffffff', 
          flexShrink: 0,
          'scrollbarWidth': 'none',
          '&::-webkit-scrollbar': { display: 'none' }
        }}
      >
        <Stack direction="row" spacing={1} alignItems="center" sx={{ whiteSpace: 'nowrap' }}>
          <Box sx={{ width: 10, height: 10, bgcolor: '#10b981', borderRadius: '50%' }} />
          <Typography variant="body2" sx={{ color: '#4b5563', fontSize: '13px', fontWeight: 500 }}>
            Stock Added
          </Typography>
        </Stack>
        <Stack direction="row" spacing={1} alignItems="center" sx={{ whiteSpace: 'nowrap' }}>
          <Box sx={{ width: 10, height: 10, bgcolor: '#ef4444', borderRadius: '50%' }} />
          <Typography variant="body2" sx={{ color: '#4b5563', fontSize: '13px', fontWeight: 500 }}>
            Stock Removed
          </Typography>
        </Stack>
        <Stack direction="row" spacing={1} alignItems="center" sx={{ whiteSpace: 'nowrap' }}>
          <Box sx={{ width: 10, height: 10, bgcolor: '#f59e0b', borderRadius: '50%' }} />
          <Typography variant="body2" sx={{ color: '#4b5563', fontSize: '13px', fontWeight: 500 }}>
            Stock Discrepancy
          </Typography>
        </Stack>
        <Typography variant="body2" sx={{ ml: 'auto', color: '#111827', fontWeight: 600, fontSize: '13px', whiteSpace: 'nowrap' }}>
          Total Items: <strong>{viewModel.filtered.length}</strong>
        </Typography>
      </Stack>

      {/* Barcode Scanner */}
      <BarcodeScanner
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onScan={handleBarcodeScan}
        title="Scan Barcode"
      />

      {/* Date Picker Popover */}
      <Popover
        open={Boolean(datePickerAnchor)}
        anchorEl={datePickerAnchor}
        onClose={() => setDatePickerAnchor(null)}
        anchorOrigin={{
          vertical: 'bottom',
          horizontal: 'center',
        }}
        transformOrigin={{
          vertical: 'top',
          horizontal: 'center',
        }}
      >
        <Box sx={{ p: 2, minWidth: 280 }}>
          <Typography variant="subtitle2" sx={{ mb: 2, fontWeight: 600, textAlign: 'center' }}>
            {new Date(viewModel.baseDate).toLocaleString('en-GB', {
              month: 'long',
              year: 'numeric'
            })}
          </Typography>

          {period === 'weekly' ? (
            <>
              <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 0.5, mb: 2 }}>
                {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((day) => (
                  <Box key={day} sx={{ textAlign: 'center', py: 1, fontSize: '12px', fontWeight: 600, color: '#9ca3af' }}>
                    {day}
                  </Box>
                ))}

                {/* Empty cells for start padding */}
                {Array.from({ length: startDay }).map((_, i) => (
                  <Box key={`empty-${i}`} />
                ))}

                {/* Day Buttons with Black Accent on Hover */}
                {Array.from({ length: daysInMonth }).map((_, i) => {
                  const dayNum = i + 1;
                  return (
                    <Button
                      key={dayNum}
                      size="small"
                      onClick={() => handleDayClick(dayNum)}
                      sx={{
                        minWidth: 0,
                        height: 30,
                        p: 0,
                        color: '#374151',
                        fontWeight: 500,
                        fontSize: '13px',
                        borderRadius: '8px',
                        '&:hover': {
                          bgcolor: '#111827',
                          color: '#ffffff'
                        }
                      }}
                    >
                      {dayNum}
                    </Button>
                  );
                })}
              </Box>
              <Button
                fullWidth 
                variant="outlined" 
                size="small"
                onClick={() => {
                  setCustomStartDate(new Date());
                  setDatePickerAnchor(null);
                }}
                sx={{
                  color: '#111827',
                  borderColor: '#e5e7eb',
                  '&:hover': {
                    bgcolor: '#111827',
                    color: '#ffffff',
                    borderColor: '#111827'
                  }
                }}
              >
                Reset to Today
              </Button>
            </>
          ) : (
              <Stack spacing={1}>
                <Button
                  fullWidth
                  variant="outlined"
                  size="small"
                  onClick={() => {
                  setCustomStartDate(new Date());
                  setDatePickerAnchor(null);
                }}
                  sx={{
                    color: '#111827',
                    borderColor: '#e5e7eb',
                    '&:hover': {
                      bgcolor: '#111827',
                      color: '#ffffff',
                      borderColor: '#111827'
                    }
                  }}
                >
                  Current Month
                </Button>
              </Stack>
          )}
        </Box>
      </Popover>
    </Box>
  );
};