import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Box,
  Button,
  Checkbox,
  Divider,
  Fab,
  IconButton,
  InputAdornment,
  ListItemText,
  Menu,
  MenuItem,
  Stack,
  TextField,
  Typography,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import GridIcon from '@mui/icons-material/GridView';
import ListIcon from '@mui/icons-material/ViewAgenda';
import ChevronRightIcon from '@mui/icons-material/KeyboardArrowRight';
import ClearIcon from '@mui/icons-material/Close';
import QrIcon from '@mui/icons-material/QrCodeScanner';
import AddIcon from '@mui/icons-material/Add';
import ArrowDownIcon from '@mui/icons-material/KeyboardArrowDown';
import FilterListIcon from '@mui/icons-material/FilterList';

import type { Item } from '../../utils/types';
import {BarcodeScanner} from '../../components/BarcodeScanner';
import { useApi } from '../../contexts/useApi';

interface InventoryViewProps {
  inventory: Item[];
  onUpdate: (itemId: number, updates: Partial<Item>) => void; // kept for compatibility with callers
  onAddItem?: () => void;
}

type ViewMode = 'card' | 'list';

type ItemTypeOption = {
  id: number;
  name: string;
};

type ItemWithImage = Item & {
  imageUrl?: string | null;
  imageURL?: string | null;
  image?: { url?: string | null } | null;
};

const TOKENS = {
  title: '#172b4d',
  muted: 'rgba(17, 24, 39, 0.55)',
  controlBg: '#f3f4f6',
  controlText: 'rgba(17, 24, 39, 0.45)',
  radiusControl: 10,
  radiusCard: 8,
  radiusImage: 10,
  teal: '#00a8b5',
  imageBg: '#0b0f16',
  cardMinWidth: 220,
};

function formatUnits(n: number): string {
  return `${n.toLocaleString()} units`;
}

function isLowStock(item: Item): boolean {
  return Number(item.stockCount) <= Number(item.lowStockThreshold);
}

function getItemImageUrl(item: Item): string | null {
  const it = item as ItemWithImage;
  return it.imageUrl ?? it.imageURL ?? it.image?.url ?? null;
}

const PLACEHOLDER_SRC = '/placeholder.svg';

export const InventoryView: React.FC<InventoryViewProps> = ({ inventory, onAddItem }) => {
  
const LoadingDots = () => (
  <Box sx={{ display: 'flex', gap: 1 }}>
    {[0, 1, 2].map((i) => (
      <Box
        key={i}
        sx={{
          width: 8,
          height: 8,
          borderRadius: '50%',
          backgroundColor: '#374151',
          pointerEvents: 'none',
          animation: 'dotPulse 1.4s infinite ease-in-out',
          animationDelay: `${i * 0.15}s`,
          '@keyframes dotPulse': {
            '0%, 80%, 100%': { opacity: 0.3 },
            '40%': { opacity: 1 },
          },
        }}
      />
    ))}
  </Box>
);

  const { apiClient } = useApi();

  // UI state
  const [view, setView] = useState<ViewMode>('card');
  const [searchTerm, setSearchTerm] = useState('');
  const [activeItemTypeId, setActiveItemTypeId] = useState<number | null>(null);
  const [scannerOpen, setScannerOpen] = useState(false);

  const handleSearchChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => setSearchTerm(e.target.value),
    [],
  );
  const clearSearch = useCallback(() => setSearchTerm(''), []);
  const handleQrClick = useCallback(() => {
    setScannerOpen(true);
  }, []);
  const handleBarcodeScan = useCallback((scannedBarcode: string) => {
    setSearchTerm(scannedBarcode);
    setScannerOpen(false);
  }, []);

  // Responsive preview sizing
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('sm'));

  // Measure ONE stable container width
  const gridMeasureRef = React.useRef<HTMLDivElement | null>(null);
  const [gridWidth, setGridWidth] = useState<number>(0);
  const loadedImagesRef = React.useRef<Set<string>>(new Set());

  // Filter dropdown
  const [filterAnchorEl, setFilterAnchorEl] = useState<null | HTMLElement>(null);
  const filterOpen = Boolean(filterAnchorEl);
  const [selectedItemTypeIds, setSelectedItemTypeIds] = useState<Set<number>>(new Set());

  // ItemTypes (categories)
  const [allItemTypes, setAllItemTypes] = useState<ItemTypeOption[]>([]);
  const [loadingItemTypes, setLoadingItemTypes] = useState(false);

  useEffect(() => {
    const fetchItemTypes = async () => {
      if (!apiClient) return;

      setLoadingItemTypes(true);
      try {
        const types = await apiClient.getItemTypes();
        const normalized: ItemTypeOption[] = (types || [])
          .filter((t: ItemTypeOption) => typeof t?.id === 'number' && typeof t?.name === 'string')
          .slice()
          .sort((a: ItemTypeOption, b: ItemTypeOption) => a.name.localeCompare(b.name));
        setAllItemTypes(normalized);
      } catch {
        // Fallback: derive from inventory
        const map = new Map<number, string>();
        inventory.forEach((item) => {
          if (typeof item?.itemTypeId === 'number') {
            const name = item?.itemType?.name?.trim();
            if (name) map.set(item.itemTypeId, name);
          }
        });

        const derived = Array.from(map.entries())
          .map(([id, name]) => ({ id, name }))
          .sort((a, b) => a.name.localeCompare(b.name));

        setAllItemTypes(derived);
      } finally {
        setLoadingItemTypes(false);
      }
    };

    fetchItemTypes();
  }, [apiClient, inventory]);

  // ResizeObserver to track container width
  useEffect(() => {
    const el = gridMeasureRef.current;
    if (!el) return;

    const ro = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      setGridWidth(entry.contentRect.width);
    });

    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // How many columns fit for the current width (card view)
  const gridGapPx = 24; // sm gap (3) => 24px
  const columns = useMemo(() => {
    if (!gridWidth) return 3;
    return Math.max(
      1,
      Math.floor((gridWidth + gridGapPx) / (TOKENS.cardMinWidth + gridGapPx)),
    );
  }, [gridWidth]);

  // Dynamic preview limit:
  const previewLimit = useMemo(() => {
    if (isMobile) return 4;
    return Math.max(3, columns);
  }, [isMobile, columns]);

  const itemTypeNameById = useMemo(() => {
    const m = new Map<number, string>();
    allItemTypes.forEach((t) => m.set(t.id, t.name));
    inventory.forEach((i) => {
      if (typeof i?.itemTypeId === 'number') {
        const fallback = i?.itemType?.name?.trim();
        if (fallback && !m.has(i.itemTypeId)) m.set(i.itemTypeId, fallback);
      }
    });
    return m;
  }, [allItemTypes, inventory]);

  const openFilter = useCallback((e: React.MouseEvent<HTMLElement>) => {
    setFilterAnchorEl(e.currentTarget);
  }, []);

  const closeFilter = useCallback(() => {
    setFilterAnchorEl(null);
  }, []);

  const clearAllFilters = useCallback(() => {
    setSelectedItemTypeIds(new Set());
  }, []);

  const toggleTypeChecked = useCallback((id: number) => {
    setSelectedItemTypeIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const filteredItems = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();

    return (inventory || []).filter((item) => {
      if (!item?.name || typeof item.itemTypeId !== 'number') return false;

      const matchesActive = activeItemTypeId === null || item.itemTypeId === activeItemTypeId;
      const matchesSearch =
        !q ||
        item.name.toLowerCase().includes(q) ||
        (item.barcode && item.barcode.toLowerCase().includes(q));
      const matchesFilter =
        selectedItemTypeIds.size === 0 || selectedItemTypeIds.has(item.itemTypeId);

      return matchesActive && matchesSearch && matchesFilter;
    });
  }, [inventory, searchTerm, activeItemTypeId, selectedItemTypeIds]);

  // Group by itemTypeId; categories alphabetical by name; items alphabetical by name
  const grouped = useMemo(() => {
    const map = new Map<number, Item[]>();

    filteredItems.forEach((item) => {
      const typeId = item.itemTypeId;
      if (!map.has(typeId)) map.set(typeId, []);
      map.get(typeId)!.push(item);
    });

    const groups = Array.from(map.entries()).map(([itemTypeId, items]) => {
      const name = itemTypeNameById.get(itemTypeId) ?? 'Uncategorized';
      const sortedItems = items.slice().sort((a, b) => a.name.localeCompare(b.name));
      return { itemTypeId, itemTypeName: name, items: sortedItems };
    });

    groups.sort((a, b) => a.itemTypeName.localeCompare(b.itemTypeName));
    return groups;
  }, [filteredItems, itemTypeNameById]);

  const isCategoryPage = activeItemTypeId !== null;
  const showFilterControls = !isCategoryPage;

  // === NEW LOGIC FOR PREVIEW / SEE ALL ===
  const selectedCategoryCount = selectedItemTypeIds.size;

  // Only apply preview when:
  // - not on a category page
  // - AND (no filter OR filter has 2+ categories)
  // - AND no search text (search should show everything that matches)
  const shouldUsePreview = useMemo(() => {
    if (isCategoryPage) return false;
    if (searchTerm.trim().length > 0) return false;
    if (selectedCategoryCount === 1) return false;
    return true; // 0 selected (no filter) OR 2+ selected
  }, [isCategoryPage, searchTerm, selectedCategoryCount]);

  const breadcrumb = isCategoryPage ? (
    <Box sx={{ mb: 1.5, color: TOKENS.muted, fontSize: '1rem' }}>
      <Button
        variant="text"
        onClick={() => {
          closeFilter();
          setActiveItemTypeId(null);
        }}
        sx={{
          minWidth: 'auto',
          p: 0,
          textTransform: 'none',
          color: TOKENS.muted,
          fontWeight: 500,
          '&:hover': { background: 'transparent', color: 'rgba(17,24,39,0.75)' },
        }}
      >
        Inventory
      </Button>
      <Box component="span" sx={{ mx: 1.25, color: 'rgba(17, 24, 39, 0.35)' }}>
        /
      </Box>
      <Box component="span" sx={{ color: 'rgba(17,24,39,0.75)', fontWeight: 600 }}>
        {itemTypeNameById.get(activeItemTypeId) ?? 'Category'}
      </Box>
    </Box>
  ) : null;

  const ControlsRow = (
    <Stack direction="row" alignItems="center" spacing={isMobile ? 0.75 : 1.5} sx={{ width: '100%', mt: 2 }}>
      {/* Search */}
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <TextField
          value={searchTerm}
          onChange={handleSearchChange}
          placeholder="Search"
          size="small"
          fullWidth
          InputProps={{
            startAdornment: (
              <InputAdornment position="start">
                <SearchIcon sx={{ color: TOKENS.controlText }} fontSize="small" />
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
                          color: TOKENS.controlText,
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
                    onClick={handleQrClick}
                    aria-label="Scan barcode"
                    disableRipple
                    sx={{
                      color: TOKENS.controlText,
                      '&:hover': { backgroundColor: 'transparent' },
                      '&:active': { backgroundColor: 'transparent' },
                    }}
                  >
                    <QrIcon sx={{ fontSize: 22 }} />
                  </IconButton>
                </Stack>
              </InputAdornment>
            ),
            sx: {
              height: 44,
              borderRadius: `${TOKENS.radiusControl}px`,
              background: TOKENS.controlBg,
              '& fieldset': { border: 'none' },
              '& input::placeholder': { color: TOKENS.controlText, opacity: 1 },
            },
          }}
        />
      </Box>

      {/* Filter by (hidden on category page) */}
      {showFilterControls && (
        isMobile ? (
          <IconButton
            onClick={openFilter}
            aria-label="Filter inventory"
            sx={{
              width: 44,
              height: 44,
              background: TOKENS.controlBg,
              color: TOKENS.controlText,
              borderRadius: `${TOKENS.radiusControl}px`,
              '&:hover': { background: TOKENS.controlBg },
            }}
          >
            <FilterListIcon sx={{ fontSize: 22 }} />
          </IconButton>
        ) : (
          <Button
            onClick={openFilter}
            variant="contained"
            disableElevation
            endIcon={
              <ArrowDownIcon
                sx={{
                  transition: 'tranform 0.2s',
                  transform: filterOpen ? 'rotate(180deg)' : 'rotate(0deg)',
                  fontSize: 20
                }}
              />
            }
            sx={{
              height: 44,
              px: 2,
              background: TOKENS.controlBg,
              color: TOKENS.controlText,
              borderRadius: `${TOKENS.radiusControl}px`,
              textTransform: 'none',
              fontWeight: 500,
              '&:hover': { background: TOKENS.controlBg },
              whiteSpace: 'nowrap',
            }}
          >
            Filter by 
          </Button>
        )
      )}

      {/* View toggle */}
      {isMobile ? (
        <IconButton
          onClick={() => setView(view === 'card' ? 'list' : 'card')}
          aria-label={view === 'card' ? 'Switch to list view' : 'Switch to card view'}
          sx={{
            width: 44,
            height: 44,
            background: TOKENS.controlBg,
            color: TOKENS.controlText,
            borderRadius: `${TOKENS.radiusControl}px`,
            '&:hover': { background: TOKENS.controlBg },
          }}
        >
          {view === 'card' ? <ListIcon sx={{ fontSize: 18 }} /> : <GridIcon sx={{ fontSize: 18 }} />}
        </IconButton>
      ) : (
        <Box
          sx={{
            display: 'inline-flex',
            gap: 0.75,
            background: TOKENS.controlBg,
            borderRadius: `${TOKENS.radiusControl}px`,
            height: 44,
            p: 0.5,
            flexShrink: 0,
          }}
        >
          <IconButton
            size="small"
            onClick={() => setView('card')}
            aria-pressed={view === 'card'}
            sx={{
              width: 40,
              height: 36,
              borderRadius: '10px',
              color: view === 'card' ? '#111827' : TOKENS.controlText,
              background: view === 'card' ? '#ffffff' : 'transparent',
            }}
          >
            <GridIcon sx={{ fontSize: 18 }} />
          </IconButton>

          <IconButton
            size="small"
            onClick={() => setView('list')}
            aria-pressed={view === 'list'}
            sx={{
              width: 40,
              height: 36,
              borderRadius: '10px',
              color: view === 'list' ? '#111827' : TOKENS.controlText,
              background: view === 'list' ? '#ffffff' : 'transparent',
            }}
          >
            <ListIcon sx={{ fontSize: 18 }} />
          </IconButton>
        </Box>
      )}
    </Stack>
  );

  const FilterMenu = (
    <Menu
      anchorEl={filterAnchorEl}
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
      <Box sx={{ px: 1, pt: 0.5, pb: 0.75, display: 'flex', justifyContent: 'space-between' }}>
        <Typography sx={{ fontSize: 13, color: TOKENS.muted, fontWeight: 600 }}>
          Categories
        </Typography>

        <Button
          variant="text"
          onClick={clearAllFilters}
          disabled={selectedItemTypeIds.size === 0}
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

      {loadingItemTypes ? (
        <MenuItem disabled>
          <ListItemText primary={<em>Loading categories...</em>} />
        </MenuItem>
      ) : (
        allItemTypes.map((t) => (
          <MenuItem key={t.id} onClick={() => toggleTypeChecked(t.id)} sx={{ borderRadius: 1 }}>
            <Checkbox
              size="small"
              checked={selectedItemTypeIds.has(t.id)}
              sx={{
                p: 0.5,
                mr: 1,
                color: '#111827',
                '&.Mui-checked': { color: '#111827' },
              }}
            />
            <ListItemText primary={t.name} />
          </MenuItem>
        ))
      )}
    </Menu>
  );

  const CategoryHeader = ({
    itemTypeId,
    name,
    showSeeAll,
    isFirst,
  }: {
    itemTypeId: number;
    name: string;
    showSeeAll: boolean;
    isFirst?: boolean;
  }) => (
    <Stack
      direction="row"
      alignItems="center"
      justifyContent="space-between"
      sx={{ mb: 1.75, mt: isFirst ? 0 : 3 }}
    >
      <Typography
        sx={{
          fontSize: '1.35rem',
          fontWeight: 600,
          letterSpacing: '-0.01em',
          color: '#111827',
        }}
      >
        {name}
      </Typography>

      {showSeeAll && (
        <Button
          variant="text"
          onClick={() => {
            closeFilter();
            setActiveItemTypeId(itemTypeId);
          }}
          sx={{
            textTransform: 'none',
            color: TOKENS.muted,
            fontWeight: 500,
            '&:hover': { background: 'transparent', color: 'rgba(17,24,39,0.7)' },
          }}
        >
          See All <Box component="span" sx={{ ml: 0.5 }} aria-hidden="true">›</Box>
        </Button>
      )}
    </Stack>
  );

  const ItemCard = ({ item }: { item: Item }) => {
    const low = isLowStock(item);
    const imgUrl = getItemImageUrl(item);

    const [loading, setLoading] = useState(() => {
      if (!imgUrl) return false;
      return !loadedImagesRef.current.has(imgUrl);
    });

    return (
      <Box
        role="button"
        tabIndex={0}
        sx={{
          borderRadius: `${TOKENS.radiusCard}px`,
          p: 0.75,
          '&:hover': { background: TOKENS.controlBg },
          cursor: 'pointer',
        }}
      >
        <Box
          sx={{
            position: 'relative',
            height: 240,
            borderRadius: `${TOKENS.radiusImage}px`,
            background: '#ffffff',
            overflow: 'hidden',
            mb: 1.5,
          }}
        >
          {loading && (
            <Box
              sx={{
                position: 'absolute',
                inset: 0,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                zIndex: 2,
              }}
            >
              <LoadingDots />
            </Box>
          )}

          <Box
            component="img"
            src={imgUrl || PLACEHOLDER_SRC}
            alt={item.name}
            onLoad={() => {
              if (imgUrl) loadedImagesRef.current.add(imgUrl);
              setLoading(false);
            }}
            onError={(e: React.SyntheticEvent<HTMLImageElement>) => {
              e.currentTarget.src = PLACEHOLDER_SRC;
              setLoading(false);
            }}
            sx={{
              width: '100%',
              height: '100%',
              objectFit: 'cover',
              opacity: loading ? 0 : 1,
              transition: 'opacity 0.60s ease',
            }}
          />

        </Box>


        <Typography sx={{ fontSize: '1.1rem', fontWeight: 600 }}>
          {item.name}
        </Typography>

        <Typography
          sx={{
            mt: 1,
            fontSize: '0.98rem',
            fontWeight: 400,
            color: low ? '#dc2626' : TOKENS.muted,
          }}
        >
          {formatUnits(Number(item.stockCount || 0))}
          {low && (
            <Box
              component="span"
              aria-hidden="true"
              sx={{ mx: 0.4, fontSize: '1.02em', lineHeight: 0 }}
            >
              •
            </Box>
          )}
          {low && 'Low Stock'}
        </Typography>
      </Box>
    );
  };

  const ItemRow = ({ item }: { item: Item }) => {
    const low = isLowStock(item);
    const imgUrl = getItemImageUrl(item);

    const [loading, setLoading] = useState(() => {
      if (!imgUrl) return false;
      return !loadedImagesRef.current.has(imgUrl);
    });


    return (
      <Box
        role="button"
        tabIndex={0}
        sx={{
          display: 'grid',
          gridTemplateColumns: '88px 1fr 24px',
          alignItems: 'center',
          gap: 2,
          py: 2,
          borderBottom: '1px solid #eef0f3',
          cursor: 'pointer',
        }}
      >
        <Box
          sx={{
            position: 'relative',
            width: 88,
            height: 88,
            borderRadius: 2,
            background: '#ffffff',
            overflow: 'hidden',
          }}
        >
          {loading && (
            <Box
              sx={{
                position: 'absolute',
                inset: 0,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                zIndex: 1,
              }}
            >
              <LoadingDots />
            </Box>
          )}

          <Box
            component="img"
            src={imgUrl || PLACEHOLDER_SRC}
            alt={item.name}
            onLoad={() => {
              if (imgUrl) loadedImagesRef.current.add(imgUrl);
              setLoading(false);
            }}

            onError={(e: React.SyntheticEvent<HTMLImageElement>) => {
              e.currentTarget.src = PLACEHOLDER_SRC;
              setLoading(false);
            }}
            sx={{ 
              width: '100%', 
              height: '100%', 
              objectFit: 'cover', 
              opacity: loading ? 0 : 1, 
              transition: 'opacity 0.35s ease' }}
          />

        </Box>


        <Box sx={{ minWidth: 0 }}>
          <Typography sx={{ fontSize: '1.1rem', fontWeight: 600, color: '#111827' }}>
            {item.name}
          </Typography>
          <Typography
            sx={{
              mt: 0.75,
              fontSize: '0.98rem',
              color: low ? '#dc2626' : TOKENS.muted,
            }}
          >
            {formatUnits(Number(item.stockCount || 0))}
            {low && (
              <Box
                component="span"
                aria-hidden="true"
                sx={{ mx: 0.4, fontSize: '1.02em', lineHeight: 0 }}
              >
                •
              </Box>
            )}
            {low && 'Low Stock'}
          </Typography>
        </Box>

        <ChevronRightIcon sx={{ color: TOKENS.controlText, fontSize: 26 }} />
      </Box>
    );
  };

  const renderCategoryItems = (items: Item[], showPreview: boolean) => {
    const slice = showPreview ? items.slice(0, previewLimit) : items;

    if (view === 'card') {
      return (
        <Box
          sx={{
            display: 'grid',
            // Mobile always >= 2 cols
            gridTemplateColumns: {
              xs: 'repeat(2, minmax(0, 1fr))',
              sm: `repeat(auto-fill, minmax(${TOKENS.cardMinWidth}px, 1fr))`,
            },
            gap: { xs: 2, sm: 3 },
            alignItems: 'start',
            justifyContent: 'start',
          }}
        >
          {slice.map((item) => (
            <ItemCard key={item.id} item={item} />
          ))}
        </Box>
      );
    }

    return (
      <Box>
        {slice.map((item) => (
          <ItemRow key={item.id} item={item} />
        ))}
      </Box>
    );
  };

  return (
    <Box
      ref={gridMeasureRef}
      sx={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        minHeight: 0, // IMPORTANT: allows the scroll area to actually shrink
        overflow: 'hidden', // prevents the whole page from scrolling
      }}
    >
      {/* ===== Fixed (non-scrolling) header area ===== */}
      <Box sx={{ flex: '0 0 auto' }}>
        {breadcrumb}

        {/* Header */}
        <Box sx={{ mb: 2 }}>
          <Typography
            sx={{
              fontSize: '2.1rem',
              fontWeight: 600,
              letterSpacing: '-0.02em',
              color: TOKENS.title,
              lineHeight: 1.1,
            }}
          >
            Inventory
          </Typography>

          <Typography sx={{ mt: 1, color: TOKENS.muted, fontSize: '1rem' }}>
            Browse and manage inventory by category
          </Typography>

          {ControlsRow}
          {showFilterControls && FilterMenu}
        </Box>
      </Box>

      {/* ===== Scrolling items area ===== */}
      <Box
        sx={{
          flex: '1 1 auto',
          minHeight: 0, // IMPORTANT: enables scrolling inside this box
          overflowY: 'auto',
          overflowX: 'hidden',
          pb: 6, // smaller buffer so less white space at the bottom
          pr: 1,
          scrollbarGutter: 'stable',
          scrollbarColor: `${TOKENS.controlBg} transparent`,
          '&::-webkit-scrollbar': {
            width: 8,
          },
          '&::-webkit-scrollbar-thumb': {
            backgroundColor: TOKENS.controlBg,
            borderRadius: 999,
          },
          '&::-webkit-scrollbar-track': {
            backgroundColor: 'transparent',
          },
          ...(isMobile
            ? {
                scrollbarWidth: 'none',
                '&::-webkit-scrollbar': { width: 0, height: 0 },
              }
            : null),
        }}
      >
        {/* Content */}
        {grouped.length === 0 ? (
          <Box sx={{ mt: 4 }}>
            <Typography sx={{ color: TOKENS.muted }}>No items found.</Typography>
          </Box>
        ) : (
          <Box>
            {grouped.map(({ itemTypeId, itemTypeName, items }, index) => {
              if (!items.length) return null;

              const showPreview = shouldUsePreview;
              const showSeeAll = !isCategoryPage && showPreview && items.length > previewLimit;

              return (
                <Box key={itemTypeId} sx={{ mt: 0 }}>
                  <CategoryHeader
                    itemTypeId={itemTypeId}
                    name={itemTypeName}
                    showSeeAll={showSeeAll}
                    isFirst={index === 0}
                  />
                  {renderCategoryItems(items, showPreview)}
                </Box>
              );
            })}
          </Box>
        )}
      </Box>

      {/* Floating Add Item Button */}
      {onAddItem && (
        <Fab
          color="primary"
          aria-label="Add new item"
          onClick={onAddItem}
          sx={{
            position: 'fixed',
            bottom: 32,
            right: 32,
            zIndex: 100,
            boxShadow: 6,
            backgroundColor: '#111827',
            '&:hover': { backgroundColor: '#0b1220' },
          }}
        >
          <AddIcon />
        </Fab>
      )}

      <BarcodeScanner
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onScan={handleBarcodeScan}
        title="Scan Barcode"
      />
    </Box>
  );
};
