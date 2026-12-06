"use client";
import React from 'react';
import dynamic from 'next/dynamic';
import type { BusinessSuggestion } from '@/store/slices/chatSlice';
import 'leaflet/dist/leaflet.css';

// Dynamic import for Leaflet map to prevent SSR issues
const MapContainer = dynamic(() => import('react-leaflet').then(mod => mod.MapContainer), { ssr: false });
const TileLayer = dynamic(() => import('react-leaflet').then(mod => mod.TileLayer), { ssr: false });
const Marker = dynamic(() => import('react-leaflet').then(mod => mod.Marker), { ssr: false });
const Popup = dynamic(() => import('react-leaflet').then(mod => mod.Popup), { ssr: false });

let customIcon: any = null;
if (typeof window !== 'undefined') {
  const L = require('leaflet');
  customIcon = L.divIcon({
    html: `
      <svg width="28" height="36" viewBox="0 0 28 36" fill="none" xmlns="http://www.w3.org/2000/svg"
           style="filter:drop-shadow(0 3px 6px rgba(0,0,0,0.30));display:block;opacity:1;">
        <path d="M14 0C6.268 0 0 6.268 0 14c0 9.5 14 22 14 22S28 23.5 28 14C28 6.268 21.732 0 14 0z" fill="#10b981"/>
        <circle cx="14" cy="14" r="6.5" fill="white" fill-opacity="0.95"/>
        <rect x="10" y="10" width="8" height="8" rx="0.8" fill="#10b981"/>
        <rect x="12" y="14" width="2" height="4" fill="white"/>
        <rect x="11" y="11" width="2.2" height="2.2" fill="white" fill-opacity="0.75"/>
        <rect x="14.8" y="11" width="2.2" height="2.2" fill="white" fill-opacity="0.75"/>
      </svg>
    `,
    className: 'leaflet-custom-pin-icon',
    iconSize: [28, 36],
    iconAnchor: [14, 36],
    popupAnchor: [0, -36],
  });
}

export default function ChatMap({ suggestions }: { suggestions: BusinessSuggestion[] }) {
  // Filter suggestions that have valid coordinates
  const markers = suggestions.filter(s => s.latitude && s.longitude);

  if (markers.length === 0) {
    return (
      <div className="p-4 bg-slate-100 dark:bg-slate-800 rounded-xl text-center text-sm text-slate-500">
        Տվյալների բազայում չկան կոորդինատներ այս վայրերի համար:
      </div>
    );
  }

  // Calculate center based on first marker
  const center: [number, number] = [markers[0].latitude!, markers[0].longitude!];

  return (
    <div className="h-64 w-full rounded-xl overflow-hidden border border-[hsl(var(--border))] shadow-md relative z-10 mt-2">
      <MapContainer center={center} zoom={13} style={{ height: '100%', width: '100%' }}>
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png"
        />
        {markers.map((marker) => (
          <Marker 
            key={marker.id} 
            position={[marker.latitude!, marker.longitude!]} 
            icon={customIcon}
          >
            <Popup>
              <div className="font-sans">
                <h4 className="font-bold text-sm text-slate-900">{marker.name}</h4>
                <p className="text-xs text-slate-600 mt-1">{marker.shortDescription}</p>
              </div>
            </Popup>
          </Marker>
        ))}
      </MapContainer>
    </div>
  );
}
