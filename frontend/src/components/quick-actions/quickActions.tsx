import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Alert,
  Box,
  Button,
  Checkbox,
  CircularProgress,
  Divider,
  IconButton,
  InputAdornment,
  ListItemText,
  Menu,
  MenuItem,
  Paper,
  Stack,
  TextField,
  Tooltip,
  Typography,
  useMediaQuery,
  useTheme,
} from "@mui/material";
import {
  Add as AddIcon,
  Clear as ClearIcon,
  DeleteOutline as DeleteIcon,
  FilterList as FilterListIcon,
  QrCodeScanner as QrIcon,
  Remove as RemoveIcon,
  Search as SearchIcon,
} from "@mui/icons-material";
import { useNavigate } from "react-router-dom";
import { useApiClient } from "../../contexts/useApi";
import type { Item } from "../../utils/types";
import { BarcodeScanner } from "../../components/BarcodeScanner";
import type { QuickActionConfig, QuantityMode } from "./quickActions.shared";

type ItemWithType = Item & { itemType?: { name?: string | null } | null };
type ItemWithCategoryObj = Item & { category?: { name?: string | null } | null };
type ItemWithCategoryName = Item & { categoryName?: string | null };
type ItemWithCategoryString = Item & { category?: string | null };
type ItemWithMinStock = Item & { minimumStockLevel?: number | null };

const getItemCategoryName = (item: Item): string => {
  const typeName = (item as ItemWithType).itemType?.name;
  if (typeName && typeof typeName === "string") return typeName;

  const a = item as ItemWithCategoryObj;
  const b = item as ItemWithCategoryName;
  const c = item as ItemWithCategoryString;

  const byObj = a.category?.name;
  if (byObj && typeof byObj === "string") return byObj;

  const byName = b.categoryName;
  if (byName && typeof byName === "string") return byName;

  const byString = c.category;
  if (byString && typeof byString === "string") return byString;

  return "Other";
};

const getItemMinStock = (item: Item): number | undefined => {
  const x = item as ItemWithMinStock;
  const v = x.minimumStockLevel;
  return typeof v === "number" ? v : undefined;
};

const MAX_QTY = 10000;

const useQuantityConstraints = (mode: QuantityMode) => {
  const clamp = useCallback(
    (next: number, maxStock: number) => {
      const clampedToGlobal = Math.max(1, Math.min(next, MAX_QTY));
      if (mode === "capToStock") {
        return Math.max(1, Math.min(clampedToGlobal, Math.max(1, maxStock)));
      }
      return clampedToGlobal;
    },
    [mode]
  );

  return { clamp };
};

const countHardLines = (text: string) => text.split("\n").length;

const normalizeQtyInput = (raw: string) => {
  const trimmed = raw.trim();
  if (trimmed === "") return "";

  if (trimmed.includes("-")) return null;

  const lower = trimmed.toLowerCase();

  if (/[a-df-z]/.test(lower)) return null;

  const hasE = lower.includes("e");
  const hasDigit = /\d/.test(lower);

  if (hasE) {
    if (!hasDigit && /^e+$/.test(lower)) return "3";
    return null;
  }

  const mapped = lower;

  if (!/^\d+$/.test(mapped)) return null;

  return mapped;
};

export const QuickActionsPage: React.FC<{ config: QuickActionConfig }> = ({
  config,
}) => {
  const navigate = useNavigate();
  const apiClient = useApiClient();
  const theme = useTheme();
  const isMdDown = useMediaQuery(theme.breakpoints.down("lg"));
  const isMobile = useMediaQuery(theme.breakpoints.down("sm"));

  const quantityMode = config.quantityMode ?? "unbounded";
  const { clamp } = useQuantityConstraints(quantityMode);

  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitLoading, setSubmitLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [searchTerm, setSearchTerm] = useState("");
  const [selectedCats, setSelectedCats] = useState<string[]>([]);
  const [expandedCats, setExpandedCats] = useState<Set<string>>(new Set());
  const [filterAnchor, setFilterAnchor] = useState<HTMLElement | null>(null);
  const [scannerOpen, setScannerOpen] = useState(false);
  const summaryListRef = useRef<HTMLDivElement | null>(null);
  const prevSelectedCountRef = useRef(0);
  const noticeTimeoutsRef = useRef<Record<number, number>>({});
  const descriptionInputRef = useRef<HTMLInputElement | HTMLTextAreaElement | null>(null);
  const filterOpen = Boolean(filterAnchor);

  const [quantities, setQuantities] = useState<Record<number, number>>({});
  const [description, setDescription] = useState("");
  const [selectedOrder, setSelectedOrder] = useState<number[]>([]);
  const [qtyNotices, setQtyNotices] = useState<Record<number, string>>({});

  const [qtyInputs, setQtyInputs] = useState<Record<number, string>>({});

  useEffect(() => {
    const html = document.documentElement;
    const body = document.body;

    const prevHtmlOverflow = html.style.overflow;
    const prevBodyOverflow = body.style.overflow;
    const prevHtmlHeight = html.style.height;
    const prevBodyHeight = body.style.height;

    html.style.overflow = "hidden";
    body.style.overflow = "hidden";
    html.style.height = "100%";
    body.style.height = "100%";

    return () => {
      html.style.overflow = prevHtmlOverflow;
      body.style.overflow = prevBodyOverflow;
      html.style.height = prevHtmlHeight;
      body.style.height = prevBodyHeight;
    };
  }, []);

  useEffect(() => {
    return () => {
      for (const id of Object.keys(noticeTimeoutsRef.current)) {
        window.clearTimeout(noticeTimeoutsRef.current[Number(id)]);
      }
    };
  }, []);

  const fetchItems = useCallback(async () => {
    try {
      setLoading(true);
      const data = await apiClient.getItems();
      setItems(data);
    } catch (err) {
      console.error("Failed to load items", err);
      setError("Failed to load inventory items.");
    } finally {
      setLoading(false);
    }
  }, [apiClient]);

  useEffect(() => {
    fetchItems();
  }, [fetchItems]);

  const categories = useMemo(() => {
    const names = new Set(items.map(getItemCategoryName));
    return Array.from(names).sort((a, b) => a.localeCompare(b));
  }, [items]);

  const filteredBySearch = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return items;

    return items.filter((item) => {
      const nameOk = item.name?.toLowerCase().includes(q);
      const barcodeOk =
        typeof item.barcode === "string" &&
        item.barcode.toLowerCase().includes(q);
      return Boolean(nameOk || barcodeOk);
    });
  }, [items, searchTerm]);

  const filteredByCategory = useMemo(() => {
    if (selectedCats.length === 0) return filteredBySearch;
    const catSet = new Set(selectedCats);
    return filteredBySearch.filter((i) => catSet.has(getItemCategoryName(i)));
  }, [filteredBySearch, selectedCats]);

  const grouped = useMemo(() => {
    const map = new Map<string, Item[]>();
    for (const item of filteredByCategory) {
      const cat = getItemCategoryName(item);
      const arr = map.get(cat) ?? [];
      arr.push(item);
      map.set(cat, arr);
    }

    for (const [k, arr] of map.entries()) {
      arr.sort((a, b) => (a.name ?? "").localeCompare(b.name ?? ""));
      map.set(k, arr);
    }

    const ordered: Array<{ name: string; items: Item[] }> = [];
    const seen = new Set<string>();

    for (const cat of categories) {
      const arr = map.get(cat);
      if (arr && arr.length > 0) {
        ordered.push({ name: cat, items: arr });
        seen.add(cat);
      }
    }

    for (const [cat, arr] of map.entries()) {
      if (!seen.has(cat) && arr.length > 0) ordered.push({ name: cat, items: arr });
    }

    return ordered;
  }, [filteredByCategory, categories]);

  const selectedCount = useMemo(
    () => Object.keys(quantities).length,
    [quantities]
  );

  const selectedIds = useMemo(() => {
    const selectedSet = new Set(
      Object.keys(quantities)
        .map((k) => parseInt(k, 10))
        .filter((n) => Number.isFinite(n))
    );

    const ordered = selectedOrder.filter((id) => selectedSet.has(id));
    if (ordered.length === selectedSet.size) return ordered;

    const missing: number[] = [];
    for (const id of selectedSet) {
      if (!selectedOrder.includes(id)) missing.push(id);
    }
    return ordered.concat(missing);
  }, [quantities, selectedOrder]);

  const selectedItems = useMemo(() => {
    const byId = new Map(items.map((i) => [i.id, i]));
    return selectedIds
      .map((id) => byId.get(id))
      .filter((x): x is Item => Boolean(x));
  }, [items, selectedIds]);

  useEffect(() => {
    const prevCount = prevSelectedCountRef.current;
    const nextCount = selectedItems.length;
    if (nextCount > prevCount) {
      const el = summaryListRef.current;
      if (el) {
        el.scrollTop = el.scrollHeight;
      }
    }
    prevSelectedCountRef.current = nextCount;
  }, [selectedItems.length]);

  const isSingleCategoryFilter = selectedCats.length === 1;

  const isLowStock = (item: Item) => {
    const min = getItemMinStock(item);
    if (typeof min !== "number") return false;
    return item.stockCount < min;
  };

  const showQtyNotice = useCallback((itemId: number, message: string) => {
    setQtyNotices((prev) => ({ ...prev, [itemId]: message }));

    const existing = noticeTimeoutsRef.current[itemId];
    if (existing) window.clearTimeout(existing);

    window.requestAnimationFrame(() => {
      const container = summaryListRef.current;
      if (!container) return;
      const row = container.querySelector<HTMLElement>(
        `[data-qty-item-id="${itemId}"]`
      );
      if (!row) return;

      const containerRect = container.getBoundingClientRect();
      const rowRect = row.getBoundingClientRect();
      const noticeAllowance = 28;
      const padding = 8;
      const overflowBottom = rowRect.bottom + noticeAllowance - containerRect.bottom;
      if (overflowBottom > 0) {
        container.scrollTop += overflowBottom + padding;
      }
    });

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

  const toggleCardSelection = useCallback((item: Item) => {
    setQuantities((prev) => {
      const current = prev[item.id];
      if (typeof current === "number") {
        const next = { ...prev };
        delete next[item.id];
        return next;
      }
      return { ...prev, [item.id]: 1 };
    });
    setSelectedOrder((prev) => {
      if (prev.includes(item.id)) {
        return prev.filter((id) => id !== item.id);
      }
      return [...prev, item.id];
    });
    setQtyInputs((prev) => {
      if (Object.prototype.hasOwnProperty.call(prev, item.id)) {
        const next = { ...prev };
        delete next[item.id];
        return next;
      }
      return prev;
    });
  }, []);

  const setQty = useCallback(
    (item: Item, nextRaw: number) => {
      const maxStock = item.stockCount;
      const next = clamp(nextRaw, maxStock);
      setQuantities((prev) => ({ ...prev, [item.id]: next }));
    },
    [clamp]
  );

  const incQty = useCallback(
    (item: Item) => {
      const current = quantities[item.id] ?? 1;
      setQty(item, current + 1);
      setQtyInputs((prev) => {
        if (!Object.prototype.hasOwnProperty.call(prev, item.id)) return prev;
        const next = { ...prev };
        delete next[item.id];
        return next;
      });
    },
    [quantities, setQty]
  );

  const decQty = useCallback(
    (item: Item) => {
      const current = quantities[item.id] ?? 1;
      setQty(item, current - 1);
      setQtyInputs((prev) => {
        if (!Object.prototype.hasOwnProperty.call(prev, item.id)) return prev;
        const next = { ...prev };
        delete next[item.id];
        return next;
      });
    },
    [quantities, setQty]
  );

  const removeSelected = useCallback((itemId: number) => {
    setQuantities((prev) => {
      const next = { ...prev };
      delete next[itemId];
      return next;
    });
    setSelectedOrder((prev) => prev.filter((id) => id !== itemId));
    setQtyNotices((prev) => {
      if (!Object.prototype.hasOwnProperty.call(prev, itemId)) return prev;
      const next = { ...prev };
      delete next[itemId];
      return next;
    });
    const existing = noticeTimeoutsRef.current[itemId];
    if (existing) {
      window.clearTimeout(existing);
      delete noticeTimeoutsRef.current[itemId];
    }
    setQtyInputs((prev) => {
      if (!Object.prototype.hasOwnProperty.call(prev, itemId)) return prev;
      const next = { ...prev };
      delete next[itemId];
      return next;
    });
  }, []);

  const handleQtyFocus = useCallback((itemId: number, currentQty: number) => {
    if (currentQty === 1) {
      setQtyInputs((prev) => ({ ...prev, [itemId]: "" }));
    }
  }, []);

  const commitQty = useCallback(
    (item: Item, rawValue: string) => {
      const normalized = normalizeQtyInput(rawValue);

      if (normalized === null) {
        setQtyInputs((prev) => {
          if (!Object.prototype.hasOwnProperty.call(prev, item.id)) return prev;
          const next = { ...prev };
          delete next[item.id];
          return next;
        });
        return;
      }

      if (normalized === "") {
        setQty(item, 1);
        setQtyInputs((prev) => {
          if (!Object.prototype.hasOwnProperty.call(prev, item.id)) return prev;
          const next = { ...prev };
          delete next[item.id];
          return next;
        });
        return;
      }

      const parsed = parseInt(normalized, 10);
      if (!Number.isFinite(parsed)) return;

      const bounded = Math.min(parsed, MAX_QTY);
      setQty(item, bounded);
      setQtyInputs((prev) => {
        if (!Object.prototype.hasOwnProperty.call(prev, item.id)) return prev;
        const next = { ...prev };
        delete next[item.id];
        return next;
      });
    },
    [setQty]
  );

  const handleQtyInput = useCallback(
    (item: Item, rawValue: string) => {
      const normalized = normalizeQtyInput(rawValue);

      if (normalized === null) return;

      if (normalized === "") {
        setQtyInputs((prev) => ({ ...prev, [item.id]: "" }));
        return;
      }

      const parsed = parseInt(normalized, 10);
      if (!Number.isFinite(parsed)) return;

      const bounded = clamp(parsed, item.stockCount);
      if (quantityMode === "capToStock" && parsed > item.stockCount) {
        showQtyNotice(
          item.id,
          `You can't use more than the ${item.stockCount} in stock.`
        );
      } else if (quantityMode !== "capToStock" && parsed > MAX_QTY) {
        showQtyNotice(item.id, `10 000 is the max quantity allowed.`);
      }
      setQtyInputs((prev) => ({ ...prev, [item.id]: String(bounded) }));
      setQty(item, bounded);
    },
    [clamp, quantityMode, setQty, showQtyNotice]
  );

  const openFilter = (e: React.MouseEvent<HTMLElement>) => {
    setFilterAnchor(e.currentTarget);
  };

  const closeFilter = () => setFilterAnchor(null);

  const clearAllFilters = () => {
    setSelectedCats([]);
    setExpandedCats(new Set());
  };

  const toggleCategory = (cat: string) => {
    setSelectedCats((prev) => {
      const set = new Set(prev);
      if (set.has(cat)) set.delete(cat);
      else set.add(cat);

      const next = Array.from(set);
      if (next.length === 1) {
        setExpandedCats(new Set());
      }
      return next;
    });
  };

  const toggleSeeAll = (cat: string) => {
    setExpandedCats((prev) => {
      const next = new Set(prev);
      if (next.has(cat)) next.delete(cat);
      else next.add(cat);
      return next;
    });
  };

  const clearSearch = useCallback(() => setSearchTerm(""), []);

  const handleBarcodeScan = (scannedBarcode: string) => {
    setSearchTerm(scannedBarcode);
    setScannerOpen(false);
  };

  const handleDescriptionChange = useCallback((next: string) => {
    if (countHardLines(next) > 2) return;

    const el = descriptionInputRef.current;
    if (el && el.scrollHeight > el.clientHeight) return;

    setDescription(next);
  }, []);

  const handleConfirmTransaction = async () => {
    if (selectedCount === 0) return;

    setSubmitLoading(true);
    setError(null);

    try {
      const dateStr = new Date().toLocaleDateString("en-GB");
      const autoTaskName = `${config.taskNamePrefix} - ${dateStr}`;
      const finalDescription = description.trim() || config.defaultDescription;

      let targetTaskId = config.linkedTaskId;
      if (!targetTaskId) {
        const newTask = await apiClient.createTask({
          name: autoTaskName,
          description: finalDescription,
          priority: "NORMAL",
          startDate: new Date().toISOString(),
          type: config.taskType,
        });

        if (!newTask || !newTask.id) {
          throw new Error("Failed to create tracking task.");
        }
        targetTaskId = newTask.id;
      }

      for (const [idStr, qty] of Object.entries(quantities)) {
        const id = parseInt(idStr, 10);
        await apiClient.createStockMovement({
          itemId: id,
          movementTypeName: config.movementTypeName,
          quantity: qty,
          notes: finalDescription,
          taskId: targetTaskId,
        });
      }

      setQuantities({});
      setSelectedOrder([]);
      setQtyNotices({});
      setQtyInputs({});
      setDescription("");
      setSuccess(config.successMessage);

      setTimeout(() => {
        navigate("/", { state: { tab: "tasks" } });
      }, 1200);
    } catch (err: unknown) {
      console.error("Transaction failed:", err);
      const fallback = "Failed to process transaction.";
      const mapped = config.mapErrorMessage ? config.mapErrorMessage(err) : undefined;
      setError(mapped || (err instanceof Error ? err.message : fallback));
    } finally {
      setSubmitLoading(false);
    }
  };

  if (loading) {
    return (
      <Box
        sx={{
          minHeight: "50vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <CircularProgress />
      </Box>
    );
  }

  const rightPanelWidth = 420;

  const controlBg = "rgba(17, 24, 39, 0.06)";
  const borderCol = "rgba(17, 24, 39, 0.10)";
  const mutedText = "rgba(17, 24, 39, 0.55)";
  const searchBg = "#f3f4f6";
  const searchText = "rgba(17, 24, 39, 0.45)";
  const searchRadius = 10;

  return (
    <Box
      sx={{
        height: "100dvh",
        minHeight: 0,
        overflow: "hidden",
        boxSizing: "border-box",
        bgcolor: "background.paper",
        px: { xs: 2, sm: 3 },
        pt: { xs: 3, lg: "clamp(16px, 2.1vh, 28px)" },
        pb: { xs: 4, lg: "clamp(48px, 6.8vh, 88px)" },
        display: "flex",
        flexDirection: "column",
      }}
    >
      <Box sx={{ mb: 2, flex: "0 0 auto" }}>
        <Box sx={{ mb: 1.5, color: mutedText, fontSize: "1rem" }}>
          <Button
            variant="text"
            onClick={() => navigate("/", { state: { tab: "tasks" } })}
            sx={{
              minWidth: "auto",
              p: 0,
              textTransform: "none",
              color: mutedText,
              fontWeight: 500,
              "&:hover": { background: "transparent", color: "rgba(17,24,39,0.75)" },
            }}
          >
            My Tasks
          </Button>
          <Box component="span" sx={{ mx: 1.25, color: "rgba(17, 24, 39, 0.35)" }}>
            /
          </Box>
          <Box component="span" sx={{ color: "rgba(17,24,39,0.75)", fontWeight: 650 }}>
            {config.pageTitle}
          </Box>
        </Box>

        <Typography
          sx={{
            fontSize: "1.6rem",
            fontWeight: 600,
            letterSpacing: "-0.01em",
            color: "#111827",
            lineHeight: 1.05,
          }}
        >
          {config.pageTitle}
        </Typography>
        <Typography sx={{ mt: 0.75, fontSize: "0.88rem", color: mutedText }}>
          {config.pageSubtitle}
        </Typography>
      </Box>

      {error && (
        <Alert severity="error" sx={{ mb: 2, flex: "0 0 auto" }} onClose={() => setError(null)}>
          {error}
        </Alert>
      )}

      {success && (
        <Alert severity="success" sx={{ mb: 2, flex: "0 0 auto" }} onClose={() => setSuccess(null)}>
          {success}
        </Alert>
      )}

      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: isMdDown ? "1fr" : `1fr ${rightPanelWidth}px`,
          gap: 2.5,
          alignItems: "stretch",
          flex: 1,
          minHeight: 0,
          overflow: "hidden",
        }}
      >
        <Box
          sx={{
            display: "grid",
            gridTemplateRows: "auto 1fr",
            gap: 2,
            minHeight: 0,
            minWidth: 0,
          }}
        >
          <Box sx={{ display: "flex", gap: 1.5, alignItems: "center", flex: "0 0 auto" }}>
            <TextField
              fullWidth
              placeholder={config.searchPlaceholder}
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
                              "&:hover": { backgroundColor: "transparent" },
                              "&:active": { backgroundColor: "transparent" },
                            }}
                          >
                            <ClearIcon sx={{ fontSize: 20 }} />
                          </IconButton>

                          <Box
                            aria-hidden="true"
                            sx={{
                              width: "1px",
                              height: 22,
                              mx: 1,
                              backgroundColor: "rgba(17, 24, 39, 0.18)",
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
                          "&:hover": { backgroundColor: "transparent" },
                          "&:active": { backgroundColor: "transparent" },
                        }}
                      >
                        <QrIcon sx={{ fontSize: 22 }} />
                      </IconButton>
                    </Stack>
                  </InputAdornment>
                ),
                sx: {
                  height: 44,
                  borderRadius: `${searchRadius}px`,
                  background: searchBg,
                  "& fieldset": { border: "none" },
                  "& input::placeholder": { color: searchText, opacity: 1 },
                },
              }}
              sx={{
                "& .MuiOutlinedInput-root": {
                  bgcolor: searchBg,
                  borderRadius: `${searchRadius}px`,
                },
                "& .MuiOutlinedInput-notchedOutline": { borderColor: "transparent" },
                "&:hover .MuiOutlinedInput-notchedOutline": { borderColor: "transparent" },
              }}
            />

            <Tooltip title="Filter categories">
              <IconButton
                onClick={openFilter}
                aria-label="Filter categories"
                sx={{ width: 44, height: 44, borderRadius: 2.5, bgcolor: controlBg }}
              >
                <FilterListIcon />
              </IconButton>
            </Tooltip>

            {config.taskType === "DELIVERY" && (
              <Tooltip title="Add item (coming soon)">
                <span>
                  <IconButton
                    disabled
                    aria-label="Add item"
                    sx={{
                      width: 44,
                      height: 44,
                      borderRadius: 2.5,
                      bgcolor: "#000",
                      color: "#fff",
                      "&.Mui-disabled": { bgcolor: "#000", color: "rgba(255,255,255,0.65)" },
                    }}
                  >
                    <AddIcon sx={{ color: "#fff" }} />
                  </IconButton>
                </span>
              </Tooltip>
            )}

            <Menu
              anchorEl={filterAnchor}
              open={filterOpen}
              onClose={closeFilter}
              anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
              transformOrigin={{ vertical: "top", horizontal: "right" }}
              PaperProps={{
                sx: {
                  mt: 1,
                  borderRadius: 2,
                  border: "1px solid #e5e7eb",
                  boxShadow: "0 10px 25px rgba(0, 0, 0, 0.08)",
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
                  display: "flex",
                  justifyContent: "space-between",
                }}
              >
                <Typography sx={{ fontSize: 13, color: "rgba(17, 24, 39, 0.55)", fontWeight: 600 }}>
                  Categories
                </Typography>
                <Button
                  variant="text"
                  onClick={clearAllFilters}
                  disabled={selectedCats.length === 0}
                  sx={{
                    textTransform: "none",
                    p: 0,
                    minWidth: "auto",
                    fontSize: 13,
                    color: "#111827",
                    fontWeight: 500,
                    "&:hover": { background: "transparent" },
                    "&.Mui-disabled": { color: "rgba(17, 24, 39, 0.35)" },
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
                          color: "#111827",
                          "&.Mui-checked": { color: "#111827" },
                        }}
                      />
                      <ListItemText primary={cat} />
                    </MenuItem>
                  );
                })
              )}
            </Menu>
          </Box>

          <Box
            sx={{
              minHeight: 0,
              overflow: "auto",
              pr: 1,
              overscrollBehavior: "contain",
            }}
          >
            {grouped.length === 0 ? (
              <Paper
                variant="outlined"
                sx={{ borderRadius: 2.5, borderColor: borderCol, p: 3, color: mutedText }}
              >
                No items found.
              </Paper>
            ) : (
              <Stack spacing={2.25}>
                {grouped.map((cat) => {
                  const total = cat.items.length;
                  const canToggle = total > 4 && !isSingleCategoryFilter;
                  const expanded = expandedCats.has(cat.name);
                  const visible = isSingleCategoryFilter
                    ? cat.items
                    : expanded
                    ? cat.items
                    : cat.items.slice(0, 4);

                  return (
                    <Box key={cat.name}>
                      <Box
                        sx={{
                          display: "flex",
                          alignItems: "baseline",
                          justifyContent: "space-between",
                          gap: 2,
                          mb: 1.25,
                          px: 0.25,
                        }}
                      >
                        <Typography sx={{ fontWeight: 600, color: "rgba(17, 24, 39, 0.95)" }}>
                          {cat.name}
                        </Typography>

                        {canToggle ? (
                          <Button
                            variant="text"
                            onClick={() => toggleSeeAll(cat.name)}
                            disableRipple
                            sx={{
                              textTransform: "none",
                              color: mutedText,
                              fontWeight: 500,
                              px: 0,
                              minWidth: 0,
                              "&:hover": { background: "transparent", color: "rgba(17,24,39,0.7)" },
                            }}
                          >
                            {expanded ? "‹ Back" : "See All ›"}
                          </Button>
                        ) : (
                          <Box sx={{ width: 72 }} />
                        )}
                      </Box>

                      <Box
                        sx={{
                          display: "grid",
                          gridTemplateColumns: isMobile ? "1fr" : "1fr 1fr",
                          gap: 2,
                        }}
                      >
                        {visible.map((item) => {
                          const isSelected = typeof quantities[item.id] === "number";
                          const low = isLowStock(item);

                          return (
                            <Paper
                              key={item.id}
                              variant="outlined"
                              onClick={() => toggleCardSelection(item)}
                              role="button"
                              tabIndex={0}
                              sx={{
                                borderRadius: 2.5,
                                borderColor: borderCol,
                                p: 2,
                                minHeight: 88,
                                cursor: "pointer",
                                boxShadow: "0 1px 0 rgba(17,24,39,0.03)",
                                bgcolor: isSelected ? controlBg : "#fff",
                                userSelect: "none",
                                outline: "none",
                              }}
                            >
                              <Typography
                                sx={{
                                  fontSize: 18,
                                  fontWeight: 600,
                                  lineHeight: 1.15,
                                  color: "rgba(17, 24, 39, 0.95)",
                                  mb: 0.5,
                                }}
                                noWrap
                              >
                                {item.name}
                              </Typography>

                              <Typography
                                sx={{
                                  fontSize: 15,
                                  color: low ? theme.palette.error.main : mutedText,
                                  fontWeight: 500,
                                }}
                              >
                                {item.stockCount} units
                              </Typography>
                            </Paper>
                          );
                        })}
                      </Box>
                    </Box>
                  );
                })}
              </Stack>
            )}
          </Box>
        </Box>

        <Box sx={{ minHeight: 0, overflow: "hidden", pr: 1 }}>
          <Paper
            variant="outlined"
            sx={{
              height: isMdDown ? "auto" : "100%",
              minHeight: 0,
              display: "flex",
              flexDirection: "column",
              borderRadius: 2.5,
              borderColor: borderCol,
              boxShadow: "0 1px 0 rgba(17,24,39,0.03)",
              overflow: "hidden",
            }}
          >
            <Box
              sx={{
                px: 2,
                py: 1.75,
                borderBottom: `1px solid ${borderCol}`,
                display: "flex",
                justifyContent: "center",
                flex: "0 0 auto",
              }}
            >
              <Typography sx={{ fontWeight: 600, color: mutedText }}>
                {config.panelTitle}
              </Typography>
            </Box>

            <Box sx={{ p: 2, pb: 1, flex: "0 0 auto" }}>
              <TextField
                label={config.descriptionLabel}
                placeholder={config.descriptionPlaceholder}
                value={description}
                onChange={(e) => handleDescriptionChange(e.target.value)}
                multiline
                minRows={2}
                maxRows={2}
                fullWidth
                inputRef={descriptionInputRef}
                InputProps={{
                  sx: {
                    bgcolor: controlBg,
                    borderRadius: 2.5,
                    "& textarea": {
                      overflow: "hidden",
                      resize: "none",
                    },
                  },
                }}
                sx={{
                  outline: "none",
                  boxShadow: "none",
                  "& .MuiOutlinedInput-root": {
                    boxShadow: "none",
                    outline: "none",
                    "&:hover": { boxShadow: "none", outline: "none" },
                    "&.Mui-focused": { boxShadow: "none", outline: "none" },
                  },
                  "& .MuiOutlinedInput-notchedOutline": {
                    borderColor: "transparent",
                    borderWidth: 0,
                  },
                  "&:hover .MuiOutlinedInput-notchedOutline": { borderColor: "transparent", borderWidth: 0 },
                  "& .MuiOutlinedInput-root.Mui-focused .MuiOutlinedInput-notchedOutline": {
                    borderColor: "transparent",
                    borderWidth: 0,
                  },
                }}
              />
            </Box>

            <Box
              ref={summaryListRef}
              sx={{
                flex: "1 1 auto",
                minHeight: 0,
                overflow: "auto",
                px: 2,
                pb: 1,
                overscrollBehavior: "contain",
              }}
            >
              {selectedItems.length === 0 ? (
                <Box sx={{ pt: 6, textAlign: "center", color: "rgba(17,24,39,0.35)" }}>
                  <Typography sx={{ fontWeight: 900, color: "rgba(17,24,39,0.38)" }}>
                    {config.emptyStateTitle}
                  </Typography>
                  <Typography sx={{ fontSize: 13, color: "rgba(17,24,39,0.28)" }}>
                    {config.emptyStateSubtitle}
                  </Typography>
                </Box>
              ) : (
                <Stack spacing={1.5} sx={{ pt: 0.75 }}>
                  {selectedItems.map((item) => {
                    const qty = quantities[item.id] ?? 1;
                    const low = isLowStock(item);

                    const maxForItem =
                      quantityMode === "capToStock"
                        ? Math.min(MAX_QTY, Math.max(1, item.stockCount))
                        : MAX_QTY;

                    const displayValue =
                      Object.prototype.hasOwnProperty.call(qtyInputs, item.id)
                        ? qtyInputs[item.id]
                        : String(qty);

                    return (
                      <Box key={item.id} data-qty-item-id={item.id}>
                        <Paper
                          variant="outlined"
                          sx={{
                            borderRadius: 2.5,
                            borderColor: borderCol,
                            p: 2,
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "space-between",
                            gap: 1.5,
                          }}
                        >
                        <Box sx={{ minWidth: 0, flex: "1 1 auto" }}>
                          <Typography
                            sx={{
                              fontWeight: 600,
                              fontSize: 16,
                              lineHeight: 1.15,
                              mb: 0.25,
                            }}
                            noWrap
                          >
                            {item.name}
                          </Typography>
                          <Typography
                            sx={{
                              fontSize: 14.5,
                              color: low ? theme.palette.error.main : mutedText,
                              fontWeight: 600,
                            }}
                          >
                            {item.stockCount} units
                          </Typography>
                        </Box>

                        <Box
                          sx={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 1.5,
                            p: 0.75,
                            borderRadius: 2,
                            bgcolor: controlBg,
                          }}
                        >
                          {qty <= 1 ? (
                            <IconButton
                              onClick={() => removeSelected(item.id)}
                              aria-label="Remove item"
                              sx={{
                                width: 40,
                                height: 40,
                                borderRadius: 2,
                                bgcolor: "#fff",
                              }}
                            >
                              <DeleteIcon sx={{ fontSize: 20 }} />
                            </IconButton>
                          ) : (
                            <IconButton
                              onClick={() => decQty(item)}
                              aria-label="Decrease quantity"
                              sx={{
                                width: 40,
                                height: 40,
                                borderRadius: 2,
                                bgcolor: "#fff",
                              }}
                            >
                              <RemoveIcon sx={{ fontSize: 20 }} />
                            </IconButton>
                          )}

                          <TextField
                            value={displayValue}
                            onFocus={() => handleQtyFocus(item.id, qty)}
                            onBlur={(e) => commitQty(item, e.target.value)}
                            onChange={(e) => handleQtyInput(item, e.target.value)}
                            inputProps={{
                              inputMode: "numeric",
                              min: 1,
                              max: maxForItem,
                              onKeyDown: (e: React.KeyboardEvent<HTMLInputElement>) => {
                                if (e.key !== "Enter") return;
                                e.preventDefault();
                                commitQty(item, e.currentTarget.value);
                                e.currentTarget.blur();
                              },
                              style: {
                                textAlign: "center",
                                fontWeight: 600,
                                fontSize: "0.85rem",
                                outline: "none",
                              },
                            }}
                            sx={{
                              width: 74,
                              outline: "none",
                              boxShadow: "none",
                              "& .MuiOutlinedInput-root": {
                                height: 40,
                                borderRadius: 2,
                                bgcolor: "transparent",
                                boxShadow: "none",
                                outline: "none",
                                "&:hover": { boxShadow: "none", outline: "none" },
                                "&.Mui-focused": { boxShadow: "none", outline: "none" },
                              },
                              "& .MuiOutlinedInput-input": { outline: "none" },
                              "& .MuiOutlinedInput-notchedOutline": {
                                borderColor: "transparent",
                                borderWidth: 0,
                              },
                              "&:hover .MuiOutlinedInput-notchedOutline": {
                                borderColor: "transparent",
                                borderWidth: 0,
                              },
                              "& .MuiOutlinedInput-root.Mui-focused .MuiOutlinedInput-notchedOutline": {
                                borderColor: "transparent",
                                borderWidth: 0,
                              },
                            }}
                          />

                          <IconButton
                            onClick={() => incQty(item)}
                            aria-label="Increase quantity"
                            sx={{
                              width: 40,
                              height: 40,
                              borderRadius: 2,
                              bgcolor: "#fff",
                            }}
                          >
                            <AddIcon sx={{ fontSize: 20 }} />
                          </IconButton>
                        </Box>
                        </Paper>
                        {qtyNotices[item.id] && (
                          <Typography
                            sx={{
                              mt: 0.75,
                              fontSize: 12,
                              fontWeight: 600,
                              color: theme.palette.error.main,
                            }}
                          >
                            {qtyNotices[item.id]}
                          </Typography>
                        )}
                      </Box>
                    );
                  })}
                </Stack>
              )}
            </Box>

            <Box sx={{ p: 2, pt: 1.1, flex: "0 0 auto" }}>
              <Button
                fullWidth
                variant="contained"
                onClick={handleConfirmTransaction}
                disabled={selectedCount === 0 || submitLoading}
                sx={{
                  height: 58,
                  borderRadius: 2.5,
                  textTransform: "none",
                  fontWeight: 650,
                  fontSize: 16,
                  bgcolor: selectedCount > 0 ? "#000" : "#E5E7EB",
                  color: selectedCount > 0 ? "#fff" : "#9CA3AF",
                  boxShadow: "none",
                  "&:hover": {
                    bgcolor: selectedCount > 0 ? "#000" : "#E5E7EB",
                    boxShadow: "none",
                  },
                }}
              >
                {submitLoading ? (
                  <Stack direction="row" alignItems="center" spacing={1}>
                    <CircularProgress size={18} color="inherit" />
                    <span>Processing…</span>
                  </Stack>
                ) : (
                  config.confirmButtonText
                )}
              </Button>
            </Box>
          </Paper>
        </Box>
      </Box>

      <BarcodeScanner
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onScan={handleBarcodeScan}
        title="Scan Barcode"
      />
    </Box>
  );
};
