import express from "express";
import pool from "./db.js";

import authRouter from "./routes/auth.js";
import accoutntsRouter from "./routes/accounts.js"
import authenticate from "./middleware/authenticate.js";

import cors from 'cors';

const app = express();

app.use(cors()); 

app.use(express.json());

app.use("/api/accounts", accoutntsRouter)

app.get("/health", (req, res) => {
  res.json({
    status: "ok",
  });
});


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



app.use("/api/auth", authRouter);

export default app;