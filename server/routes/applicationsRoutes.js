const express = require("express");
const { pool } = require("../config/db");
const { requireAuth, requireRole } = require("../middleware/authMiddleware");

const router = express.Router();
const allowedStatuses = new Set(["pending", "reviewing", "accepted", "rejected"]);

router.get("/mine", requireAuth, requireRole("student"), async (req, res, next) => {
  try {
    const [applications] = await pool.execute(
      `SELECT a.id, a.job_id AS jobId, j.title, j.company, a.status, a.applied_at AS appliedAt
       FROM applications a
       INNER JOIN jobs j ON j.id = a.job_id
       WHERE a.student_id = ?
       ORDER BY a.applied_at DESC`,
      [req.auth.userId],
    );
    return res.json({ applications });
  } catch (error) {
    return next(error);
  }
});

router.get("/received", requireAuth, requireRole("recruiter"), async (req, res, next) => {
  try {
    const [applications] = await pool.execute(
      `SELECT a.id, a.job_id AS jobId, j.title, a.status, a.applied_at AS appliedAt,
              u.name AS studentName, u.email AS studentEmail
       FROM applications a
       INNER JOIN jobs j ON j.id = a.job_id
       INNER JOIN users u ON u.id = a.student_id
       WHERE j.recruiter_id = ?
       ORDER BY a.applied_at DESC`,
      [req.auth.userId],
    );
    return res.json({ applications });
  } catch (error) {
    return next(error);
  }
});

router.post("/", requireAuth, requireRole("student"), async (req, res, next) => {
  try {
    const jobId = Number(req.body.jobId);
    if (!Number.isInteger(jobId) || jobId < 1) {
      return res.status(400).json({ message: "Choose a valid job to apply for." });
    }

    const [jobs] = await pool.execute("SELECT id FROM jobs WHERE id = ? LIMIT 1", [jobId]);
    if (!jobs.length) return res.status(404).json({ message: "That opportunity is no longer available." });

    const [result] = await pool.execute(
      "INSERT INTO applications (student_id, job_id) VALUES (?, ?)",
      [req.auth.userId, jobId],
    );
    return res.status(201).json({ applicationId: result.insertId, message: "Application submitted successfully." });
  } catch (error) {
    if (error.code === "ER_DUP_ENTRY") {
      return res.status(409).json({ message: "You have already applied for this opportunity." });
    }
    return next(error);
  }
});

router.patch("/:id/status", requireAuth, requireRole("recruiter"), async (req, res, next) => {
  try {
    const applicationId = Number(req.params.id);
    const status = typeof req.body.status === "string" ? req.body.status.toLowerCase() : "";
    if (!Number.isInteger(applicationId) || applicationId < 1 || !allowedStatuses.has(status)) {
      return res.status(400).json({ message: "Choose a valid application status." });
    }

    const [result] = await pool.execute(
      `UPDATE applications a
       INNER JOIN jobs j ON j.id = a.job_id
       SET a.status = ?
       WHERE a.id = ? AND j.recruiter_id = ?`,
      [status, applicationId, req.auth.userId],
    );
    if (!result.affectedRows) return res.status(404).json({ message: "Application not found for your jobs." });
    return res.json({ message: "Application status updated." });
  } catch (error) {
    return next(error);
  }
});

module.exports = router;
