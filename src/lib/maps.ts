export const GOOGLE_MAPS_API_KEY =
  process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY ||
  process.env.GOOGLE_MAPS_API_KEY ||
  "AIzaSyCMOFZEiLaMvJCHGEyNzZOdIRgFO6gW6ds";

// Google Maps Roadmap tile template (supports retina and subdomains 0,1,2,3)
export const GOOGLE_MAPS_TILES_URL = `https://mt{s}.google.com/vt/lyrs=m&x={x}&y={y}&z={z}&key=${GOOGLE_MAPS_API_KEY}`;

// Google Maps Satellite / Hybrid tile template
export const GOOGLE_MAPS_HYBRID_TILES_URL = `https://mt{s}.google.com/vt/lyrs=y&x={x}&y={y}&z={z}&key=${GOOGLE_MAPS_API_KEY}`;

export const GOOGLE_MAPS_ATTRIBUTION = '&copy; <a href="https://maps.google.com" target="_blank" rel="noopener noreferrer">Google Maps</a>';

export const GOOGLE_MAPS_SUBDOMAINS = ["0", "1", "2", "3"];

