/**
 * config.js - Konfigurasi Resmi Firebase Cloud PPNU Absensi v2.0
 * Berisi kredensial resmi Firebase Realtime Database (absen-4aefe)
 * Mendukung Browser Global (window.PPNUConfig) dan Node.js Test Environment.
 */

const PPNUConfig = {
  // Kredensial Firebase Realtime Database Resmi Pesantren
  firebaseConfig: {
    apiKey: "AIzaSyCa5Ju8DUC91aiRUj3XFkMklUAMgpYlRkM",
    authDomain: "absen-4aefe.firebaseapp.com",
    databaseURL: "https://absen-4aefe-default-rtdb.asia-southeast1.firebasedatabase.app",
    projectId: "absen-4aefe",
    storageBucket: "absen-4aefe.firebasestorage.app",
    messagingSenderId: "894477069410",
    appId: "1:894477069410:web:9e7487393c9000673c353b",
  },

  // Simpul Dasar Database
  ROOT_PATH: 'absensi_ppnu',

  // Gembok Data Historis Lampau (Semester 1: Juli - November 2026 Terkunci Mutlak)
  FROZEN_UNTIL_DATE: '2026-11-30',

  // Daftar 5 Kelas Resmi MDNU Putra & 3 Kelas MDNU Putri
  OFFICIAL_CLASSES: ['2AA', '1WA', '2WA', '1UA', '2UA'],
  PUTRI_CLASSES: ['2UB', '2WB', '1WB'],

  // Konfigurasi Firebase Auth Peran Resmi
  ADMIN_UID: 'fnGSKvtMhka8BAK0PEtlPoGKnYO2',
  PENGURUS_UID: 'lgktFt3sqRQ0fwEY0vSzWfXK0w32',
  ADMIN_EMAIL: 'admin@ppnu.internal',
  PENGURUS_EMAIL: 'pengurus@ppnu.internal',
  USTADZ_DOMAIN: 'ustadz.ppnu.internal',

  // Versi Sistem
  VERSION: '2.5.8',
};

// Ekspor Browser & Node.js
if (typeof window !== 'undefined') {
  window.PPNUConfig = PPNUConfig;
  window.PPNU_CONFIG = PPNUConfig;
}
if (typeof module !== 'undefined' && module.exports) {
  module.exports = PPNUConfig;
}
