// src/api/routes/tourismRoutes.js
import express from 'express';
import { getPlacesAI } from '../controllers/ControllerTouristPlaces_old.js';
import { getPlacesOSM } from '../controllers/ControllerTouristPlacesOSM.js';

const router = express.Router();

// e.g. GET /api/places?country=Egypt&city=Assiut&type=all&limit=20
// Keep your preferred path:
router.get('/Get-TouristPlacesAI', getPlacesAI);
// You can replace your old path:
router.get('/Get-TouristPlacesOSM', getPlacesOSM);



export default router;   // ✅ unchanged