require("dotenv").config();
const express = require("express");
const cors = require("cors");
const authRoutes = require("./routes/authRoutes");
const jobsRoutes = require("./routes/jobsRoutes");
const applicationsRoutes = require("./routes/applicationsRoutes");
const adminRoutes = require("./routes/adminRoutes");
const { checkDatabase } = require("./config/db");

const app = express();
const port = Number(process.env.PORT || 5000);
const allowedOrigins = (process.env.CLIENT_ORIGIN || "http://localhost:5173,http://127.0.0.1:5173").split(",").map(origin => origin.trim());

app.use(cors({ origin: allowedOrigins }));
app.use(express.json({ limit: "10kb" }));
app.use("/api/auth", authRoutes);
app.use("/api/jobs", jobsRoutes);
app.use("/api/applications", applicationsRoutes);
app.use("/api/admin", adminRoutes);
app.get("/", (req, res) => {
  res.send("CareerConnect Backend is Running Successfully!");
});

app.get("/api/health", async (req, res) => {
  try {
    await checkDatabase();
    res.json({ status: "ok", database: "connected" });
  } catch (error) {
    console.error("Database health check failed:", error.code || error.name || "UNKNOWN");
    res.status(503).json({ status: "error", database: "unavailable" });
  }
});

app.use((error, req, res, next) => {
  console.error("API request failed:", error.message);
  const status = Number.isInteger(error.status) ? error.status : 500;
  res.status(status).json({
    message: status === 500 ? "The server could not complete the request." : error.message,
  });
});

if (require.main === module) {
  app.listen(port, () => console.log(`CareerConnect API listening on port ${port}`));
}

module.exports = app;
