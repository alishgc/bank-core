import express from "express";

import authRouter from "./routes/auth.js";
import authenticate from "./middleware/authenticate.js";

const app = express();

app.use(express.json());

app.get("/health", (req, res) => {
  res.json({
    status: "ok",
  });
});

app.get("/api/me", authenticate, (req, res) => {
  return res.status(200).json({
    message: "Authenticated successfully",
    user: {
      id: req.user.id,
    },
  });
});


app.use("/api/auth", authRouter);

export default app;