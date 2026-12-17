import { Router } from 'express';
import {
  getAdminStats,
  getBusinesses,
  approveBusiness,
  rejectBusiness,
  deleteBusiness,
  getExternalPlacesAdmin,
  updateExternalPlaceStatus,
  linkBranchExternalPlace,
  getBookings,
  deleteBooking,
  getSubscriptions,
  deleteSubscription,
  getReportedReviews,
  resolveReportedReview,
  getUsers,
  deleteUser,
  topUpUserCoins,
  giftSubscription,
  getSubscriptionGifts,
  getPromoCodes,
  createPromoCode,
  togglePromoCode,
  deletePromoCode,
  sendNotification,
  getHeroImages,
  updateHeroImages,
  uploadHeroMedia,
  heroMediaUploadMiddleware,
  updatePremiumSlider,
  reorderPremiumSlider,
  updateFeaturedSlider,
  reorderFeaturedSlider,
  grantAdminAd,
  reorderSectionAds,
  updateBusinessAdLimits,
  revokeAdminAd,
} from '../controllers/adminController.js';
import {
  getStaffMembers,
  createStaffMember,
  updateStaffMember,
  forceLogoutStaff,
  deleteStaffMember,
  getAuditLogs,
  getStaffRecipients,
} from '../controllers/staffController.js';
import { getAdminPlatformOverview } from '../controllers/adminOverviewController.js';
import { authenticate, authorize } from '../middleware/auth.js';

const router = Router();

// All routes require valid authenticated session (role-checked per route below)
router.use(authenticate);

// ── CONFIDENTIAL OWNER-ONLY ROUTES (`admin` role ONLY) ────────────────────────
router.get('/platform-overview', authorize('admin'), getAdminPlatformOverview);
router.delete('/businesses/:id', authorize('admin'), deleteBusiness);
router.delete('/bookings/:id', authorize('admin'), deleteBooking);
router.get('/subscriptions', authorize('admin'), getSubscriptions);
router.delete('/subscriptions/:id', authorize('admin'), deleteSubscription);
router.get('/users', authorize('admin'), getUsers);
router.delete('/users/:id', authorize('admin'), deleteUser);
router.post('/users/:id/coins', authorize('admin'), topUpUserCoins);
router.post('/businesses/:id/gift', authorize('admin'), giftSubscription);
router.get('/gifts', authorize('admin'), getSubscriptionGifts);
router.delete('/promos/:id', authorize('admin'), deletePromoCode);

// ── STAFF MANAGEMENT & AUDIT LOGS (`admin` role ONLY) ─────────────────────────
router.get('/staff', authorize('admin'), getStaffMembers);
router.post('/staff', authorize('admin'), createStaffMember);
router.patch('/staff/:id', authorize('admin'), updateStaffMember);
router.post('/staff/:id/force-logout', authorize('admin'), forceLogoutStaff);
router.delete('/staff/:id', authorize('admin'), deleteStaffMember);
router.get('/audit-logs', authorize('admin'), getAuditLogs);

// ── OPERATIONAL ROUTES (`admin` + authorized `staff`) ─────────────────────────
// Note: `/stats` & `/bookings` internally strip financial/commission fields for `staff`
router.get('/stats', authorize('admin', 'staff'), getAdminStats);
router.get('/businesses', authorize('admin', 'staff'), getBusinesses);
router.put('/businesses/:id/approve', authorize('admin', 'staff'), approveBusiness);
router.put('/businesses/:id/reject', authorize('admin', 'staff'), rejectBusiness);
router.get('/external-places', authorize('admin', 'staff'), getExternalPlacesAdmin);
router.patch('/external-places/:id/status', authorize('admin', 'staff'), updateExternalPlaceStatus);
router.put('/locations/:locationId/link', authorize('admin', 'staff'), linkBranchExternalPlace);
router.put('/businesses/premium-slider/reorder', authorize('admin', 'staff'), reorderPremiumSlider);
router.put('/businesses/:id/premium-slider', authorize('admin', 'staff'), updatePremiumSlider);
router.put('/businesses/featured-slider/reorder', authorize('admin', 'staff'), reorderFeaturedSlider);
router.put('/businesses/:id/featured-slider', authorize('admin', 'staff'), updateFeaturedSlider);
router.post('/ads/grant', authorize('admin', 'staff'), grantAdminAd);
router.put('/ads/section-reorder', authorize('admin', 'staff'), reorderSectionAds);
router.put('/ads/business/:businessId/limits', authorize('admin', 'staff'), updateBusinessAdLimits);
router.delete('/ads/revoke', authorize('admin', 'staff'), revokeAdminAd);
router.get('/bookings', authorize('admin', 'staff'), getBookings);
router.get('/reports', authorize('admin', 'staff'), getReportedReviews);
router.put('/reports/:reviewId/resolve', authorize('admin', 'staff'), resolveReportedReview);
router.get('/promos', authorize('admin', 'staff'), getPromoCodes);
router.post('/promos', authorize('admin', 'staff'), createPromoCode);
router.put('/promos/:id/toggle', authorize('admin', 'staff'), togglePromoCode);
router.post('/notifications/send', authorize('admin', 'staff'), sendNotification);
router.get('/staff/recipients', authorize('admin', 'staff'), getStaffRecipients);
router.post('/hero-media/upload', authorize('admin', 'staff'), heroMediaUploadMiddleware, uploadHeroMedia);
router.put('/hero-images', authorize('admin', 'staff'), updateHeroImages);
router.get('/hero-images', authorize('admin', 'staff'), getHeroImages);

export default router;
