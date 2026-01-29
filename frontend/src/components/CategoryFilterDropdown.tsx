import React from "react";
import {
  Box,
  Button,
  Checkbox,
  Divider,
  ListItemText,
  Menu,
  MenuItem,
  Typography,
} from "@mui/material";

interface CategoryFilterDropdownProps {
  anchorEl: HTMLElement | null;
  open: boolean;
  categories: string[];
  selectedCategories: string[];
  onClose: () => void;
  onToggleCategory: (cat: string) => void;
  onClearAll: () => void;
  loading?: boolean;
}

export const CategoryFilterDropdown: React.FC<CategoryFilterDropdownProps> = ({
  anchorEl,
  open,
  categories,
  selectedCategories,
  onClose,
  onToggleCategory,
  onClearAll,
  loading = false,
}) => (
  <Menu
    anchorEl={anchorEl}
    open={open}
    onClose={onClose}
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
        onClick={onClearAll}
        disabled={selectedCategories.length === 0}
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
        const checked = selectedCategories.includes(cat);
        return (
          <MenuItem key={cat} onClick={() => onToggleCategory(cat)} sx={{ borderRadius: 1 }}>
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
);
