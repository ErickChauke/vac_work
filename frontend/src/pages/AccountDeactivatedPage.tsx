import { Box, Container, Paper, Typography, Divider, Button } from "@mui/material";
import BlockIcon from "@mui/icons-material/Block";
import { useMsal } from "@azure/msal-react";
import { useCallback } from "react";

const ACCENT_ERROR_RED = "#DC2626";
const BACKGROUND_LIGHT = "#F3F4F6";
const CARD_BG = "#FFFFFF";

export default function AccountDeactivatedPage() {
  const { instance } = useMsal();

  const handleLogout = useCallback(() => {
    instance.logoutRedirect({
      postLogoutRedirectUri: "/",
    });
  }, [instance]);

  return (
    <Box
      sx={{
        height: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        bgcolor: BACKGROUND_LIGHT,
        p: 2,
      }}
    >
      <Container maxWidth="sm">
        <Paper
          elevation={4}
          sx={{
            p: 4,
            textAlign: "center",
            borderRadius: 2,
            backgroundColor: CARD_BG,
          }}
        >
          <BlockIcon sx={{ fontSize: 80, mb: 2, color: ACCENT_ERROR_RED }} />
          <Typography variant="h4" gutterBottom>
            Account Deactivated
          </Typography>

          <Typography variant="body1" color="text.secondary" sx={{ mb: 2 }}>
            Your account has been deactivated and you no longer have access to
            this system.
          </Typography>

          <Divider sx={{ my: 2 }} />

          <Typography variant="body2" sx={{ mb: 2 }}>
            If you believe this is an error, please contact your administrator.
          </Typography>

          <Button
            variant="contained"
            onClick={handleLogout}
            sx={{
              mt: 2,
              bgcolor: "#2F2F2F",
              "&:hover": {
                bgcolor: "#404040",
              },
            }}
          >
            Sign Out
          </Button>
        </Paper>
      </Container>
    </Box>
  );
}
