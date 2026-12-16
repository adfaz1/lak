import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// A stamp per build: demo state shared between tabs is dropped when a new version is deployed (its shape may change).
export default defineConfig({ plugins: [react(), tailwindcss()], define: { __LAK_BUILD__: JSON.stringify(String(Date.now())), __LAK_API__: JSON.stringify(process.env.VITE_LAK_API ?? '') } });
