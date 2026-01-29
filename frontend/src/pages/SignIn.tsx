import * as React from 'react';
import { useMsal } from '@azure/msal-react';
import { loginRequest } from '../authConfig';
import Button from '@mui/material/Button';
import Link from '@mui/material/Link';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import Stack from '@mui/material/Stack';
import Paper from '@mui/material/Paper';
import Divider from '@mui/material/Divider';
import CircularProgress from '@mui/material/CircularProgress';
import bbdLogo from "../assets/bbd-logo.svg";
import msLogo from "../assets/microsoft-icon.svg"; 

export default function SignIn() {
  const { instance } = useMsal();
  const [loading, setLoading] = React.useState(false);

  const handleMicrosoftLogin = async () => {
    try {
      setLoading(true);
      await instance.loginRedirect(loginRequest);
    } catch (error) {
      console.error("Login failed:", error);
      setLoading(false);
    }
  };

  return (
    <Box
      sx={{
        width: "100%",
        height: "100vh",
        display: "flex",
        justifyContent: "center",
        alignItems: "center",
        bgcolor: "#f7f7f7",
        px: { xs: 2, sm: 3 },
      }}
    >
      <Paper
        elevation={6}
        sx={{
          width: "100%",
          maxWidth: 480,
          p: { xs: 4, sm: 5, md: 6 },
          borderRadius: 4,
        }}
      >
        <Stack spacing={4} alignItems="center">

          {/* BBD Logo */}
          <Box
            component="img"
            src={bbdLogo}
            alt="BBD Logo"
            sx={{
              height: { xs: 60, sm: 70, md: 80 },
              width: "auto",
              display: "block",
            }}
          />

          {/* Title */}
          <Typography
            variant="h4"
            fontWeight={700}
            sx={{ fontSize: { xs: "1.8rem", sm: "2rem", md: "2.2rem" } }}
          >
            Sign in
          </Typography>

          {/* Microsoft Sign-In Button */}
          <Button
            fullWidth
            onClick={handleMicrosoftLogin}
            disabled={loading}
            variant="contained"
            startIcon={
              loading ? (
                <CircularProgress size={26} color="inherit" />
              ) : (
                <Box
                  component="img"
                  src={msLogo}
                  alt="Microsoft Logo"
                  sx={{
                    height: { xs: 24, sm: 26, md: 28 },
                    width: "auto",
                    display: "block",
                  }}
                />
              )
            }
            sx={{
              backgroundColor: "#2F2F2F",
              color: "white",
              "&:hover": { backgroundColor: "#1a1a1a" },
              "&:disabled": { backgroundColor: "#555", color: "#ccc" },
              py: { xs: 1.6, sm: 1.8, md: 2 },
              fontSize: { xs: "16px", sm: "18px", md: "20px" },
              fontWeight: 700,
              textTransform: "none",
              display: "flex",
              alignItems: "center", 
            }}
          >
            {loading ? "Redirecting..." : "Sign in with Microsoft"}
          </Button>

          <Divider flexItem sx={{ my: 1 }} />

          {/* Footer */}
          <Typography
            variant="body1"
            color="text.secondary"
            textAlign="center"
            sx={{ fontSize: { xs: "14px", sm: "15px", md: "16px" } }}
          >
            Don’t have an account?{" "}
            <Link href="#" underline="hover">
              Contact your administrator
            </Link>
          </Typography>

        </Stack>
      </Paper>
    </Box>
  );
}
