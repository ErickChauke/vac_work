import { Box, Container, Paper, Typography, Divider } from "@mui/material";
import SecurityIcon from "@mui/icons-material/Security";

const ACCENT_WARNING_RED = "#EF4444";
const BACKGROUND_LIGHT = "#F3F4F6"; 
const CARD_BG = "#FFFFFF";

export default function PendingPage() {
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
        <Paper elevation={4} sx={{ p: 4, textAlign: "center", borderRadius: 2, backgroundColor: CARD_BG, }}>
          <SecurityIcon sx={{ fontSize: 80, mb: 2, color: ACCENT_WARNING_RED}} />
          <Typography variant="h4" gutterBottom>
            Waiting for onboarding
          </Typography>

          <Typography variant="body1" color="text.secondary" paragraph>
            Your account has been created successfully, but a{" "}
            <strong>User Manager</strong> has not assigned you a role yet.
          </Typography>

          <Divider sx={{ my: 2 }} />

          <Typography variant="body2">
            Please contact your administrator or check back later.
          </Typography>
        </Paper>
      </Container>
    </Box>
  );
}
