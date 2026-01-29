import React, { useState, useEffect, useCallback } from 'react';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  TextField,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Paper,
  IconButton,
  Box,
  Typography,
  CircularProgress,
  Stack,
  Tooltip,
} from '@mui/material';
import {
  Edit as EditIcon,
  Delete as DeleteIcon,
  Close as CloseIcon,
  Add as AddIcon,
} from '@mui/icons-material';
import type { Supplier, CreateSupplier, UpdateSupplier, AuthMeResponse } from '../utils/types';
import { useApiClient } from '../contexts/useApi';

interface SupplierModalProps {
  open: boolean;
  onClose: () => void;
  currentUser: AuthMeResponse;
}

interface SupplierFormData {
  name: string;
  contactEmail: string;
  contactPhone: string;
  notes: string;
}

const INITIAL_FORM_DATA: SupplierFormData = {
  name: '',
  contactEmail: '',
  contactPhone: '',
  notes: '',
};

export const SupplierModal: React.FC<SupplierModalProps> = ({
  open,
  onClose,
  currentUser,
}) => {
  const apiClient = useApiClient();
  
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingSupplier, setEditingSupplier] = useState<Supplier | null>(null);
  const [formData, setFormData] = useState<SupplierFormData>(INITIAL_FORM_DATA);

  const loadSuppliers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await apiClient.getSuppliers();
      setSuppliers(list);
    } catch (err) {
      setError('Failed to load suppliers');
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [apiClient]);

  // Load suppliers when modal opens
  useEffect(() => {
    if (open) {
      loadSuppliers();
    }
  }, [open, loadSuppliers]);

  const handleOpenAddForm = () => {
    setEditingSupplier(null);
    setFormData(INITIAL_FORM_DATA);
    setIsFormOpen(true);
  };

  const handleOpenEditForm = (supplier: Supplier) => {
    setEditingSupplier(supplier);
    setFormData({
      name: supplier.name,
      contactEmail: supplier.contactEmail || '',
      contactPhone: supplier.contactPhone || '',
      notes: supplier.notes || '',
    });
    setIsFormOpen(true);
  };

  const handleCloseForm = () => {
    setIsFormOpen(false);
    setEditingSupplier(null);
    setFormData(INITIAL_FORM_DATA);
  };

  const handleFormChange = (field: keyof SupplierFormData) => (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    setFormData(prev => ({ ...prev, [field]: e.target.value }));
  };

  const handleSaveSupplier = async () => {
    if (!formData.name.trim()) {
      setError('Supplier name is required');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      if (editingSupplier) {
        // Update existing supplier
        const updateData: UpdateSupplier = {
          name: formData.name.trim(),
          contactEmail: formData.contactEmail.trim() || null,
          contactPhone: formData.contactPhone.trim() || null,
          notes: formData.notes.trim() || null,
        };
        await apiClient.updateSupplier(String(editingSupplier.id), updateData);
      } else {
        // Create new supplier
        const createData: CreateSupplier = {
          name: formData.name.trim(),
          contactEmail: formData.contactEmail.trim() || null,
          contactPhone: formData.contactPhone.trim() || null,
          notes: formData.notes.trim() || null,
          officeId: currentUser.officeId!,
        };
        await apiClient.createSupplier(createData);
      }

      await loadSuppliers();
      handleCloseForm();
    } catch (err) {
      setError(editingSupplier ? 'Failed to update supplier' : 'Failed to create supplier');
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteSupplier = async (supplier: Supplier) => {
    if (!confirm(`Are you sure you want to delete "${supplier.name}"?`)) {
      return;
    }

    setLoading(true);
    setError(null);

    try {
      await apiClient.deleteSupplier(String(supplier.id));
      await loadSuppliers();
    } catch (err) {
      setError('Failed to delete supplier');
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      maxWidth="md"
      fullWidth
    >
      <DialogTitle
        sx={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
        }}
      >
        Manage Suppliers
        <IconButton onClick={onClose} aria-label="close">
          <CloseIcon />
        </IconButton>
      </DialogTitle>

      <DialogContent>
        {error && (
          <Typography color="error" sx={{ mb: 2 }}>
            {error}
          </Typography>
        )}

        {loading && !isFormOpen ? (
          <Box sx={{ display: 'flex', justifyContent: 'center', p: 3 }}>
            <CircularProgress />
          </Box>
        ) : (
          <>
            {/* Add Supplier Button */}
            {!isFormOpen && (
              <Button
                variant="contained"
                startIcon={<AddIcon />}
                onClick={handleOpenAddForm}
                sx={{ mb: 2 }}
              >
                Add Supplier
              </Button>
            )}

            {/* Add/Edit Form */}
            {isFormOpen && (
              <Paper sx={{ p: 2, mb: 2 }}>
                <Typography variant="h6" sx={{ mb: 2 }}>
                  {editingSupplier ? 'Edit Supplier' : 'Add New Supplier'}
                </Typography>
                <Stack spacing={2}>
                  <TextField
                    label="Name *"
                    fullWidth
                    value={formData.name}
                    onChange={handleFormChange('name')}
                    required
                  />
                  <TextField
                    label="Contact Email"
                    fullWidth
                    type="email"
                    value={formData.contactEmail}
                    onChange={handleFormChange('contactEmail')}
                  />
                  <TextField
                    label="Contact Phone"
                    fullWidth
                    value={formData.contactPhone}
                    onChange={handleFormChange('contactPhone')}
                  />
                  <TextField
                    label="Notes"
                    fullWidth
                    multiline
                    rows={3}
                    value={formData.notes}
                    onChange={handleFormChange('notes')}
                  />
                                    <Stack direction="row" spacing={2} alignItems="center">
                    <Button
                      variant="outlined"
                      onClick={handleCloseForm}
                      disabled={loading}
                    >
                      Cancel
                    </Button>
                    <Box sx={{ flex: 1 }} />
                    <Button
                      variant="contained"
                      onClick={handleSaveSupplier}
                      disabled={loading}
                    >
                      {editingSupplier ? 'Update' : 'Create'}
                    </Button>
                  </Stack>
                </Stack>
              </Paper>
            )}

            {/* Suppliers Table */}
            {!isFormOpen && suppliers.length === 0 ? (
              <Typography sx={{ p: 2, textAlign: 'center', color: 'text.secondary' }}>
                No suppliers yet. Add one to get started.
              </Typography>
            ) : !isFormOpen && (
              <TableContainer component={Paper}>
                <Table>
                  <TableHead>
                    <TableRow>
                      <TableCell>Name</TableCell>
                      <TableCell>Email</TableCell>
                      <TableCell>Phone</TableCell>
                      <TableCell>Notes</TableCell>
                      <TableCell align="right">Actions</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {suppliers.map((supplier) => (
                      <TableRow key={supplier.id}>
                        <TableCell>{supplier.name}</TableCell>
                        <TableCell>{supplier.contactEmail || '-'}</TableCell>
                        <TableCell>{supplier.contactPhone || '-'}</TableCell>
                        <TableCell>
                          {supplier.notes
                            ? supplier.notes.length > 30
                              ? supplier.notes.substring(0, 30) + '...'
                              : supplier.notes
                            : '-'}
                        </TableCell>
                        <TableCell align="right">
                          <Tooltip title="Edit">
                            <IconButton
                              size="small"
                              onClick={() => handleOpenEditForm(supplier)}
                              disabled={loading}
                            >
                              <EditIcon />
                            </IconButton>
                          </Tooltip>
                          <Tooltip title="Delete">
                            <IconButton
                              size="small"
                              onClick={() => handleDeleteSupplier(supplier)}
                              disabled={loading}
                            >
                              <DeleteIcon />
                            </IconButton>
                          </Tooltip>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            )}
          </>
        )}
      </DialogContent>

      <DialogActions>
        <Button onClick={onClose}>Close</Button>
      </DialogActions>
    </Dialog>
  );
};