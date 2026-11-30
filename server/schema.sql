CREATE DATABASE IF NOT EXISTS careerconnect;
USE careerconnect;

CREATE TABLE IF NOT EXISTS users (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  name VARCHAR(100) NOT NULL,
  email VARCHAR(254) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  role ENUM('student', 'recruiter', 'admin') NOT NULL DEFAULT 'student',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_users_email (email)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS jobs (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  recruiter_id INT UNSIGNED NULL,
  title VARCHAR(150) NOT NULL,
  company VARCHAR(150) NOT NULL,
  location VARCHAR(150) NOT NULL,
  duration VARCHAR(100) NOT NULL,
  description TEXT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_jobs_title (title),
  CONSTRAINT fk_jobs_recruiter FOREIGN KEY (recruiter_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS applications (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  student_id INT UNSIGNED NOT NULL,
  job_id INT UNSIGNED NOT NULL,
  status ENUM('pending', 'reviewing', 'accepted', 'rejected') NOT NULL DEFAULT 'pending',
  applied_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_applications_student_job (student_id, job_id),
  KEY idx_applications_job (job_id),
  CONSTRAINT fk_applications_student FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_applications_job FOREIGN KEY (job_id) REFERENCES jobs(id) ON DELETE CASCADE
) ENGINE=InnoDB;

INSERT INTO jobs (title, company, location, duration, description)
SELECT 'Frontend Developer Intern', 'Tech Solutions', 'Remote', '3 Months', 'Build and improve user-facing web experiences.'
FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM jobs WHERE title = 'Frontend Developer Intern' AND company = 'Tech Solutions');

INSERT INTO jobs (title, company, location, duration, description)
SELECT 'Python Developer Intern', 'Innovate Labs', 'Hyderabad', '2 Months', 'Assist with Python application development.'
FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM jobs WHERE title = 'Python Developer Intern' AND company = 'Innovate Labs');

INSERT INTO jobs (title, company, location, duration, description)
SELECT 'Full Stack Developer', 'Digital Works', 'Bangalore', 'Full Time', 'Contribute to frontend and backend product features.'
FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM jobs WHERE title = 'Full Stack Developer' AND company = 'Digital Works');


ALTER TABLE users MODIFY COLUMN role ENUM('student', 'recruiter', 'admin') NOT NULL DEFAULT 'student';

