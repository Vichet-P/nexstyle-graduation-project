import express from 'express';

import { addToWishlist, getWishlist, removeFromWishlist, checkWishlist } from '../controllers/wishlist.controller.js';
import { authenticate } from '../middlewares/auth.middleware.js';

const router = express.Router();
router.post('/:productId', authenticate, addToWishlist);
router.get('/', authenticate, getWishlist);
router.delete('/:productId', authenticate, removeFromWishlist);
router.get('/check/:productId', authenticate, checkWishlist);

export default router;