import React, { useState} from 'react';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Typography,
  Button,
  TextField,
  Select,
  MenuItem,
  FormControl,
  InputLabel,
  Stack,
} from '@mui/material';
import type { SelectChangeEvent } from '@mui/material';

import type {
  Item,
  AuthMeResponse,
} from '../utils/types';

export type NewItemInput = Pick<
  Item,
  'name' | 'stockCount' | 'lowStockThreshold'
>;

interface AddItemDialogProps {
  open: boolean;
  onClose: () => void;
  onSave: (item: NewItemInput) => void;
  categories: string[];
  units: string[];
  currentUser: AuthMeResponse;
}

export const AddItemDialog: React.FC<AddItemDialogProps> = ({
  open,
  onClose,
  onSave,
  categories,
  units,
  currentUser,
}) => {
  const [formData, setFormData] = useState({
    name: '',
    category: '',
    unit: '',
    stock: 0,
    minLevel: 0,
  });

  const handleChange = (
    event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
  ) => {
    const { name, value } = event.target;
    setFormData(previous => ({ ...previous, [name]: value }));
  };

  const handleSelectChange = (event: SelectChangeEvent) => {
    const { name, value } = event.target;
    setFormData(previous => ({ ...previous, [name as string]: value }));
  };

  const handleSave = () => {
    if (!formData.name.trim() || !formData.category || !formData.unit) {
      alert('Please fill in the Name, Category, and Unit fields.');
      return;
    }

    const newItem: NewItemInput = {
      name: formData.name.trim(),
      stockCount: Number(formData.stock) || 0,
      lowStockThreshold: Number(formData.minLevel) || 0,
    };

    onSave(newItem);
    onClose();

    setFormData({
      name: '',
      category: '',
      unit: '',
      stock: 0,
      minLevel: 0,
    });
  };

  const isProcurer = currentUser.userTypes.some(
    t => t.name === 'PROCURER',
  );

  return (
    <Dialog open={open} onClose={onClose} maxWidth="xs" fullWidth>
      <DialogTitle>Add Consumable</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ mt: 1 }}>
          <TextField
            label="Name"
            name="name"
            fullWidth
            required
            value={formData.name}
            onChange={handleChange}
            error={!formData.name && formData.stock > 0}
          />
          <Stack direction="row" spacing={2}>
            <FormControl fullWidth required>
              <InputLabel>Category</InputLabel>
              <Select
                label="Category"
                name="category"
                value={formData.category}
                onChange={handleSelectChange}
              >
                {categories.map(category => (
                  <MenuItem key={category} value={category}>
                    {category}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
            <FormControl fullWidth required>
              <InputLabel>Unit</InputLabel>
              <Select
                label="Unit"
                name="unit"
                value={formData.unit}
                onChange={handleSelectChange}
              >
                {units.map(unit => (
                  <MenuItem key={unit} value={unit}>
                    {unit}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </Stack>
          <Stack direction="row" spacing={2}>
            <TextField
              label="Stock"
              name="stock"
              type="number"
              fullWidth
              value={formData.stock}
              onChange={handleChange}
            />
            {isProcurer && (
              <TextField
                label="Min Level"
                name="minLevel"
                type="number"
                fullWidth
                value={formData.minLevel}
                onChange={handleChange}
              />
            )}
          </Stack>
        </Stack>
      </DialogContent>
      <DialogActions sx={{ p: 2 }}>
        <Button
          variant="contained"
          fullWidth
          onClick={handleSave}
        >
          Add
        </Button>
      </DialogActions>
    </Dialog>
  );
};

interface UpdateReasonDialogProps {
  open: boolean;
  onClose: () => void;
  onFinish: (reason: string) => void;
}

export const UpdateReasonDialog: React.FC<UpdateReasonDialogProps> = ({
  open,
  onClose,
  onFinish,
}) => {
  const [reason, setReason] = useState('');

  const handleFinish = () => {
    onFinish(reason);
    setReason('');
  };

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="xs">
      <DialogTitle>Update Reason</DialogTitle>
      <DialogContent>
        <TextField
          autoFocus
          fullWidth
          multiline
          rows={3}
          placeholder="e.g. Restock from supplier, Spillage, etc."
          value={reason}
          onChange={e => setReason(e.target.value)}
        />
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
        <Button
          variant="contained"
          onClick={handleFinish}
        >
          Finish
        </Button>
      </DialogActions>
    </Dialog>
  );
};

interface AddNoteDialogProps {
  open: boolean;
  onClose: () => void;
  onSave: (note: string) => void;
}

export const AddNoteDialog: React.FC<AddNoteDialogProps> = ({
  open,
  onClose,
  onSave,
}) => {
  const [note, setNote] = useState('');

  const handleCancel = () => {
    setNote('');
    onClose();
  };

  const handleFinish = () => {
    onSave(note);
    setNote('');
  };

  return (
    <Dialog open={open} onClose={handleCancel} fullWidth maxWidth="sm">
      <DialogTitle>Add Note</DialogTitle>
      <DialogContent>
        <Typography
          variant="body2"
          color="text.secondary"
          sx={{ mb: 2 }}
        >
          Optional: Add any details or context about this action
          (e.g. &quot;Spillage&quot;, &quot;Client Meeting&quot;).
        </Typography>
        <TextField
          fullWidth
          multiline
          minRows={3}
          placeholder="Type a note..."
          value={note}
          onChange={e => setNote(e.target.value)}
        />
      </DialogContent>
      <DialogActions>
        <Button onClick={handleCancel}>Cancel</Button>
        <Button
          variant="contained"
          onClick={handleFinish}
        >
          Finish
        </Button>
      </DialogActions>
    </Dialog>
  );
};