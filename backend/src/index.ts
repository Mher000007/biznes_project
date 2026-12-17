import express, { Express, Request, Response, NextFunction } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import 'express-async-errors';
import dotenv from 'dotenv';

import { connectDB } from './config/database.js';
import { errorHandler } from './middleware/errorHandler.js';
import { sanitizeInputs } from './middleware/sanitize.js';
import { seedCategories } from './utils/seeder.js';
import { startAccountLifecycleJob } from './utils/accountLifecycleJob.js';
import Review from './models/Review.js';

import authRoutes from './routes/authRoutes.js';
import businessRoutes from './routes/businessRoutes.js';
import categoryRoutes from './routes/categoryRoutes.js';
import inquiryRoutes from './routes/inquiryRoutes.js';
import bookingRoutes from './routes/bookingRoutes.js';
import subscriptionRoutes from './routes/subscriptionRoutes.js';
import adminRoutes from './routes/adminRoutes.js';
import storyRoutes from './routes/storyRoutes.js';
import locationRoutes from './routes/locationRoutes.js';
import notificationRoutes from './routes/notificationRoutes.js';
import chatRoutes from './routes/chatRoutes.js';
import offerRoutes from './routes/offerRoutes.js';
import exchangeOfferRoutes from './routes/exchangeOfferRoutes.js';
// [AI_DISABLED] Uncomment to restore backend AI & RAG routes
// import ragRoutes from './routes/ragRoutes.js';
// import aiRoutes from './routes/aiRoutes.js';
import { getAllReviews } from './controllers/reviewController.js';
import { getHeroImages } from './controllers/adminController.js';

import passport from 'passport';
import { configurePassport } from './config/passport.js';

dotenv.config();

// Configure Passport OAuth strategies
configurePassport();

const app: Express = express();
const PORT = Number(process.env.PORT) || 5001;

// Trust first reverse proxy (Nginx / Cloudflare / Next.js proxy) for accurate rate-limit IPs
app.set('trust proxy', 1);

// Security headers
app.use(
  helmet({
    contentSecurityPolicy: false,
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  })
);

// Middleware
const allowedOrigins = [
  process.env.FRONTEND_URL || 'http://localhost:3000',
  'http://localhost:3000',
  'http://localhost:3001',
];

const corsOptions: cors.CorsOptions = {
  origin: (origin, callback) => {
    // OAuth callbacks from Google/Facebook arrive as browser navigations (GET
    // redirects) with no `origin` header. These must be allowed through.
    if (!origin) {
      return callback(null, true);
    }
    if (allowedOrigins.includes(origin)) return callback(null, true);
    callback(new Error(`CORS: origin ${origin} not allowed`));
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
};

app.use(cors(corsOptions));

// Handle pre-flight OPTIONS with the same origin allowlist
app.options('*', cors(corsOptions));

app.use(cookieParser());
app.use(passport.initialize());
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ limit: '50mb', extended: true }));
app.use(sanitizeInputs);

const __serverFilename = fileURLToPath(import.meta.url);
const __serverDirname = path.dirname(__serverFilename);
const uploadsRootDir = path.resolve(__serverDirname, '../uploads');
fs.mkdirSync(uploadsRootDir, { recursive: true });

// Serve uploaded media (hero videos & high-res images) with HTTP Range streaming
app.use(
  '/api/uploads',
  (_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.setHeader('Accept-Ranges', 'bytes');
    next();
  },
  express.static(uploadsRootDir, {
    acceptRanges: true,
    maxAge: '7d',
  })
);

// Health check
app.get(['/health', '/api/health'], (req: Request, res: Response) => {
  res.status(200).json({ status: 'OK', timestamp: new Date().toISOString() });
});

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/businesses', businessRoutes);
app.use('/api/categories', categoryRoutes);
app.use('/api/inquiries', inquiryRoutes);
app.use('/api/bookings', bookingRoutes);
app.use('/api/subscriptions', subscriptionRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/stories', storyRoutes);
app.use('/api/locations', locationRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/chat', chatRoutes);
app.use('/api/offers', offerRoutes);
app.use('/api/exchange-offers', exchangeOfferRoutes);
// [AI_DISABLED] Uncomment to restore backend AI & RAG endpoints
// app.use('/api/rag', ragRoutes);
// app.use('/api/ai', aiRoutes);
app.get('/api/reviews/all', getAllReviews);
app.get('/api/hero-images', getHeroImages);


// 404 handler
app.use((req: Request, res: Response) => {
  res.status(404).json({ success: false, message: 'Route not found' });
});

// Error handler
app.use(errorHandler);

// Start server
const startServer = async (attempt = 1) => {
  try {
    await connectDB();
    await seedCategories();
    // Migrate legacy single-review-per-business index to per-branch unique index
    await Review.collection.dropIndex('business_1_author_1').catch(() => {});
    await Review.syncIndexes().catch((err) => {
      console.warn('[Review] syncIndexes notice:', err?.message || err);
    });
    startAccountLifecycleJob();

    const server = app.listen(PORT, '0.0.0.0', () => {
      console.log(`\n🚀 Server running on http://localhost:${PORT}`);
      console.log(`📝 API Documentation:`);
      console.log(`   POST   /api/auth/register`);
      console.log(`   POST   /api/auth/login`);
      console.log(`   GET    /api/businesses`);
      console.log(`   GET    /api/categories`);
      console.log(`   POST   /api/inquiries`);
      console.log(`\n✓ Ready to accept requests\n`);
    });

    // Configure keepAliveTimeout and headersTimeout to prevent socket hang up (ECONNRESET) errors when proxied
    server.keepAliveTimeout = 120000;
    server.headersTimeout = 121000;

    // Gracefully handle port-in-use (EADDRINUSE) — retry after 1s (max 5 attempts)
    server.on('error', (err: NodeJS.ErrnoException) => {
      if (err.code === 'EADDRINUSE') {
        if (attempt >= 5) {
          console.error(`❌ Port ${PORT} still in use after 5 retries. Exiting.`);
          process.exit(1);
        }
        console.warn(`⚠️  Port ${PORT} in use — retrying in 1s... (attempt ${attempt}/5)`);
        server.close();
        setTimeout(() => startServer(attempt + 1), 1000);
      } else {
        console.error('Server error:', err);
        process.exit(1);
      }
    });

    // Clean shutdown on hot-reload / Ctrl+C (remove old listeners first)
    const shutdown = () => {
      server.close(() => {
        console.log('🛑 Server closed');
        process.exit(0);
      });
    };
    process.removeAllListeners('SIGTERM');
    process.removeAllListeners('SIGINT');
    process.once('SIGTERM', shutdown);
    process.once('SIGINT', shutdown);

  } catch (error) {
    console.error('Failed to start server:', error);
    process.exit(1);
  }
};

startServer();

export default app;
