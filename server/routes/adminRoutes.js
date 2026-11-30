const express = require("express");
const { pool } = require("../config/db");
const { requireAuth, requireRole } = require("../middleware/authMiddleware");

const router = express.Router();

router.get("/overview", requireAuth, requireRole("admin"), async (req, res, next) => {
  try {
    const [[userCounts]] = await pool.execute(
      "SELECT COUNT(*) AS totalUsers, SUM(role = 'student') AS students, SUM(role = 'recruiter') AS recruiters FROM users",
    );
    const [[jobCounts]] = await pool.execute("SELECT COUNT(*) AS totalJobs FROM jobs");
    const [[applicationCounts]] = await pool.execute(
      `SELECT COUNT(*) AS totalApplications,
              SUM(status = 'pending') AS pending,
              SUM(status = 'reviewing') AS reviewing,
              SUM(status = 'accepted') AS accepted,
              SUM(status = 'rejected') AS rejected
       FROM applications`,
    );
    const [users] = await pool.execute(
      "SELECT id, name, email, role, created_at AS createdAt FROM users ORDER BY created_at DESC LIMIT 10",
    );
    const [jobs] = await pool.execute(
      `SELECT j.id, j.title, j.company, j.location, j.created_at AS createdAt,
              u.name AS recruiterName, COUNT(a.id) AS applicationCount
       FROM jobs j
       LEFT JOIN users u ON u.id = j.recruiter_id
       LEFT JOIN applications a ON a.job_id = j.id
       GROUP BY j.id, j.title, j.company, j.location, j.created_at, u.name
       ORDER BY j.created_at DESC
       LIMIT 10`,
    );
    const [applications] = await pool.execute(
      `SELECT a.id, a.status, a.applied_at AS appliedAt,
              u.name AS studentName, j.title AS jobTitle, j.company
       FROM applications a
       INNER JOIN users u ON u.id = a.student_id
       INNER JOIN jobs j ON j.id = a.job_id
       ORDER BY a.applied_at DESC
       LIMIT 10`,
    );

    return res.json({
      stats: { ...userCounts, ...jobCounts, ...applicationCounts },
      users,
      jobs,
      applications,
    });
  } catch (error) {
    return next(error);
  }
});

module.exports = router;
