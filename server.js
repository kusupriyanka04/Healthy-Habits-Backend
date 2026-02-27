import './src/config/env.js'

import app from './src/app.js';
import { notificationService } from './src/services/notificationService.js';

const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
  console.log(`🚀 HealthyHabits Backend running on http://localhost:${PORT}`);

  // Initialize cron jobs ONLY ONCE
  notificationService.initCronJobs();
});
