const express = require("express");
const { pool } = require("../config/db");
const { requireAuth, requireRole } = require("../middleware/authMiddleware");

const router = express.Router();

router.get("/", async (req, res, next) => {
  try {
    const [jobs] = await pool.execute(
      "SELECT id, title, company, location, duration, description FROM jobs ORDER BY created_at DESC, id DESC",
    );
    return res.json({ jobs });
  } catch (error) {
    return next(error);
  }
});

router.get("/mine", requireAuth, requireRole("recruiter"), async (req, res, next) => {
  try {
    const [jobs] = await pool.execute(
      `SELECT j.id, j.title, j.company, j.location, j.duration, j.description,
              COUNT(a.id) AS applicationCount
       FROM jobs j
       LEFT JOIN applications a ON a.job_id = j.id
       WHERE j.recruiter_id = ?
       GROUP BY j.id
       ORDER BY j.created_at DESC`,
      [req.auth.userId],
    );
    return res.json({ jobs });
  } catch (error) {
    return next(error);
  }
});

router.post("/", requireAuth, requireRole("recruiter"), async (req, res, next) => {
  try {
    const title = typeof req.body.title === "string" ? req.body.title.trim() : "";
    const company = typeof req.body.company === "string" ? req.body.company.trim() : "";
    const location = typeof req.body.location === "string" ? req.body.location.trim() : "";
    const duration = typeof req.body.duration === "string" ? req.body.duration.trim() : "";
    const description = typeof req.body.description === "string" ? req.body.description.trim() : null;

    if (!title || title.length > 150 || !company || company.length > 150 ||
        !location || location.length > 150 || !duration || duration.length > 100 ||
        (description && description.length > 5000)) {
      return res.status(400).json({ message: "Enter a title, company, location, and duration within the allowed lengths." });
    }

    const [result] = await pool.execute(
      "INSERT INTO jobs (recruiter_id, title, company, location, duration, description) VALUES (?, ?, ?, ?, ?, ?)",
      [req.auth.userId, title, company, location, duration, description],
    );
    return res.status(201).json({
      job: { id: result.insertId, title, company, location, duration, description, applicationCount: 0 },
    });
  } catch (error) {
    return next(error);
  }
});

module.exports = router;
