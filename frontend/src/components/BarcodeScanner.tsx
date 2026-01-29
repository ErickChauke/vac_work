import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  Box,
  IconButton,
  Alert,
  CircularProgress,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Typography,
  useTheme,
  useMediaQuery,
} from '@mui/material';
import type { SelectChangeEvent } from '@mui/material';
import {
  Close,
  CameraAlt,
  PhotoCamera,
  CameraAltOutlined,
} from '@mui/icons-material';
import { BrowserMultiFormatReader } from '@zxing/browser';
import { DecodeHintType } from '@zxing/library';

interface BarcodeScannerProps {
  open: boolean;
  onClose: () => void;
  onScan: (barcode: string) => void;
  onError?: (error: string) => void;
  title?: string;
  continuous?: boolean;
  autoStart?: boolean;
}

export const BarcodeScanner: React.FC<BarcodeScannerProps> = ({
  open,
  onClose,
  onScan,
  onError,
  title = 'Scan Barcode',
  continuous = false,
  autoStart = true,
}) => {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('sm'));

  // State
  const [isScanning, setIsScanning] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string | null>(null);
  const [availableDevices, setAvailableDevices] = useState<MediaDeviceInfo[]>([]);
  const [hasPermission, setHasPermission] = useState<boolean | null>(null);
  const [isInitializing, setIsInitializing] = useState<boolean>(false);
  const [lastScannedCode, setLastScannedCode] = useState<string | null>(null);
  const [scanSuccess, setScanSuccess] = useState<boolean>(false);
  const [videoReady, setVideoReady] = useState<boolean>(false);

  // Refs
  const videoRef = useRef<HTMLVideoElement>(null);
  const controlsRef = useRef<{ stop: () => void } | null>(null);
  const hasAutoStartedRef = useRef<boolean>(false);

  // Callback ref to detect when video element is mounted
  const setVideoRef = useCallback((node: HTMLVideoElement | null) => {
    videoRef.current = node;
    setVideoReady(!!node);
  }, []);

  // Cleanup function - not a callback to avoid stale closures
  const cleanup = () => {
    if (controlsRef.current) {
      try {
        controlsRef.current.stop();
      } catch (e) {
        console.warn('Error stopping scanner:', e);
      }
      controlsRef.current = null;
    }

    if (videoRef.current && videoRef.current.srcObject) {
      const stream = videoRef.current.srcObject as MediaStream;
      stream.getTracks().forEach(track => track.stop());
      videoRef.current.srcObject = null;
    }
  };

  // Check browser compatibility
  useEffect(() => {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      const errorMsg = 'Your browser does not support camera access. Please use a modern browser.';
      setError(errorMsg);
      setHasPermission(false);
      if (onError) {
        onError(errorMsg);
      }
    }
  }, [onError]);

  // Enumerate video input devices
  const enumerateDevices = useCallback(async () => {
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const videoDevices = devices.filter(d => d.kind === 'videoinput');
      setAvailableDevices(videoDevices);

      // Prefer rear camera on mobile
      const rearCamera = videoDevices.find(d =>
        d.label.toLowerCase().includes('back') ||
        d.label.toLowerCase().includes('rear') ||
        d.label.toLowerCase().includes('environment')
      );

      const defaultDevice = rearCamera || videoDevices[0];
      setSelectedDeviceId(defaultDevice?.deviceId || null);
    } catch {
      const errorMsg = 'Failed to enumerate camera devices';
      setError(errorMsg);
      if (onError) {
        onError(errorMsg);
      }
    }
  }, [onError]);

  // Request camera permission
  const requestCameraPermission = useCallback(async (): Promise<boolean> => {
    try {
      setIsInitializing(true);
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' }, // Prefer rear camera
      });
      // Clean up test stream
      stream.getTracks().forEach(track => track.stop());
      setHasPermission(true);
      setError(null);

      // Enumerate devices after permission granted
      await enumerateDevices();
      return true;
    } catch {
      setHasPermission(false);
      const errorMsg = 'Camera permission denied';
      setError(errorMsg);
      if (onError) {
        onError(errorMsg);
      }
      return false;
    } finally {
      setIsInitializing(false);
    }
  }, [onError, enumerateDevices]);


  // Stop scanning and cleanup
  const stopScanning = useCallback(() => {
    cleanup();
    setIsScanning(false);
  }, []);

  // Handle successful scan
  const handleSuccessfulScan = useCallback((barcode: string) => {
    setLastScannedCode(barcode);
    setScanSuccess(true);

    // Call parent callback
    onScan(barcode);

    // If not continuous mode, stop scanning and close
    if (!continuous) {
      stopScanning();
      // Brief delay to show success feedback before closing
      setTimeout(() => {
        onClose();
      }, 500);
    } else {
      // In continuous mode, just show brief success indicator
      setTimeout(() => {
        setScanSuccess(false);
      }, 2000);
    }
  }, [onScan, continuous, onClose, stopScanning]);

  // Start scanning
  const startScanning = useCallback(async () => {
    if (!selectedDeviceId || !videoRef.current) return;

    setIsInitializing(true);
    setError(null);

    try {
      // Initialize ZXing reader with hints for better detection
      const hints = new Map();
      hints.set(DecodeHintType.TRY_HARDER, true);
      const codeReader = new BrowserMultiFormatReader(hints);

      // Start continuous decode - returns controls to stop scanning
      const controls = await codeReader.decodeFromVideoDevice(
        selectedDeviceId,
        videoRef.current,
        (result) => {
          if (result) {
            handleSuccessfulScan(result.getText());
          }
          // Ignore decode errors (normal when no barcode in view)
        }
      );

      controlsRef.current = controls;
      setIsScanning(true);
    } catch (err) {
      const errorMsg = 'Failed to start camera';
      setError(errorMsg);
      if (onError) {
        onError(errorMsg);
      }
      console.error('Camera initialization error:', err);
    } finally {
      setIsInitializing(false);
    }
  }, [selectedDeviceId, onError, handleSuccessfulScan]);
  // Handle device change
  const handleDeviceChange = (deviceId: string) => {
    setSelectedDeviceId(deviceId);
    if (isScanning) {
      // Restart scanning with new device
      stopScanning();
      setTimeout(() => {
        setSelectedDeviceId(deviceId);
      }, 100);
    }
  };

  // Handle dialog close
  const handleClose = () => {
    cleanup();
    setIsScanning(false);
    onClose();
  };

  // Cleanup when dialog closes
  useEffect(() => {
    if (!open) {
      cleanup();
      setIsScanning(false);
      setError(null);
      setScanSuccess(false);
      setLastScannedCode(null);
      setVideoReady(false);
      hasAutoStartedRef.current = false;
    }
  }, [open]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      cleanup();
    };
  }, []);

  // Auto-request permission when dialog opens
  useEffect(() => {
    if (open && hasPermission === null && navigator.mediaDevices) {
      requestCameraPermission();
    }
  }, [open, hasPermission, requestCameraPermission]);

  // Auto-start scanning when permission is granted, device is selected, and video is ready
  useEffect(() => {
    if (
      open &&
      autoStart &&
      hasPermission === true &&
      selectedDeviceId &&
      videoReady &&
      !isScanning &&
      !isInitializing &&
      !hasAutoStartedRef.current
    ) {
      hasAutoStartedRef.current = true;
      startScanning();
    }
  }, [open, autoStart, hasPermission, selectedDeviceId, videoReady, isScanning, isInitializing, startScanning]);

  return (
    <Dialog
      open={open}
      onClose={handleClose}
      fullScreen={isMobile}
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
        {title}
        <IconButton onClick={handleClose} aria-label="close">
          <Close />
        </IconButton>
      </DialogTitle>

      <DialogContent>
        {/* Error Alert */}
        {error && (
          <Alert
            severity="error"
            sx={{ mb: 2 }}
            onClose={() => setError(null)}
          >
            {error}
          </Alert>
        )}

        {/* Success Alert */}
        {scanSuccess && lastScannedCode && (
          <Alert
            severity="success"
            sx={{ mb: 2 }}
            onClose={() => setScanSuccess(false)}
          >
            Successfully scanned: <strong>{lastScannedCode}</strong>
          </Alert>
        )}

        {/* Permission Denied State */}
        {hasPermission === false && (
          <Box
            sx={{
              textAlign: 'center',
              py: 6,
              px: 2,
            }}
          >
            <CameraAltOutlined
              sx={{ fontSize: 80, color: 'text.secondary', mb: 2 }}
            />
            <Typography variant="h6" gutterBottom>
              Camera Access Required
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
              Please allow camera access to scan barcodes
            </Typography>
            <Button
              variant="contained"
              onClick={requestCameraPermission}
              startIcon={<PhotoCamera />}
              disabled={isInitializing}
            >
              {isInitializing ? 'Requesting...' : 'Grant Camera Access'}
            </Button>
          </Box>
        )}

        {/* Camera View */}
        {hasPermission && (
          <>
            {/* Video Display Box */}
            <Box
              sx={{
                position: 'relative',
                width: '100%',
                aspectRatio: '4/3',
                bgcolor: 'black',
                borderRadius: 1,
                overflow: 'hidden',
                mb: 2,
              }}
            >
              <video
                ref={setVideoRef}
                style={{
                  width: '100%',
                  height: '100%',
                  objectFit: 'cover',
                }}
                playsInline // Important for iOS Safari
                autoPlay
                muted
              />

              {/* Scanning reticle overlay */}
              {isScanning && (
                <Box
                  sx={{
                    position: 'absolute',
                    top: '50%',
                    left: '50%',
                    transform: 'translate(-50%, -50%)',
                    width: '95%',
                    height: '80%',
                    border: '2px solid',
                    borderColor: scanSuccess ? 'success.main' : 'primary.main',
                    borderRadius: 1,
                    pointerEvents: 'none',
                    transition: 'border-color 0.3s ease',
                  }}
                />
              )}

              {/* Loading indicator */}
              {isInitializing && (
                <Box
                  sx={{
                    position: 'absolute',
                    top: '50%',
                    left: '50%',
                    transform: 'translate(-50%, -50%)',
                    bgcolor: 'rgba(0, 0, 0, 0.5)',
                    borderRadius: 2,
                    p: 2,
                  }}
                >
                  <CircularProgress />
                </Box>
              )}

              {/* Instruction text when not scanning */}
              {!isScanning && !isInitializing && !autoStart && (
                <Box
                  sx={{
                    position: 'absolute',
                    top: '50%',
                    left: '50%',
                    transform: 'translate(-50%, -50%)',
                    textAlign: 'center',
                    color: 'white',
                    bgcolor: 'rgba(0, 0, 0, 0.6)',
                    px: 3,
                    py: 2,
                    borderRadius: 1,
                  }}
                >
                  <Typography variant="body2">
                    Click "Start Scanning" to begin
                  </Typography>
                </Box>
              )}
            </Box>

            {/* Camera Selection Dropdown */}
            {availableDevices.length > 1 && (
              <FormControl fullWidth sx={{ mb: 2 }}>
                <InputLabel>Camera</InputLabel>
                <Select
                  value={selectedDeviceId || ''}
                  onChange={(e: SelectChangeEvent) => handleDeviceChange(e.target.value)}
                  label="Camera"
                  disabled={isScanning}
                >
                  {availableDevices.map(device => (
                    <MenuItem key={device.deviceId} value={device.deviceId}>
                      {device.label || `Camera ${device.deviceId.slice(0, 8)}...`}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            )}
          </>
        )}
      </DialogContent>

      <DialogActions sx={{ p: 2 }}>
        <Button onClick={handleClose} disabled={isInitializing}>
          Cancel
        </Button>
        {hasPermission && !isScanning && !autoStart && (
          <Button
            variant="contained"
            onClick={startScanning}
            startIcon={isInitializing ? <CircularProgress size={20} /> : <CameraAlt />}
            disabled={isInitializing || !selectedDeviceId}
          >
            {isInitializing ? 'Starting...' : 'Start Scanning'}
          </Button>
        )}
      </DialogActions>
    </Dialog>
  );
};
