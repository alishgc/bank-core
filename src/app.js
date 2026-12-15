
import express from "express";
import cors from "cors";
import pool from "./db.js";

import { config } from "./config.js";
import authRouter from "./routes/auth.js";
import accountsRouter from "./routes/accounts.js";
import authenticate from "./middleware/authenticate.js";

const app = express();

// Middleware
app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || config.corsOrigins.includes(origin)) {
        callback(null, true);
      } else {
        callback(null, false);
      }
    },
  })
);
app.use(express.json());

// Health check
app.get("/health", async (req, res) => {
  try {
    await pool.query("SELECT 1");

    res.status(200).json({
      status: "ok",
      database: "connected",
    });
  } catch (error) {
    console.error("Health check failed:", error.message);

    res.status(503).json({
      status: "error",
      database: "disconnected",
    });
  }
});

// Authentication routes
app.use("/api/auth", authRouter);

// Account routes
app.use("/api/accounts", accountsRouter);

// Get current logged-in user
app.get("/api/me", authenticate, async (req, res) => {
  try {
    const query = `
      SELECT id, email, created_at
      FROM users
      WHERE id = $1
    `;

    const { rows } = await pool.query(query, [req.user.id]);

    if (rows.length === 0) {
      return res.status(404).json({
        error: "User not found",
      });
    }

    return res.status(200).json({
      user: rows[0],
    });
  } catch (error) {
    console.error("Fetch current user error:", error);

    return res.status(500).json({
      error: "Something went wrong",
    });
  }
});

export default app;