import express from 'express';
import { getLocations, getHorecaPlaces, searchHorecaPlaces } from '../controllers/locationController.js';

const router = express.Router();

router.get('/', getLocations);
router.get('/horeca', getHorecaPlaces);
router.get('/horeca/search', searchHorecaPlaces);

export default router;
