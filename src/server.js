import app from "./app.js";
import { config } from "./config.js";
import pool from "./db.js";

const startServer = async () => {
  try {
    await pool.query("SELECT 1");

    console.log("Database connected");

    app.listen(config.port, () => {
      console.log(`Server running on port ${config.port}`);
    });
  } catch (error) {
    console.error("Failed to connect to database:", error);
    process.exit(1);
  }
};

startServer();