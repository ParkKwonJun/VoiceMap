import express from 'express';
import { createAuthController } from '../controllers/authController.js';

export function createAuthRouter({ db, authUser, authLimiter }) {
  const router = express.Router();
  const controller = createAuthController({ db });

  router.post('/signup', authLimiter, controller.signup);
  router.post('/guest', authLimiter, controller.guest);
  router.post('/login', authLimiter, controller.login);
  router.get('/me', controller.me);
  router.post('/logout', controller.logout);
  router.put('/profile', authUser, controller.updateProfile);
  router.put('/password', authUser, controller.updatePassword);
  router.post('/places', authUser, controller.createPlace);
  router.get('/places', authUser, controller.listPlaces);
  router.delete('/places/:id', authUser, controller.deletePlace);
  router.post('/routes/history', authUser, controller.saveRouteHistory);
  router.get('/routes/history', authUser, controller.listRouteHistory);

  return router;
}
