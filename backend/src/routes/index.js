import { Router } from 'express';
import mongoose from 'mongoose';
import authRoutes from './auth.routes.js';
import usersRoutes from './users.routes.js';
import workstationRoutes from './workstations.routes.js';
import agentRoutes from './agent.routes.js';
import alertRoutes from './alerts.routes.js';
import maintenanceRoutes from './maintenance.routes.js';
import enrollmentRoutes from './enrollments.routes.js';
import analyticsRoutes from './analytics.routes.js';
import settingsRoutes from './settings.routes.js';

const api = Router();

api.get('/health', (_req, res) => {
  const connected = mongoose.connection.readyState === 1;
  res
    .status(connected ? 200 : 503)
    .json({ ok: connected, service: 'labtwin-api', database: connected ? 'connected' : 'disconnected', time: new Date().toISOString() });
});

api.use('/auth', authRoutes);
api.use('/users', usersRoutes);
api.use('/workstations', workstationRoutes);
api.use('/agent', agentRoutes);
api.use('/alerts', alertRoutes);
api.use('/maintenance', maintenanceRoutes);
api.use('/enrollments', enrollmentRoutes);
api.use('/analytics', analyticsRoutes);
api.use('/', settingsRoutes);

export default api;
