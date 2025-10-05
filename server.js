// backend/server.js
const express = require('express');
const mysql = require('mysql2');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const cors = require('cors');
const ExcelJS = require('exceljs');

const app = express();
const PORT = process.env.PORT || 5000;
const JWT_SECRET = process.env.JWT_SECRET || 'your_secret_key_here';

// Middleware
app.use(cors({
  origin: process.env.FRONTEND_URL || '*',
  credentials: true
}));
app.use(express.json());

// Database Connection - UPDATED FOR DEPLOYMENT
const db = mysql.createConnection({
  host: process.env.DB_HOST || 'localhost',
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'luct_reporting',
  port: process.env.DB_PORT || 3306
});

db.connect((err) => {
  if (err) {
    console.error('Database connection failed:', err);
    return;
  }
  console.log('Connected to MySQL database');
});

// Auth Middleware
function authenticateToken(req, res, next) {
  const token = req.headers['authorization']?.split(' ')[1];
  
  if (!token) {
    return res.status(401).json({ error: 'Access denied' });
  }

  jwt.verify(token, JWT_SECRET, (err, user) => {
    if (err) {
      return res.status(403).json({ error: 'Invalid token' });
    }
    req.user = user;
    next();
  });
}

// ============== AUTH ROUTES ==============

// Register
app.post('/api/auth/register', async (req, res) => {
  const { email, password, name, role } = req.body;

  try {
    // Check if user exists
    db.query('SELECT * FROM users WHERE email = ?', [email], async (err, results) => {
      if (err) return res.status(500).json({ error: 'Database error' });
      
      if (results.length > 0) {
        return res.status(400).json({ error: 'User already exists' });
      }

      // Hash password
      const hashedPassword = await bcrypt.hash(password, 10);

      // Insert user
      db.query(
        'INSERT INTO users (email, password, name, role) VALUES (?, ?, ?, ?)',
        [email, hashedPassword, name, role],
        (err, result) => {
          if (err) return res.status(500).json({ error: 'Registration failed' });
          
          res.status(201).json({ 
            message: 'User registered successfully',
            userId: result.insertId 
          });
        }
      );
    });
  } catch (error) {
    res.status(500).json({ error: 'Server error' });
  }
});

// Login
app.post('/api/auth/login', (req, res) => {
  const { email, password, role } = req.body;

  console.log('Login attempt:', { email, role }); // Debug log

  db.query(
    'SELECT * FROM users WHERE email = ? AND role = ?',
    [email, role],
    async (err, results) => {
      if (err) {
        console.error('Database error:', err); // Debug log
        return res.status(500).json({ error: 'Database error' });
      }
      
      console.log('Query results:', results.length, 'users found'); // Debug log
      
      if (results.length === 0) {
        return res.status(401).json({ error: 'Invalid credentials' });
      }

      const user = results[0];
      
      // Check password
      const isValid = await bcrypt.compare(password, user.password);
      if (!isValid) {
        return res.status(401).json({ error: 'Invalid credentials' });
      }

      // Generate token
      const token = jwt.sign(
        { userId: user.id, email: user.email, role: user.role },
        JWT_SECRET,
        { expiresIn: '24h' }
      );

      console.log('Login successful for:', user.email); // Debug log

      res.json({
        token,
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
          role: user.role
        }
      });
    }
  );
});

// ============== REPORT ROUTES ==============

// Get all reports
app.get('/api/reports', authenticateToken, (req, res) => {
  const { search, status, week } = req.query;
  let query = 'SELECT * FROM reports WHERE 1=1';
  const params = [];

  // Role-based filtering
  if (req.user.role === 'lecturer') {
    query += ' AND user_id = ?';
    params.push(req.user.userId);
  }

  // Search
  if (search) {
    query += ' AND (course_name LIKE ? OR course_code LIKE ? OR lecturer_name LIKE ?)';
    const searchTerm = `%${search}%`;
    params.push(searchTerm, searchTerm, searchTerm);
  }

  // Filter by status
  if (status) {
    query += ' AND status = ?';
    params.push(status);
  }

  // Filter by week
  if (week) {
    query += ' AND week = ?';
    params.push(week);
  }

  query += ' ORDER BY created_at DESC';

  db.query(query, params, (err, results) => {
    if (err) return res.status(500).json({ error: 'Database error' });
    res.json(results);
  });
});

// Get single report
app.get('/api/reports/:id', authenticateToken, (req, res) => {
  db.query('SELECT * FROM reports WHERE id = ?', [req.params.id], (err, results) => {
    if (err) return res.status(500).json({ error: 'Database error' });
    
    if (results.length === 0) {
      return res.status(404).json({ error: 'Report not found' });
    }
    
    res.json(results[0]);
  });
});

// Create report
app.post('/api/reports', authenticateToken, (req, res) => {
  const {
    faculty, className, week, date, courseName, courseCode,
    lecturerName, present, registered, venue, time,
    topic, outcomes, recommendations
  } = req.body;

  const query = `
    INSERT INTO reports (
      user_id, faculty, class_name, week, date, course_name, course_code,
      lecturer_name, students_present, students_registered, venue,
      scheduled_time, topic, learning_outcomes, recommendations, status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')
  `;

  db.query(
    query,
    [
      req.user.userId, faculty, className, week, date, courseName, courseCode,
      lecturerName, present, registered, venue, time, topic, outcomes, recommendations
    ],
    (err, result) => {
      if (err) return res.status(500).json({ error: 'Failed to create report' });
      
      res.status(201).json({
        message: 'Report created successfully',
        reportId: result.insertId
      });
    }
  );
});

// Update report
app.put('/api/reports/:id', authenticateToken, (req, res) => {
  const {
    faculty, className, week, date, courseName, courseCode,
    lecturerName, present, registered, venue, time,
    topic, outcomes, recommendations
  } = req.body;

  const query = `
    UPDATE reports SET
      faculty = ?, class_name = ?, week = ?, date = ?,
      course_name = ?, course_code = ?, lecturer_name = ?,
      students_present = ?, students_registered = ?, venue = ?,
      scheduled_time = ?, topic = ?, learning_outcomes = ?,
      recommendations = ?
    WHERE id = ? AND user_id = ?
  `;

  db.query(
    query,
    [
      faculty, className, week, date, courseName, courseCode,
      lecturerName, present, registered, venue, time,
      topic, outcomes, recommendations,
      req.params.id, req.user.userId
    ],
    (err, result) => {
      if (err) return res.status(500).json({ error: 'Failed to update report' });
      
      if (result.affectedRows === 0) {
        return res.status(404).json({ error: 'Report not found' });
      }
      
      res.json({ message: 'Report updated successfully' });
    }
  );
});

// Delete report
app.delete('/api/reports/:id', authenticateToken, (req, res) => {
  db.query(
    'DELETE FROM reports WHERE id = ? AND user_id = ?',
    [req.params.id, req.user.userId],
    (err, result) => {
      if (err) return res.status(500).json({ error: 'Failed to delete report' });
      
      if (result.affectedRows === 0) {
        return res.status(404).json({ error: 'Report not found' });
      }
      
      res.json({ message: 'Report deleted successfully' });
    }
  );
});

// Add feedback (PRL/PL only)
app.post('/api/reports/:id/feedback', authenticateToken, (req, res) => {
  if (req.user.role !== 'prl' && req.user.role !== 'pl') {
    return res.status(403).json({ error: 'Access denied' });
  }

  const { feedback, status } = req.body;

  db.query(
    'UPDATE reports SET feedback = ?, status = ?, reviewed_by = ?, reviewed_at = NOW() WHERE id = ?',
    [feedback, status, req.user.userId, req.params.id],
    (err, result) => {
      if (err) return res.status(500).json({ error: 'Failed to add feedback' });
      
      if (result.affectedRows === 0) {
        return res.status(404).json({ error: 'Report not found' });
      }
      
      res.json({ message: 'Feedback added successfully' });
    }
  );
});

// Export to Excel
app.get('/api/reports/export/excel', authenticateToken, async (req, res) => {
  db.query('SELECT * FROM reports ORDER BY created_at DESC', async (err, reports) => {
    if (err) return res.status(500).json({ error: 'Database error' });

    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet('Reports');

    // Define columns
    worksheet.columns = [
      { header: 'ID', key: 'id', width: 10 },
      { header: 'Faculty', key: 'faculty', width: 30 },
      { header: 'Class', key: 'class_name', width: 15 },
      { header: 'Week', key: 'week', width: 10 },
      { header: 'Date', key: 'date', width: 12 },
      { header: 'Course Name', key: 'course_name', width: 30 },
      { header: 'Course Code', key: 'course_code', width: 12 },
      { header: 'Lecturer', key: 'lecturer_name', width: 25 },
      { header: 'Present', key: 'students_present', width: 10 },
      { header: 'Registered', key: 'students_registered', width: 12 },
      { header: 'Venue', key: 'venue', width: 15 },
      { header: 'Time', key: 'scheduled_time', width: 15 },
      { header: 'Topic', key: 'topic', width: 30 },
      { header: 'Outcomes', key: 'learning_outcomes', width: 40 },
      { header: 'Recommendations', key: 'recommendations', width: 40 },
      { header: 'Status', key: 'status', width: 12 }
    ];

    // Add rows
    reports.forEach(report => {
      worksheet.addRow(report);
    });

    // Style header
    worksheet.getRow(1).font = { bold: true };
    worksheet.getRow(1).fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF4F46E5' }
    };

    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader(
      'Content-Disposition',
      `attachment; filename=reports_${new Date().toISOString().split('T')[0]}.xlsx`
    );

    await workbook.xlsx.write(res);
    res.end();
  });
});

// ============== CLASS ROUTES ==============

// Get all classes
app.get('/api/classes', authenticateToken, (req, res) => {
  db.query('SELECT * FROM classes ORDER BY name', (err, results) => {
    if (err) return res.status(500).json({ error: 'Database error' });
    res.json(results);
  });
});

// Get single class
app.get('/api/classes/:id', authenticateToken, (req, res) => {
  db.query('SELECT * FROM classes WHERE id = ?', [req.params.id], (err, results) => {
    if (err) return res.status(500).json({ error: 'Database error' });
    
    if (results.length === 0) {
      return res.status(404).json({ error: 'Class not found' });
    }
    
    res.json(results[0]);
  });
});

// ============== RATING ROUTES ==============

// Submit rating
app.post('/api/ratings', authenticateToken, (req, res) => {
  const { reportId, rating, comment } = req.body;

  // Validate rating
  if (rating < 1 || rating > 5) {
    return res.status(400).json({ error: 'Rating must be between 1 and 5' });
  }

  db.query(
    'INSERT INTO ratings (report_id, user_id, rating, comment) VALUES (?, ?, ?, ?)',
    [reportId, req.user.userId, rating, comment],
    (err, result) => {
      if (err) {
        if (err.code === 'ER_DUP_ENTRY') {
          return res.status(400).json({ error: 'You have already rated this report' });
        }
        return res.status(500).json({ error: 'Failed to submit rating' });
      }
      
      res.status(201).json({
        message: 'Rating submitted successfully',
        ratingId: result.insertId
      });
    }
  );
});

// Get ratings for a report
app.get('/api/ratings/:reportId', authenticateToken, (req, res) => {
  const query = `
    SELECT r.*, u.name as user_name 
    FROM ratings r
    JOIN users u ON r.user_id = u.id
    WHERE r.report_id = ?
    ORDER BY r.created_at DESC
  `;

  db.query(query, [req.params.reportId], (err, results) => {
    if (err) return res.status(500).json({ error: 'Database error' });
    res.json(results);
  });
});

// Get all ratings
app.get('/api/ratings', authenticateToken, (req, res) => {
  const query = `
    SELECT r.*, u.name as user_name, rep.course_name, rep.week
    FROM ratings r
    JOIN users u ON r.user_id = u.id
    JOIN reports rep ON r.report_id = rep.id
    ORDER BY r.created_at DESC
  `;

  db.query(query, (err, results) => {
    if (err) return res.status(500).json({ error: 'Database error' });
    res.json(results);
  });
});

// Get average rating for a report
app.get('/api/ratings/:reportId/average', authenticateToken, (req, res) => {
  const query = `
    SELECT 
      AVG(rating) as average_rating,
      COUNT(*) as total_ratings
    FROM ratings
    WHERE report_id = ?
  `;

  db.query(query, [req.params.reportId], (err, results) => {
    if (err) return res.status(500).json({ error: 'Database error' });
    
    res.json({
      averageRating: results[0].average_rating || 0,
      totalRatings: results[0].total_ratings || 0
    });
  });
});

// ============== MONITORING ROUTES ==============

// Log activity
function logActivity(userId, action, entityType, entityId, details = null) {
  db.query(
    'INSERT INTO monitoring_logs (user_id, action, entity_type, entity_id, details) VALUES (?, ?, ?, ?, ?)',
    [userId, action, entityType, entityId, details],
    (err) => {
      if (err) console.error('Failed to log activity:', err);
    }
  );
}

// Get activity logs
app.get('/api/monitoring/activities', authenticateToken, (req, res) => {
  const { limit = 50, offset = 0 } = req.query;
  
  const query = `
    SELECT m.*, u.name as user_name
    FROM monitoring_logs m
    JOIN users u ON m.user_id = u.id
    ORDER BY m.created_at DESC
    LIMIT ? OFFSET ?
  `;

  db.query(query, [parseInt(limit), parseInt(offset)], (err, results) => {
    if (err) return res.status(500).json({ error: 'Database error' });
    res.json(results);
  });
});

// Get activity statistics
app.get('/api/monitoring/stats', authenticateToken, (req, res) => {
  const queries = {
    totalActivities: 'SELECT COUNT(*) as count FROM monitoring_logs',
    recentActivities: 'SELECT COUNT(*) as count FROM monitoring_logs WHERE created_at >= DATE_SUB(NOW(), INTERVAL 24 HOUR)',
    topUsers: `
      SELECT u.name, COUNT(*) as activity_count
      FROM monitoring_logs m
      JOIN users u ON m.user_id = u.id
      GROUP BY u.id, u.name
      ORDER BY activity_count DESC
      LIMIT 5
    `
  };

  db.query(queries.totalActivities, (err1, total) => {
    if (err1) return res.status(500).json({ error: 'Database error' });
    
    db.query(queries.recentActivities, (err2, recent) => {
      if (err2) return res.status(500).json({ error: 'Database error' });
      
      db.query(queries.topUsers, (err3, topUsers) => {
        if (err3) return res.status(500).json({ error: 'Database error' });
        
        res.json({
          totalActivities: total[0].count,
          recentActivities: recent[0].count,
          topUsers: topUsers
        });
      });
    });
  });
});

// Get all courses
app.get('/api/courses', authenticateToken, (req, res) => {
  db.query('SELECT * FROM courses ORDER BY name', (err, results) => {
    if (err) return res.status(500).json({ error: 'Database error' });
    res.json(results);
  });
});

// Create course (PL only)
app.post('/api/courses', authenticateToken, (req, res) => {
  if (req.user.role !== 'pl') {
    return res.status(403).json({ error: 'Access denied' });
  }

  const { name, code, program, semester } = req.body;

  db.query(
    'INSERT INTO courses (name, code, program, semester) VALUES (?, ?, ?, ?)',
    [name, code, program, semester],
    (err, result) => {
      if (err) return res.status(500).json({ error: 'Failed to create course' });
      
      res.status(201).json({
        message: 'Course created successfully',
        courseId: result.insertId
      });
    }
  );
});

// ============== DASHBOARD ROUTES ==============

// Get statistics
app.get('/api/dashboard/stats', authenticateToken, (req, res) => {
  let query = 'SELECT COUNT(*) as total FROM reports';
  const params = [];

  if (req.user.role === 'lecturer') {
    query += ' WHERE user_id = ?';
    params.push(req.user.userId);
  }

  db.query(query, params, (err, totalResults) => {
    if (err) return res.status(500).json({ error: 'Database error' });

    const baseQuery = req.user.role === 'lecturer' 
      ? 'SELECT COUNT(*) as count FROM reports WHERE user_id = ? AND status = ?'
      : 'SELECT COUNT(*) as count FROM reports WHERE status = ?';

    const pendingParams = req.user.role === 'lecturer' 
      ? [req.user.userId, 'pending'] 
      : ['pending'];
    
    const approvedParams = req.user.role === 'lecturer' 
      ? [req.user.userId, 'approved'] 
      : ['approved'];

    db.query(baseQuery, pendingParams, (err, pendingResults) => {
      if (err) return res.status(500).json({ error: 'Database error' });

      db.query(baseQuery, approvedParams, (err, approvedResults) => {
        if (err) return res.status(500).json({ error: 'Database error' });

        res.json({
          totalReports: totalResults[0].total,
          pendingReports: pendingResults[0].count,
          approvedReports: approvedResults[0].count
        });
      });
    });
  });
});

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'OK', message: 'Server is running' });
});

// Root route
app.get('/', (req, res) => {
  res.json({ 
    message: 'LUCT Reporting System API',
    status: 'running',
    endpoints: {
      health: '/api/health',
      login: 'POST /api/auth/login',
      register: 'POST /api/auth/register',
      reports: 'GET /api/reports',
      createReport: 'POST /api/reports'
    }
  });
});

// Start server
app.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
});