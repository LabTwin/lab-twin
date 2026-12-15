import { Router } from 'express';
import * as c from '../controllers/agent.controller.js';
import { requireAgent } from '../middleware/auth.js';
import { agentIpLimiter, enrollLimiter, telemetryLimiter } from '../middleware/rateLimits.js';

const r = Router();
const asAgent = [requireAgent, telemetryLimiter];

r.post('/enroll', agentIpLimiter, enrollLimiter, c.enroll);
r.post('/telemetry', agentIpLimiter, ...asAgent, c.telemetry);
r.post('/errors', agentIpLimiter, ...asAgent, c.reportErrors);
r.post('/shutdown', agentIpLimiter, ...asAgent, c.shutdown);
r.get('/config', agentIpLimiter, ...asAgent, c.agentConfig);
export default r;
