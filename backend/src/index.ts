import dotenv from 'dotenv';

// Load environment variables FIRST before any other imports
dotenv.config();

import express, { Request, Response } from "express";
import cors from "cors";
import authRoutes from "./routes/auth.routes";
import apiRoutes from "./routes/api.routes";

const app = express();

// Middleware
app.use(express.json());
app.use(express.urlencoded({ extended: false }));

// CORS configuration
app.use(
  cors({
    origin: process.env.FRONTEND_URL || 'http://localhost:3001',
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'], // Explicitly allow these
    allowedHeaders: ['Content-Type', 'Authorization'], // Required for MSAL/Auth
  })
);

// Health check endpoint
app.get("/", (req: Request, res: Response) => {
  res.json({
    message: "SMS API",
    version: "1.0.0"
  });
});

// Auth routes
app.use("/api/auth", authRoutes);

// Protected API Routes (Packer & Procurer)
app.use("/api", apiRoutes);

// 404 handler
app.use((req: Request, res: Response) => {
  res.status(404).json({ error: "Route not found" });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});