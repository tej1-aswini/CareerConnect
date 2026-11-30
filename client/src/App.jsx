import { useEffect, useState } from "react";
import "./App.css";

const API_BASE_URL = import.meta.env.VITE_API_URL || "http://127.0.0.1:5000/api";

async function apiRequest(path, options = {}) {
  const headers = { "Content-Type": "application/json", ...(options.headers || {}) };
  const token = sessionStorage.getItem("careerconnect_token");
  if (token) headers.Authorization = `Bearer ${token}`;

  const response = await fetch(`${API_BASE_URL}${path}`, { ...options, headers });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data.message || "The request could not be completed.");
    error.status = response.status;
    throw error;
  }
  return data;
}

async function fetchDashboardData(role) {
  if (role === "student") {
    const data = await apiRequest("/applications/mine");
    return { applications: data.applications, jobs: [], receivedApplications: [], admin: null };
  }
  if (role === "admin") {
    const admin = await apiRequest("/admin/overview");
    return { applications: [], jobs: [], receivedApplications: [], admin };
  }

  const [jobs, applications] = await Promise.all([
    apiRequest("/jobs/mine"),
    apiRequest("/applications/received"),
  ]);
  return {
    applications: [],
    jobs: jobs.jobs,
    receivedApplications: applications.applications,
    admin: null,
  };
}
const emptyJobForm = { title: "", company: "", location: "", duration: "", description: "" };

function App() {
  const [page, setPage] = useState("home");
  const [mode, setMode] = useState("register");
  const [jobs, setJobs] = useState([]);
  const [jobsLoading, setJobsLoading] = useState(true);
  const [user, setUser] = useState(null);
  const [applications, setApplications] = useState([]);
  const [recruiterJobs, setRecruiterJobs] = useState([]);
  const [receivedApplications, setReceivedApplications] = useState([]);
  const [adminData, setAdminData] = useState(null);
  const [jobForm, setJobForm] = useState(emptyJobForm);
  const [postingJob, setPostingJob] = useState(false);
  const [search, setSearch] = useState("");
  const [message, setMessage] = useState("");
  const [form, setForm] = useState({ name: "", email: "", password: "", role: "Student" });

  useEffect(() => {
    let cancelled = false;

    apiRequest("/jobs")
      .then(({ jobs: availableJobs }) => {
        if (!cancelled) setJobs(availableJobs);
      })
      .catch(error => {
        if (!cancelled) setMessage(error.message || "Could not load opportunities.");
      })
      .finally(() => {
        if (!cancelled) setJobsLoading(false);
      });

    if (sessionStorage.getItem("careerconnect_token")) {
      apiRequest("/auth/me")
        .then(async ({ user: restoredUser }) => {
          if (cancelled) return;
          setUser(restoredUser);
          setPage("dashboard");
          try {
            const dashboard = await fetchDashboardData(restoredUser.role);
            if (cancelled) return;
            setApplications(dashboard.applications);
            setRecruiterJobs(dashboard.jobs);
            setReceivedApplications(dashboard.receivedApplications);
            setAdminData(dashboard.admin || null);
          } catch (error) {
            if (!cancelled) setMessage(error.message || "Could not load dashboard data.");
          }
        })
        .catch(error => {
          if (cancelled) return;
          sessionStorage.removeItem("careerconnect_token");
          setMessage(error.message || "Your session expired. Please log in again.");
        });
    }

    return () => { cancelled = true; };
  }, []);

  function updateForm(e) {
    setForm(current => ({ ...current, [e.target.name]: e.target.value }));
  }

  function updateJobForm(e) {
    setJobForm(current => ({ ...current, [e.target.name]: e.target.value }));
  }

  async function enterDashboard(account) {
    setUser(account);
    setPage("dashboard");
    setApplications([]);
    setRecruiterJobs([]);
    setReceivedApplications([]);
    setAdminData(null);
    try {
      const dashboard = await fetchDashboardData(account.role);
      setApplications(dashboard.applications);
      setRecruiterJobs(dashboard.jobs);
      setReceivedApplications(dashboard.receivedApplications);
      setAdminData(dashboard.admin || null);
    } catch (error) {
      setMessage(error.message || "Could not load dashboard data.");
    }
  }

  async function register(e) {
    e.preventDefault();
    setMessage("");
    try {
      const data = await apiRequest("/auth/register", {
        method: "POST",
        body: JSON.stringify(form),
      });
      sessionStorage.setItem("careerconnect_token", data.token);
      await enterDashboard(data.user);
    } catch (error) {
      setMessage(error.message || "Could not connect to the CareerConnect API.");
    }
  }

  async function login(e) {
    e.preventDefault();
    setMessage("");
    try {
      const data = await apiRequest("/auth/login", {
        method: "POST",
        body: JSON.stringify({ email: form.email, password: form.password }),
      });
      sessionStorage.setItem("careerconnect_token", data.token);
      await enterDashboard(data.user);
    } catch (error) {
      setMessage(error.message || "Could not connect to the CareerConnect API.");
    }
  }

  function logout() {
    sessionStorage.removeItem("careerconnect_token");
    setUser(null);
    setApplications([]);
    setRecruiterJobs([]);
    setReceivedApplications([]);
    setAdminData(null);
    setPage("home");
    setForm({ name: "", email: "", password: "", role: "Student" });
  }

  async function apply(job) {
    if (!user) {
      setMessage("Please log in before applying.");
      setMode("login");
      setPage("auth");
      return;
    }
    if (user.role !== "student") {
      setMessage("Student accounts can apply for opportunities.");
      return;
    }

    try {
      const result = await apiRequest("/applications", {
        method: "POST",
        body: JSON.stringify({ jobId: job.id }),
      });
      const mine = await apiRequest("/applications/mine");
      setApplications(mine.applications);
      setMessage(result.message);
    } catch (error) {
      setMessage(error.message || "Could not submit your application.");
    }
  }

  async function postJob(e) {
    e.preventDefault();
    setPostingJob(true);
    setMessage("");
    try {
      const { job } = await apiRequest("/jobs", {
        method: "POST",
        body: JSON.stringify(jobForm),
      });
      setJobForm(emptyJobForm);
      const updatedJobs = await apiRequest("/jobs");
      setJobs(updatedJobs.jobs);
      setRecruiterJobs(current => [job, ...current]);
      setMessage("Opportunity posted successfully.");
    } catch (error) {
      setMessage(error.message || "Could not post this opportunity.");
    } finally {
      setPostingJob(false);
    }
  }

  async function updateApplicationStatus(applicationId, status) {
    try {
      await apiRequest(`/applications/${applicationId}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      setReceivedApplications(current => current.map(application =>
        application.id === applicationId ? { ...application, status } : application
      ));
      setMessage("Application status updated.");
    } catch (error) {
      setMessage(error.message || "Could not update the application.");
    }
  }

  const filteredJobs = jobs.filter(job =>
    `${job.title} ${job.company} ${job.location}`.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="app">
      <nav className="navbar">
        <h2 onClick={() => setPage("home")}>Career<span>Connect</span></h2>
        <div className="nav-links">
          <button className="nav-button" onClick={() => setPage("home")}>Home</button>
          <button className="nav-button" onClick={() => setPage("jobs")}>Find Jobs</button>
          {user ? (
            <>
              <button className="nav-button" onClick={() => setPage("dashboard")}>Dashboard</button>
              <button onClick={logout}>Logout</button>
            </>
          ) : (
            <>
              <button onClick={() => { setMode("login"); setPage("auth"); }}>Login</button>
              <button className="signup" onClick={() => { setMode("register"); setPage("auth"); }}>Register</button>
            </>
          )}
        </div>
      </nav>

      {page === "home" && (
        <>
          <section className="hero">
            <p className="tagline">YOUR CAREER STARTS HERE</p>
            <h1>Find Your Dream <span>Internship & Job</span></h1>
            <p>Connect with opportunities, build your skills and take the next step in your career.</p>
            <div className="search-box">
              <input
                placeholder="Search jobs, internships or companies..."
                value={search}
                onChange={e => setSearch(e.target.value)}
              />
              <button onClick={() => setPage("jobs")}>Search</button>
            </div>
          </section>
          <section className="jobs">
            <h2>Latest Opportunities</h2>
            <p>Explore opportunities to begin your career.</p>
            <JobList jobs={filteredJobs} loading={jobsLoading} onApply={apply} />
          </section>
          <section className="about">
            <h2>Why CareerConnect?</h2>
            <div className="features">
              <div>🎯<h3>Find Opportunities</h3><p>Discover internships and jobs.</p></div>
              <div>📄<h3>Build Your Profile</h3><p>Showcase your skills and resume.</p></div>
              <div>🚀<h3>Track Applications</h3><p>Follow your career journey.</p></div>
            </div>
          </section>
        </>
      )}

      {page === "jobs" && (
        <section className="jobs page-section">
          <h2>Find Opportunities</h2>
          <input
            className="page-search"
            placeholder="Search by job, company or location"
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
          <JobList jobs={filteredJobs} loading={jobsLoading} onApply={apply} />
        </section>
      )}

      {page === "auth" && (
        <section className="auth-section">
          <form className="auth-card" onSubmit={mode === "register" ? register : login}>
            <h2>{mode === "register" ? "Create Your Account" : "Welcome Back"}</h2>
            <p>{mode === "register" ? "Join CareerConnect today" : "Login to your account"}</p>
            {mode === "register" && (
              <>
                <label htmlFor="name">Full Name</label>
                <input id="name" name="name" value={form.name} onChange={updateForm} placeholder="Enter your name" required maxLength="100" />
                <label htmlFor="role">Account Type</label>
                <select id="role" name="role" value={form.role} onChange={updateForm}>
                  <option>Student</option>
                  <option>Recruiter</option>
                </select>
              </>
            )}
            <label htmlFor="email">Email Address</label>
            <input id="email" name="email" type="email" value={form.email} onChange={updateForm} placeholder="Enter your email" required maxLength="254" />
            <label htmlFor="password">Password</label>
            <input id="password" name="password" type="password" value={form.password} onChange={updateForm} placeholder="At least 8 characters" minLength="8" maxLength="72" required />
            {message && <p className="message">{message}</p>}
            <button className="full-button" type="submit">{mode === "register" ? "Register" : "Login"}</button>
            <p className="switch-mode">
              {mode === "register" ? "Already have an account?" : "New to CareerConnect?"}
              <button type="button" className="text-button" onClick={() => {
                setMode(mode === "register" ? "login" : "register");
                setMessage("");
              }}>{mode === "register" ? "Login" : "Register"}</button>
            </p>
          </form>
        </section>
      )}

      {page === "dashboard" && user && (
        <section className="dashboard page-section">
          <h2>Welcome, {user.name}!</h2>
          <p className="dashboard-subtitle">{user.role === "student" ? "Student Dashboard" : user.role === "admin" ? "Admin Dashboard" : "Recruiter Dashboard"}</p>
          {user.role === "admin" ? (<AdminDashboard data={adminData} />) : user.role === "student" ? (
            <>
              <div className="dashboard-stats">
                <div><h3>{jobs.length}</h3><p>Available Jobs</p></div>
                <div><h3>{applications.length}</h3><p>My Applications</p></div>
              </div>
              <h3>My Applications</h3>
              {applications.length === 0 ? (
                <p>You haven’t applied for any opportunities yet.</p>
              ) : applications.map(application => (
                <div className="application-row" key={application.id}>
                  <strong>{application.title}</strong>
                  <span>{application.company}</span>
                  <span className={`status status-${application.status}`}>{formatStatus(application.status)}</span>
                </div>
              ))}
              <button onClick={() => setPage("jobs")}>Explore Jobs</button>
            </>
          ) : (
            <>
              <div className="dashboard-stats">
                <div><h3>{recruiterJobs.length}</h3><p>My Opportunities</p></div>
                <div><h3>{receivedApplications.length}</h3><p>Applications Received</p></div>
              </div>
              <div className="recruiter-grid">
                <form className="job-form" onSubmit={postJob}>
                  <h3>Post an Opportunity</h3>
                  <label htmlFor="job-title">Job title</label>
                  <input id="job-title" name="title" value={jobForm.title} onChange={updateJobForm} required maxLength="150" />
                  <label htmlFor="job-company">Company</label>
                  <input id="job-company" name="company" value={jobForm.company} onChange={updateJobForm} required maxLength="150" />
                  <label htmlFor="job-location">Location</label>
                  <input id="job-location" name="location" value={jobForm.location} onChange={updateJobForm} required maxLength="150" />
                  <label htmlFor="job-duration">Duration</label>
                  <input id="job-duration" name="duration" value={jobForm.duration} onChange={updateJobForm} required maxLength="100" placeholder="e.g. 3 Months or Full Time" />
                  <label htmlFor="job-description">Description</label>
                  <textarea id="job-description" name="description" value={jobForm.description} onChange={updateJobForm} rows="4" maxLength="5000" />
                  <button type="submit" disabled={postingJob}>{postingJob ? "Posting..." : "Post Opportunity"}</button>
                </form>

                <div className="recruiter-list">
                  <h3>My Opportunities</h3>
                  {recruiterJobs.length === 0 ? <p>You haven’t posted an opportunity yet.</p> : recruiterJobs.map(job => (
                    <article className="management-row" key={job.id}>
                      <strong>{job.title}</strong>
                      <span>{job.company} · {job.location}</span>
                      <small>{job.applicationCount || 0} applications</small>
                    </article>
                  ))}
                </div>
              </div>

              <div className="received-applications">
                <h3>Applications Received</h3>
                {receivedApplications.length === 0 ? <p>Applications for your opportunities will appear here.</p> : receivedApplications.map(application => (
                  <article className="received-row" key={application.id}>
                    <div>
                      <strong>{application.studentName}</strong>
                      <span>{application.studentEmail}</span>
                    </div>
                    <div>
                      <strong>{application.title}</strong>
                      <span>{new Date(application.appliedAt).toLocaleDateString()}</span>
                    </div>
                    <label className="status-control">
                      <span>Status</span>
                      <select
                        value={application.status}
                        onChange={e => updateApplicationStatus(application.id, e.target.value)}
                      >
                        <option value="pending">Pending</option>
                        <option value="reviewing">Reviewing</option>
                        <option value="accepted">Accepted</option>
                        <option value="rejected">Rejected</option>
                      </select>
                    </label>
                  </article>
                ))}
              </div>
            </>
          )}
        </section>
      )}

      {message && page !== "auth" && (
        <div className="toast" role="status">
          {message}
          <button onClick={() => setMessage("")} aria-label="Dismiss notification">×</button>
        </div>
      )}

      <footer>
        <h2>CareerConnect</h2>
        <p>Connecting Students with Opportunities.</p>
        <p>© 2026 CareerConnect. All rights reserved.</p>
      </footer>
    </div>
  );
}

function AdminDashboard({ data }) {
  if (!data) return <p className="list-message">Loading platform overview...</p>;
  const stats = data.stats || {};

  return (
    <>
      <div className="dashboard-stats admin-stats">
        <div><h3>{stats.totalUsers || 0}</h3><p>Total Users</p></div>
        <div><h3>{stats.totalJobs || 0}</h3><p>Opportunities</p></div>
        <div><h3>{stats.totalApplications || 0}</h3><p>Applications</p></div>
        <div><h3>{stats.pending || 0}</h3><p>Pending Review</p></div>
      </div>
      <div className="admin-table-grid">
        <section className="admin-panel">
          <h3>Recent Accounts</h3>
          <div className="table-scroll">
            <table><thead><tr><th>Name</th><th>Email</th><th>Role</th></tr></thead>
              <tbody>{(data.users || []).map(account => (
                <tr key={account.id}><td>{account.name}</td><td>{account.email}</td><td>{formatStatus(account.role)}</td></tr>
              ))}</tbody>
            </table>
          </div>
        </section>
        <section className="admin-panel">
          <h3>Recent Opportunities</h3>
          <div className="table-scroll">
            <table><thead><tr><th>Position</th><th>Company</th><th>Recruiter</th><th>Applications</th></tr></thead>
              <tbody>{(data.jobs || []).map(job => (
                <tr key={job.id}><td>{job.title}</td><td>{job.company}</td><td>{job.recruiterName || "Platform"}</td><td>{job.applicationCount}</td></tr>
              ))}</tbody>
            </table>
          </div>
        </section>
        <section className="admin-panel">
          <h3>Recent Applications</h3>
          <div className="table-scroll">
            <table><thead><tr><th>Student</th><th>Position</th><th>Company</th><th>Status</th></tr></thead>
              <tbody>{(data.applications || []).map(application => (
                <tr key={application.id}><td>{application.studentName}</td><td>{application.jobTitle}</td><td>{application.company}</td><td>{formatStatus(application.status)}</td></tr>
              ))}</tbody>
            </table>
          </div>
        </section>
      </div>
    </>
  );
}
function JobList({ jobs, loading, onApply }) {
  if (loading) return <p className="list-message">Loading opportunities...</p>;
  if (!jobs.length) return <p className="list-message">No opportunities match your search.</p>;
  return (
    <div className="job-list">
      {jobs.map(job => <JobCard key={job.id} job={job} onApply={onApply} />)}
    </div>
  );
}

function JobCard({ job, onApply }) {
  return (
    <article className="job-card">
      <div className="job-icon">💼</div>
      <h3>{job.title}</h3>
      <p>{job.company}</p>
      <div className="details">
        <span>📍 {job.location}</span>
        <span>⏳ {job.duration}</span>
      </div>
      <span className="job-type">Opportunity</span>
      {job.description && <p className="job-description">{job.description}</p>}
      <button onClick={() => onApply(job)}>Apply Now</button>
    </article>
  );
}

function formatStatus(status) {
  return status.charAt(0).toUpperCase() + status.slice(1);
}

export default App;
