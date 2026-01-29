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
  Checkbox,
  FormControlLabel,
  Box,
  IconButton,
  CircularProgress,
  Alert,
  InputAdornment,
} from '@mui/material';
import { PhotoCamera, Close, QrCodeScanner } from '@mui/icons-material';
import type { SelectChangeEvent } from '@mui/material';
import { BarcodeScanner } from './BarcodeScanner';

import type {
  Item,
  AuthMeResponse,
  ItemType,
  ItemTypeAttribute,
} from '../utils/types';

export type NewItemInput = Pick<
  Item,
  'name' | 'stockCount' | 'lowStockThreshold'
>;

interface AddInventoryItemModalProps {
  open: boolean;
  onClose: () => void;
  onSave: (item: {
    name: string;
    itemTypeName: string;
    lowStockThreshold: number;
    initialStockCount: number;
    itemAttributes?: Array<{ itemTypeAttributeName: string; value: string }>;
    image?: File;
    perishable: boolean;
    barcode?: string;
  }) => Promise<void>;
  itemTypes: ItemType[];
  onLoadAttributes: (itemTypeId: number) => Promise<ItemTypeAttribute[]>;
  currentUser: AuthMeResponse;
}

export const AddInventoryItemModal: React.FC<AddInventoryItemModalProps> = ({
  open,
  onClose,
  onSave,
  itemTypes,
  onLoadAttributes,
  currentUser,
}) => {
  const [itemName, setItemName] = useState('');
  const [selectedItemTypeId, setSelectedItemTypeId] = useState<number | ''>('');
  const [lowStockThreshold, setLowStockThreshold] = useState<number>(0);
  const [attributes, setAttributes] = useState<ItemTypeAttribute[]>([]);
  const [attributeValues, setAttributeValues] = useState<Record<number, string>>({});
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [selectedImage, setSelectedImage] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [imageError, setImageError] = useState<string | null>(null);
  const [perishable, setPerishable] = useState<boolean>(false);
  const [barcode, setBarcode] = useState<string>('');
  const [scannerOpen, setScannerOpen] = useState(false);
  const [fetchingProductName, setFetchingProductName] = useState(false);

  const isProcurer = currentUser.userTypes.some(t => t.name === 'PROCURER');

  const MAX_IMAGE_SIZE = 10 * 1024 * 1024; // 10MB
  const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

  const handleItemTypeChange = async (event: SelectChangeEvent<number | ''>) => {
    const value = event.target.value;
    setSelectedItemTypeId(value);
    setAttributeValues({});

    if (value && typeof value === 'number') {
      setLoading(true);
      try {
        const attrs = await onLoadAttributes(value);
        setAttributes(attrs);
      } catch (error) {
        console.error('Failed to load attributes:', error);
        setAttributes([]);
      } finally {
        setLoading(false);
      }
    } else {
      setAttributes([]);
    }
  };

  const handleAttributeChange = (attributeId: number, value: string) => {
    setAttributeValues(prev => ({
      ...prev,
      [attributeId]: value,
    }));
  };

  const handleImageSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    setImageError(null);

    if (!file) return;

    // Validate file type
    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
      setImageError('Please select a valid image file (JPEG, PNG, or WebP)');
      return;
    }

    // Validate file size
    if (file.size > MAX_IMAGE_SIZE) {
      setImageError(`Image size must be less than 10MB. Selected file is ${(file.size / (1024 * 1024)).toFixed(2)}MB`);
      return;
    }

    // Set the file and create preview
    setSelectedImage(file);
    const previewUrl = URL.createObjectURL(file);
    setImagePreview(previewUrl);
  };

  const handleRemoveImage = () => {
    if (imagePreview) {
      URL.revokeObjectURL(imagePreview);
    }
    setSelectedImage(null);
    setImagePreview(null);
    setImageError(null);
  };

  const fetchProductName = async (barcodeValue: string) => {
    if (!barcodeValue.trim()) return;

    setFetchingProductName(true);
    try {
      const response = await fetch(
        `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(barcodeValue.trim())}.json`
      );
      if (response.ok) {
        const data = await response.json();
        if (data.status === 1 && data.product?.product_name) {
          setItemName(data.product.product_name);
        }
      }
    } catch (error) {
      console.error('Failed to fetch product info:', error);
    } finally {
      setFetchingProductName(false);
    }
  };

  const handleBarcodeScan = (scannedBarcode: string) => {
    setBarcode(scannedBarcode);
    setScannerOpen(false);
    fetchProductName(scannedBarcode);
  };

  const handleSave = async () => {
    // Clear previous errors
    setSubmitError(null);

    // Validation
    if (!itemName.trim()) {
      setSubmitError('Please enter an item name.');
      return;
    }

    if (!selectedItemTypeId) {
      setSubmitError('Please select an item type.');
      return;
    }

    const selectedItemType = itemTypes.find(it => it.id === selectedItemTypeId);
    if (!selectedItemType) {
      setSubmitError('Invalid item type selected.');
      return;
    }

    const itemAttributes = attributes
      .filter(attr => attributeValues[attr.id]?.trim())
      .map(attr => ({
        itemTypeAttributeName: attr.name,
        value: attributeValues[attr.id],
      }));

    setSubmitting(true);

    try {
      await onSave({
        name: itemName.trim(),
        itemTypeName: selectedItemType.name,
        lowStockThreshold: isProcurer ? lowStockThreshold : 0,
        initialStockCount: 0,
        itemAttributes: itemAttributes.length > 0 ? itemAttributes : undefined,
        image: selectedImage || undefined,
        perishable,
        barcode: barcode.trim() || undefined,
      });

      // Clean up on success
      if (imagePreview) {
        URL.revokeObjectURL(imagePreview);
      }
      setItemName('');
      setSelectedItemTypeId('');
      setLowStockThreshold(0);
      setAttributes([]);
      setAttributeValues({});
      setSelectedImage(null);
      setImagePreview(null);
      setImageError(null);
      setSubmitError(null);
      setPerishable(false);
      setBarcode('');
      onClose();
    } catch (error) {
      console.error('Error creating item:', error);
      setSubmitError(
        error instanceof Error
          ? error.message
          : 'Failed to create item. Please try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancel = () => {
    // Clean up image preview URL to avoid memory leaks
    if (imagePreview) {
      URL.revokeObjectURL(imagePreview);
    }
    setItemName('');
    setSelectedItemTypeId('');
    setLowStockThreshold(0);
    setAttributes([]);
    setAttributeValues({});
    setSelectedImage(null);
    setImagePreview(null);
    setImageError(null);
    setSubmitError(null);
    setPerishable(false);
    setBarcode('');
    onClose();
  };

  const renderAttributeInput = (attr: ItemTypeAttribute) => {
    const dataTypeName = attr.dataType?.name;
    const value = attributeValues[attr.id] || '';

    if (dataTypeName === 'LOOKUP' && attr.itemTypeAttributeValues && attr.itemTypeAttributeValues.length > 0) {
      return (
        <FormControl fullWidth key={attr.id}>
          <InputLabel>{attr.name}</InputLabel>
          <Select
            value={value}
            onChange={(e) => handleAttributeChange(attr.id, e.target.value)}
            label={attr.name}
          >
            <MenuItem value="">
              <em>None</em>
            </MenuItem>
            {attr.itemTypeAttributeValues.map(val => (
              <MenuItem key={val.id} value={val.value}>
                {val.value}
              </MenuItem>
            ))}
          </Select>
        </FormControl>
      );
    }

    if (dataTypeName === 'NUMBER') {
      return (
        <TextField
          key={attr.id}
          label={attr.name}
          type="number"
          fullWidth
          value={value}
          onChange={(e) => handleAttributeChange(attr.id, e.target.value)}
        />
      );
    }

    if (dataTypeName === 'DATE') {
      return (
        <TextField
          key={attr.id}
          label={attr.name}
          type="date"
          fullWidth
          value={value}
          onChange={(e) => handleAttributeChange(attr.id, e.target.value)}
          InputLabelProps={{ shrink: true }}
        />
      );
    }

    if (dataTypeName === 'BOOLEAN') {
      return (
        <FormControlLabel
          key={attr.id}
          control={
            <Checkbox
              checked={value === 'true'}
              onChange={(e) => handleAttributeChange(attr.id, e.target.checked ? 'true' : 'false')}
            />
          }
          label={attr.name}
        />
      );
    }

    return (
      <TextField
        key={attr.id}
        label={attr.name}
        fullWidth
        value={value}
        onChange={(e) => handleAttributeChange(attr.id, e.target.value)}
      />
    );
  };

  return (
    <>
    <Dialog open={open} onClose={handleCancel} maxWidth="sm" fullWidth>
      <DialogTitle>Add New Item</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ mt: 1 }}>
          <TextField
            label="Barcode"
            fullWidth
            value={barcode}
            onChange={(e) => setBarcode(e.target.value)}
            placeholder="Scan or enter barcode"
            InputProps={{
              endAdornment: (
                <InputAdornment position="end">
                  <IconButton
                    onClick={() => setScannerOpen(true)}
                    edge="end"
                    aria-label="scan barcode"
                  >
                    <QrCodeScanner />
                  </IconButton>
                </InputAdornment>
              ),
            }}
          />

          <TextField
            label="Item Name"
            fullWidth
            required
            value={itemName}
            onChange={(e) => setItemName(e.target.value)}
            placeholder="e.g., Coffee Beans, T-Shirt"
            InputProps={{
              endAdornment: fetchingProductName ? (
                <InputAdornment position="end">
                  <CircularProgress size={20} />
                </InputAdornment>
              ) : undefined,
            }}
          />

          <FormControl fullWidth required>
            <InputLabel>Item Type</InputLabel>
            <Select
              value={selectedItemTypeId}
              onChange={handleItemTypeChange}
              label="Item Type"
            >
              <MenuItem value="">
                <em>Select Item Type</em>
              </MenuItem>
              {itemTypes.map(itemType => (
                <MenuItem key={itemType.id} value={itemType.id}>
                  {itemType.name}
                </MenuItem>
              ))}
            </Select>
          </FormControl>

          {loading && (
            <Typography variant="body2" color="text.secondary">
              Loading attributes...
            </Typography>
          )}

          {!loading && attributes.length > 0 && (
            <>
              <Typography variant="subtitle2" sx={{ mt: 2 }}>
                Item Attributes
              </Typography>
              <Stack spacing={2}>
                {attributes.map(attr => renderAttributeInput(attr))}
              </Stack>
            </>
          )}

          {isProcurer && (
            <TextField
              label="Low Stock Threshold"
              type="number"
              fullWidth
              value={lowStockThreshold}
              onChange={(e) => setLowStockThreshold(Number(e.target.value))}
              inputProps={{ min: 0 }}
            />
          )}

          <FormControlLabel
            control={
              <Checkbox
                checked={perishable}
                onChange={(e) => setPerishable(e.target.checked)}
              />
            }
            label="Perishable"
          />

          <Box>
            <Typography variant="subtitle2" gutterBottom>
              Item Image (Optional)
            </Typography>
            <Stack spacing={2}>
              <Button
                component="label"
                variant="outlined"
                startIcon={<PhotoCamera />}
                fullWidth
              >
                {selectedImage ? 'Change Image' : 'Upload Image'}
                <input
                  type="file"
                  hidden
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleImageSelect}
                />
              </Button>

              {imageError && (
                <Typography variant="body2" color="error">
                  {imageError}
                </Typography>
              )}

              {imagePreview && (
                <Box
                  sx={{
                    position: 'relative',
                    width: '100%',
                    maxWidth: 300,
                    mx: 'auto',
                    mt: 2,
                  }}
                >
                  <Box
                    component="img"
                    src={imagePreview}
                    alt="Preview"
                    sx={{
                      width: '100%',
                      height: 'auto',
                      maxHeight: 300,
                      objectFit: 'contain',
                      border: '1px solid',
                      borderColor: 'divider',
                      borderRadius: 1,
                    }}
                  />
                  <IconButton
                    onClick={handleRemoveImage}
                    sx={{
                      position: 'absolute',
                      top: 8,
                      right: 8,
                      bgcolor: 'background.paper',
                      '&:hover': {
                        bgcolor: 'error.light',
                        color: 'error.contrastText',
                      },
                    }}
                    size="small"
                  >
                    <Close />
                  </IconButton>
                  <Typography variant="caption" display="block" sx={{ mt: 1, textAlign: 'center' }}>
                    {selectedImage?.name} ({(selectedImage!.size / (1024 * 1024)).toFixed(2)} MB)
                  </Typography>
                </Box>
              )}
            </Stack>
          </Box>
        </Stack>

        {submitError && (
          <Alert severity="error" sx={{ mt: 2 }}>
            {submitError}
          </Alert>
        )}
      </DialogContent>
      <DialogActions sx={{ p: 2 }}>
        <Button onClick={handleCancel} disabled={submitting}>
          Cancel
        </Button>
        <Button
          variant="contained"
          onClick={handleSave}
          disabled={!itemName.trim() || !selectedItemTypeId || submitting}
          startIcon={submitting ? <CircularProgress size={20} color="inherit" /> : undefined}
        >
          {submitting ? 'Creating...' : 'Add Item'}
        </Button>
      </DialogActions>

    </Dialog>

    <BarcodeScanner
      open={scannerOpen}
      onClose={() => setScannerOpen(false)}
      onScan={handleBarcodeScan}
      title="Scan Item Barcode"
    />
  </>
  );
};
