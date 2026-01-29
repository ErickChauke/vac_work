import React, { useState, useEffect, useCallback } from 'react';
import {
  Box,
  Typography,
  IconButton,
  Container,
  Stack,
  CircularProgress,
  Alert,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Paper,
  Chip,
  useTheme,
  useMediaQuery,
} from '@mui/material';
import { ArrowBack } from '@mui/icons-material';
import { useNavigate, useParams } from 'react-router-dom';
import { useApiClient } from '../../contexts/useApi';
import type { StockTake, StockTakeItem } from '../../utils/types';

export const StockTakeDetailsPage: React.FC = () => {
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();
  const apiClient = useApiClient();
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('sm'));

  const [stockTake, setStockTake] = useState<StockTake | null>(null);
  const [items, setItems] = useState<StockTakeItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchStockTakeDetails = useCallback(async () => {
    if (!id) return;

    try {
      setLoading(true);

      // Fetch all stock takes to find this one
      const stockTakes = await apiClient.getStockTakes();
      const found = stockTakes.find((st) => st.id === parseInt(id));

      if (!found) {
        setError('Stock take not found');
        return;
      }

      setStockTake(found);

      // Fetch items for this stock take
      const stockTakeItems = await apiClient.getStockTakeItems(parseInt(id));
      setItems(stockTakeItems);
    } catch (err) {
      console.error('Failed to load stock take details', err);
      setError('Failed to load stock take details.');
    } finally {
      setLoading(false);
    }
  }, [apiClient, id]);

  useEffect(() => {
    fetchStockTakeDetails();
  }, [fetchStockTakeDetails]);

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  };

  const totalDiscrepancies = items.filter((item) => item.discrepancy !== 0).length;
  const positiveDiscrepancies = items.filter((item) => item.discrepancy > 0).length;
  const negativeDiscrepancies = items.filter((item) => item.discrepancy < 0).length;

  if (loading) {
    return (
      <Box display="flex" justifyContent="center" alignItems="center" minHeight="50vh">
        <CircularProgress />
      </Box>
    );
  }

  if (error || !stockTake) {
    return (
      <Container maxWidth="lg" sx={{ py: 4 }}>
        <Stack direction="row" alignItems="center" spacing={2} mb={3}>
          <IconButton onClick={() => navigate('/', { state: { tab: 'tasks' } })} color="primary">
            <ArrowBack />
          </IconButton>
          <Typography variant="h4" fontWeight="bold">
            Stock Take Details
          </Typography>
        </Stack>
        <Alert severity="error">{error || 'Stock take not found'}</Alert>
      </Container>
    );
  }

  return (
    <Container maxWidth="lg" sx={{ py: 4 }}>
      {/* Header */}
      <Stack direction="row" alignItems="center" spacing={2} mb={3}>
        <IconButton onClick={() => navigate('/', { state: { tab: 'tasks' } })} color="primary">
          <ArrowBack />
        </IconButton>
        <Typography variant="h4" fontWeight="bold">
          Stock Take Details
        </Typography>
      </Stack>

      {/* Summary Card */}
      <Paper variant="outlined" sx={{ p: 3, mb: 3, borderRadius: 2 }}>
        <Stack spacing={2}>
          <Box>
            <Typography variant="overline" color="text.secondary">
              Period
            </Typography>
            <Typography variant="h6">
              {formatDate(stockTake.dateStart)} - {formatDate(stockTake.dateEnd)}
            </Typography>
          </Box>

          <Stack
            direction={{ xs: 'column', sm: 'row' }}
            spacing={2}
            divider={
              !isMobile ? (
                <Box sx={{ borderLeft: 1, borderColor: 'divider' }} />
              ) : undefined
            }
          >
            <Box flex={1}>
              <Typography variant="overline" color="text.secondary">
                Total Items
              </Typography>
              <Typography variant="h5" fontWeight="bold">
                {items.length}
              </Typography>
            </Box>

            <Box flex={1}>
              <Typography variant="overline" color="text.secondary">
                Discrepancies
              </Typography>
              <Typography variant="h5" fontWeight="bold" color="primary.main">
                {totalDiscrepancies}
              </Typography>
            </Box>

            <Box flex={1}>
              <Typography variant="overline" color="text.secondary">
                Over / Under
              </Typography>
              <Stack direction="row" spacing={1}>
                <Chip
                  label={`+${positiveDiscrepancies}`}
                  size="small"
                  color="success"
                  variant="outlined"
                />
                <Chip
                  label={`-${negativeDiscrepancies}`}
                  size="small"
                  color="error"
                  variant="outlined"
                />
              </Stack>
            </Box>

            <Box flex={1}>
              <Typography variant="overline" color="text.secondary">
                Created
              </Typography>
              <Typography variant="body1">{formatDate(stockTake.createdAt)}</Typography>
            </Box>
          </Stack>
        </Stack>
      </Paper>

      {/* Items Table */}
      <Typography variant="h6" fontWeight={600} sx={{ mb: 2 }}>
        Item Details
      </Typography>

      <TableContainer component={Paper} variant="outlined" sx={{ borderRadius: 2 }}>
        <Table size={isMobile ? 'small' : 'medium'}>
          <TableHead>
            <TableRow sx={{ bgcolor: 'grey.50' }}>
              <TableCell sx={{ fontWeight: 'bold' }}>Item</TableCell>
              <TableCell align="center" sx={{ fontWeight: 'bold' }}>
                Expected
              </TableCell>
              <TableCell align="center" sx={{ fontWeight: 'bold' }}>
                Actual
              </TableCell>
              <TableCell align="center" sx={{ fontWeight: 'bold' }}>
                Discrepancy
              </TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {items.map((stockTakeItem) => {
              const hasDiscrepancy = stockTakeItem.discrepancy !== 0;
              const diff = stockTakeItem.discrepancy;

              return (
                <TableRow
                  key={stockTakeItem.id}
                  sx={{
                    bgcolor: hasDiscrepancy
                      ? diff > 0
                        ? 'success.50'
                        : 'error.50'
                      : 'transparent',
                  }}
                >
                  <TableCell>
                    <Stack direction="row" spacing={1.5} alignItems="center">
                      {/* Image placeholder */}
                      <Box
                        sx={{
                          width: 40,
                          height: 40,
                          bgcolor: 'grey.200',
                          borderRadius: 1,
                          flexShrink: 0,
                        }}
                      />
                      <Box>
                        <Typography variant="body2" fontWeight={500}>
                          {stockTakeItem.item?.name || `Item #${stockTakeItem.itemId}`}
                        </Typography>
                        {stockTakeItem.item?.barcode && (
                          <Typography variant="caption" color="text.secondary">
                            {stockTakeItem.item.barcode}
                          </Typography>
                        )}
                      </Box>
                    </Stack>
                  </TableCell>
                  <TableCell align="center">
                    <Typography variant="body2" color="text.secondary">
                      {stockTakeItem.expectedStock}
                    </Typography>
                  </TableCell>
                  <TableCell align="center">
                    <Typography variant="body2" fontWeight={500}>
                      {stockTakeItem.actualStock}
                    </Typography>
                  </TableCell>
                  <TableCell align="center">
                    <Typography
                      variant="body2"
                      fontWeight={600}
                      color={
                        diff === 0
                          ? 'text.secondary'
                          : diff > 0
                          ? 'success.main'
                          : 'error.main'
                      }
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
    </Container>
  );
};
