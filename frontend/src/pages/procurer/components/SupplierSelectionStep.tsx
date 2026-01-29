import React, { useCallback, useEffect, useState } from 'react';
import {
  Box,
  Stack,
  Typography,
  IconButton,
  Alert,
  Paper,
  FormControl,
  RadioGroup,
  FormControlLabel,
  Radio,
  CircularProgress,
} from '@mui/material';
import { Settings as SettingsIcon } from '@mui/icons-material';

import { useApi } from '../../../contexts';
import type { Supplier, AuthMeResponse } from '../../../utils/types';
import { SupplierModal } from '../../../components/SupplierModal';

interface SupplierSelectionStepProps {
  selectedSupplierId: number | null;
  onSupplierChange: (supplierId: number | null) => void;
}

export const SupplierSelectionStep: React.FC<SupplierSelectionStepProps> = ({
  selectedSupplierId,
  onSupplierChange,
}) => {
  const { apiClient } = useApi();

  const [currentUser, setCurrentUser] = useState<AuthMeResponse | null>(null);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [loadingSuppliers, setLoadingSuppliers] = useState(false);
  const [suppliersError, setSuppliersError] = useState<string | null>(null);
  const [supplierModalOpen, setSupplierModalOpen] = useState(false);

  useEffect(() => {
    const loadCurrentUser = async () => {
      if (!apiClient) return;
      try {
        const me = await apiClient.getMe();
        setCurrentUser(me);
      } catch (err) {
        console.error('Error loading current user:', err);
      }
    };

    void loadCurrentUser();
  }, [apiClient]);

  const loadSuppliers = useCallback(async () => {
    if (!apiClient) return;

    try {
      setLoadingSuppliers(true);
      setSuppliersError(null);
      const list = await apiClient.getSuppliers();
      setSuppliers(list);
    } catch (err) {
      console.error('Error loading suppliers:', err);
      setSuppliersError('Failed to load suppliers');
    } finally {
      setLoadingSuppliers(false);
    }
  }, [apiClient]);

  useEffect(() => {
    void loadSuppliers();
  }, [loadSuppliers]);

  return (
    <Box>
      <Stack direction="row" alignItems="center" spacing={1} mb={1}>
        <Typography variant="h6" fontWeight={600}>
          Choose Supplier
        </Typography>
        <IconButton
          onClick={() => setSupplierModalOpen(true)}
          size="small"
          aria-label="Manage suppliers"
        >
          <SettingsIcon />
        </IconButton>
      </Stack>
      <Typography variant="body2" color="text.secondary" mb={3}>
        Select the supplier for this delivery
      </Typography>

      {loadingSuppliers ? (
        <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}>
          <CircularProgress />
        </Box>
      ) : suppliersError ? (
        <Alert severity="error" sx={{ mb: 2 }}>
          {suppliersError}
        </Alert>
      ) : suppliers.length === 0 ? (
        <Alert severity="info" sx={{ mb: 2 }}>
          No suppliers found. Click the settings icon to add a supplier.
        </Alert>
      ) : (
        <FormControl component="fieldset" fullWidth>
          <RadioGroup
            value={selectedSupplierId ?? ''}
            onChange={(e) => {
              const value = e.target.value;
              onSupplierChange(value ? Number(value) : null);
            }}
          >
            <Paper variant="outlined" sx={{ borderRadius: 2 }}>
              {suppliers.map((supplier, index) => (
                <Box
                  key={supplier.id}
                  sx={{
                    borderBottom: index < suppliers.length - 1 ? 1 : 0,
                    borderColor: 'divider',
                  }}
                >
                  <FormControlLabel
                    value={supplier.id}
                    control={<Radio />}
                    label={
                      <Box sx={{ py: 1 }}>
                        <Typography fontWeight={500}>{supplier.name}</Typography>
                        {supplier.contactEmail && (
                          <Typography variant="caption" color="text.secondary">
                            {supplier.contactEmail}
                          </Typography>
                        )}
                      </Box>
                    }
                    sx={{
                      m: 0,
                      px: 2,
                      py: 0.5,
                      width: '100%',
                      '&:hover': { bgcolor: 'action.hover' },
                    }}
                  />
                </Box>
              ))}
            </Paper>
          </RadioGroup>
        </FormControl>
      )}

      {currentUser && (
        <SupplierModal
          open={supplierModalOpen}
          onClose={() => {
            setSupplierModalOpen(false);
            void loadSuppliers();
          }}
          currentUser={currentUser}
        />
      )}
    </Box>
  );
};

export default SupplierSelectionStep;
