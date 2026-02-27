import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import aiRoutes from './routes/ai.js';
import authRoutes from './routes/auth.js';
import habitsRoutes from './routes/habits.js';
import analyticsRoutes from './routes/analytics.js';
import challengesRoutes from './routes/challenges.js';

const app = express();

// Secure HTTP headers
app.use(helmet());

// CORS configuration
app.use(cors({
  origin: process.env.FRONTEND_URL
    ? [process.env.FRONTEND_URL]
    : ['http://localhost:5173', 'healthy-habits-frontend.vercel.app'],
  credentials: true
}));

app.use(express.json({ limit: '10mb' }));

 // HEALTH CHECK

app.get('/', (req, res) => {
  res.status(200).json({
    status: 'OK',
    message: 'HealthyHabits Tracker API ✅'
  });
});

  // ROUTES

app.use('/api/auth', authRoutes);
app.use('/api/habits', habitsRoutes);
app.use('/api/analytics', analyticsRoutes);
app.use('/api/challenges', challengesRoutes);
app.use('/api/ai', aiRoutes);
  // 404 HANDLER

app.use((req, res) => {
  res.status(404).json({
    error: 'Route not found'
  });
});

  // GLOBAL ERROR HANDLER

app.use((err, req, res, next) => {
  console.error('🔥 Global Error:', err);

  res.status(err.status || 500).json({
    error: err.message || 'Internal Server Error'
  });
});

export default app;
 